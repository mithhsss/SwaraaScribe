import narration from "./voice-notes.json";
import { initialNoteProgress, loadAudioProgress, saveAudioProgress } from "./audioProgress";
import type { NoteProgress } from "./audioProgress";
import type { Command } from "../voice/commands";
import type { OptionKey } from "../voice/commands";

const audioUrls = import.meta.glob<string>("../assets/note-*.mp3", { eager: true, query: "?url", import: "default" });
const notes = narration.map((note) => ({ ...note, url: audioUrls[`../assets/note-${note.id}.mp3`] }));
type Note = (typeof notes)[number];
type Collection = "plan" | "saved";
const playerHelp = "Say play or practise. While listening, say pause, rewind ten seconds, or save for later.";
const practiceOptions = ["A", "B", "C"] as const;
const playbackCommands: ReadonlySet<Command["kind"]> = new Set([
  "audioPlay", "audioPause", "audioRewind", "audioReplay", "audioSave", "audioUnsave",
  "audioNext", "audioPrevious", "audioTranscript", "audioPlan", "listenLater", "voiceNote",
  "home", "stop", "orientation", "help", "progress", "learn", "paths", "study", "tests", "repeat",
  "next", "previous", "back", "practice", "test", "continuePath", "results", "studyLibrary",
]);

interface AudioOptions {
  root: HTMLElement;
  voiceControls: () => string;
  bindVoiceControls: () => void;
  speak: (message: string, readWithoutVoice?: boolean, error?: boolean) => Promise<void>;
  home: () => void;
}

function timeLabel(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export class AudioNotes {
  private readonly progress = loadAudioProgress(notes.map(({ id }) => id));
  private collection: Collection = "plan";
  private current?: Note;
  private audio?: HTMLAudioElement;
  private persistedSecond = 0;
  private pendingSeek?: number;
  private practising = false;

  constructor(private readonly options: AudioOptions) {
    window.addEventListener("pagehide", () => this.recordPosition());
  }

  get playing(): boolean {
    return Boolean(this.audio && !this.audio.paused && !this.audio.ended);
  }

  get hint(): string {
    if (this.current && this.practising) return "Say the option you choose, or say repeat the question.";
    if (this.current) return playerHelp;
    if (!this.getList().length) return "No notes saved yet. Say lecture plan to find a note.";
    return "Say start evaporation to continue in order, or say a topic name.";
  }

  get announcement(): string {
    if (this.current) {
      if (this.practising) return this.practicePrompt();
      const position = this.audio ? Math.floor(this.audio.currentTime) : 0;
      return `${this.current.title}. Playback position: ${position} seconds. ${this.noteState(this.current)}. ${this.hint}`;
    }
    const title = this.collection === "plan" ? "Learning Paths. Evaporation. Today's lecture plan." : "Listen Later.";
    const list = this.getList();
    const progress = this.counts(list);
    const titles = list.map((note) => `${note.title}. ${this.noteState(note)}.`).join(" ");
    return `${title} ${progress} ${titles} ${this.hint}`;
  }

  acceptsDuringPlayback(command?: Command): boolean {
    return !this.playing || Boolean(command && playbackCommands.has(command.kind));
  }

  pause(): void {
    this.audio?.pause();
  }

  leave(): void {
    this.recordPosition();
    this.pause();
    this.audio = undefined;
    this.current = undefined;
    this.pendingSeek = undefined;
    this.practising = false;
  }

  open(collection: Collection, readWithoutVoice = false): void {
    this.leave();
    this.collection = collection;
    this.renderList();
    this.say(this.announcement, readWithoutVoice);
  }

  back(): void {
    if (this.practising && this.current) {
      this.practising = false;
      this.renderPractice();
      this.say(`${this.current.title}. Say play to continue with the recording.`);
    } else if (this.current) this.open(this.collection);
    else this.options.home();
  }

  continuePath(): void {
    this.collection = "plan";
    const next = notes.find((note) => !this.isComplete(note));
    if (!next) {
      this.open("plan");
      return;
    }
    this.openNote(next, !this.state(next).completed);
    if (this.state(next).completed) this.startPractice();
  }

  tryTopic(transcript: string, fromOutside = false): boolean {
    const list = fromOutside ? notes : this.getList();
    const note = this.findTopic(transcript, list);
    if (!note) return false;
    if (fromOutside) this.collection = "plan";
    this.openNote(note, !/^go back to\s+/i.test(transcript));
    return true;
  }

  recognizesTopic(transcript: string): boolean {
    return Boolean(this.findTopic(transcript, notes));
  }

  private findTopic(transcript: string, list: readonly Note[]): Note | undefined {
    const title = transcript.toLowerCase().trim().replace(/[.!?]$/, "")
      .replace(/^(?:play|open|learn|listen to|go back to|go to)\s+(?:the topic\s+)?/, "");
    return list.find((item) => item.title.toLowerCase() === title);
  }

  openNumber(number: number, autoplay: boolean, fromOutside = false): void {
    if (fromOutside) this.collection = "plan";
    const note = this.getList()[number - 1];
    if (!note) {
      if (fromOutside) this.open("plan");
      else this.notify(this.getList().length ? `Choose a voice note from one to ${this.getList().length}.` : this.hint);
      return;
    }
    this.openNote(note, autoplay);
  }

  handle(command: Command): void {
    if (command.kind === "progress") {
      const position = this.audio && this.current ? ` ${Math.floor(this.audio.currentTime)} seconds into ${this.current.title}.` : "";
      this.notify(this.counts(this.getList()) + position);
      return;
    }
    if (!this.current || !this.audio) {
      this.say(this.hint);
      return;
    }
    switch (command.kind) {
      case "practice": this.startPractice(); break;
      case "option":
        if (this.practising) this.answerPractice(command.option);
        else this.notify("Say practise to try the questions for this topic.");
        break;
      case "audioPlay": void this.play(); break;
      case "audioPause":
        this.pause();
        this.notify("Paused. Say play to resume.");
        break;
      case "audioRewind": this.rewind(); break;
      case "audioReplay": this.seekTo(0); void this.play(); break;
      case "audioSave": this.setSaved(true); break;
      case "audioUnsave": this.setSaved(false); break;
      case "audioNext":
      case "next": this.move(1); break;
      case "audioPrevious":
      case "previous": this.move(-1); break;
      case "audioTranscript": this.transcript(); break;
      default: this.say(this.hint);
    }
  }

  private getList(): Note[] {
    return this.collection === "plan" ? notes : notes.filter((note) => this.state(note).saved);
  }

  private state(note: Note): Readonly<NoteProgress> {
    return this.progress.get(note.id) ?? initialNoteProgress;
  }

  private update(note: Note, patch: Partial<NoteProgress>): void {
    this.progress.set(note.id, { ...this.state(note), ...patch });
    saveAudioProgress(this.progress);
  }

  private counts(list: Note[]): string {
    const completed = list.filter((note) => this.isComplete(note)).length;
    return `${list.length} ${list.length === 1 ? "topic" : "topics"}. ${completed} completed. ${list.length - completed} pending.`;
  }

  private isComplete(note: Note): boolean {
    const progress = this.state(note);
    return progress.completed && (progress.practised ?? 0) >= note.questions.length;
  }

  private noteState(note: Note): string {
    const state = this.state(note);
    return this.isComplete(note) ? "Completed" : state.completed ? "Recording heard. Practice pending"
      : state.second >= 1 || state.practised ? "In progress" : "Pending";
  }

  private say(message: string, readWithoutVoice = false): void {
    void this.options.speak(message, readWithoutVoice);
  }

  private notify(message: string, error = false): void {
    const status = this.element("#audio-status");
    if (status) status.textContent = message;
    void this.options.speak(message, false, error);
  }

  private element<T extends HTMLElement = HTMLElement>(selector: string): T | null {
    return this.options.root.querySelector<T>(selector);
  }

  private bind(selector: string, action: () => void): void {
    this.element(selector)?.addEventListener("click", action);
  }

  private renderList(): void {
    const list = this.getList();
    const inPlan = this.collection === "plan";
    const title = inPlan ? "Learning Paths · Evaporation" : "Listen Later";
    this.options.root.innerHTML = `
      <section class="welcome audio-view" aria-labelledby="audio-title">
        <h1 id="audio-title" tabindex="-1">${title}</h1>
        ${inPlan ? '<p class="paper-title">Today’s lecture plan</p>' : ""}
        <p>${this.counts(list)}</p>
        <p class="instruction">${this.hint}</p>
        ${this.options.voiceControls()}
        ${inPlan ? `<button type="button" id="audio-continue" class="primary-button">${notes.every((note) => this.isComplete(note)) ? "Review the path" : "Continue evaporation"}</button>` : ""}
        <ol class="test-list">${list.map((note, index) => `
          <li><button type="button" class="test-choice" data-audio-index="${index}">
            <strong>${note.title}</strong>
            <span class="test-meta">${this.noteState(note)}${inPlan && this.state(note).saved ? " · Saved for later" : ""}</span>
          </button></li>`).join("")}</ol>
        <div class="voice-actions">
          <button type="button" class="secondary-button" id="audio-other-list">${inPlan ? "Listen Later" : "Lecture plan"}</button>
          <button type="button" class="text-button" id="audio-home">Home</button>
        </div>
      </section>`;
    this.element("#audio-title")?.focus();
    this.options.bindVoiceControls();
    this.options.root.querySelectorAll<HTMLButtonElement>("[data-audio-index]").forEach((button) => {
      button.addEventListener("click", () => this.openNumber(Number(button.dataset.audioIndex) + 1, false));
    });
    this.bind("#audio-other-list", () => this.open(inPlan ? "saved" : "plan"));
    this.bind("#audio-home", this.options.home);
    this.bind("#audio-continue", () => this.continuePath());
  }

  private openNote(note: Note, autoplay: boolean): void {
    this.leave();
    this.current = note;
    const state = this.state(note);
    this.persistedSecond = state.completed ? 0 : state.second;
    this.pendingSeek = this.persistedSecond;
    this.options.root.innerHTML = `
      <section class="welcome audio-view" aria-labelledby="audio-title">
        <h1 id="audio-title" tabindex="-1">${note.title}</h1>
        <p class="eyebrow">Evaporation · Topic ${notes.indexOf(note) + 1} of ${notes.length}</p>
        <p class="instruction">${playerHelp}</p>
        ${this.options.voiceControls()}
        <audio id="voice-note-audio" src="${note.url}" preload="metadata"></audio>
        <p class="audio-position" id="audio-position"></p>
        <p id="audio-status" role="status"></p>
        <div class="voice-actions">
          <button type="button" class="primary-button" id="audio-play">Play</button>
          <button type="button" class="secondary-button" id="audio-rewind">Rewind 10 seconds</button>
          <button type="button" class="secondary-button" id="audio-replay">Replay</button>
          <button type="button" class="secondary-button" id="audio-save">Save for later</button>
          <button type="button" class="secondary-button" id="audio-practice">Practise</button>
          <button type="button" class="secondary-button" id="audio-next">Next topic</button>
          <button type="button" class="text-button" id="audio-back">${this.collection === "saved" ? "Back to Listen Later" : "Back to lecture plan"}</button>
        </div>
        <details id="audio-transcript"><summary>Transcript</summary><p>${note.transcript}</p></details>
        <section class="learning-next" id="audio-questions" aria-label="Topic practice" hidden></section>
      </section>`;
    this.audio = this.element<HTMLAudioElement>("#voice-note-audio") ?? undefined;
    const audio = this.audio;
    if (!audio) return;

    audio.addEventListener("loadedmetadata", () => {
      if (this.audio !== audio) return;
      this.restorePosition(audio);
      this.updatePlayer();
    });
    audio.addEventListener("timeupdate", () => {
      if (this.audio !== audio) return;
      this.updatePosition();
      if (Math.abs(audio.currentTime - this.persistedSecond) >= 5) this.recordPosition();
    });
    audio.addEventListener("play", () => { if (this.audio === audio) this.updatePlayer(); });
    audio.addEventListener("pause", () => {
      if (this.audio !== audio) return;
      this.updatePlayer();
      if (!audio.ended) this.recordPosition();
    });
    audio.addEventListener("ended", () => {
      if (this.audio !== audio) return;
      this.update(note, { completed: true, second: 0 });
      this.updatePlayer();
      if ((this.state(note).practised ?? 0) < note.questions.length) {
        this.startPractice("Let’s check that idea with two quick questions. ");
      } else this.notify("You’ve finished this topic. Say next topic when you’re ready.");
    });
    audio.addEventListener("error", () => {
      if (this.audio === audio) this.notify("This recording could not load. A transcript is available.", true);
    });

    this.element("#audio-title")?.focus();
    this.options.bindVoiceControls();
    this.bind("#audio-play", () => audio.paused ? void this.play() : this.pause());
    this.bind("#audio-rewind", () => this.rewind());
    this.bind("#audio-replay", () => { this.seekTo(0); void this.play(); });
    this.bind("#audio-save", () => this.setSaved(!this.state(note).saved));
    this.bind("#audio-next", () => this.move(1));
    this.bind("#audio-practice", () => this.startPractice());
    this.bind("#audio-back", () => this.open(this.collection));
    this.updatePlayer();
    if (autoplay) void this.play();
    else this.say(`${note.title}. ${this.noteState(note)}.${state.second >= 1 && !state.completed ? ` Saved position: ${Math.floor(state.second)} seconds.` : ""} ${playerHelp}`);
  }

  private restorePosition(audio: HTMLAudioElement): void {
    if (this.pendingSeek === undefined || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.min(this.pendingSeek, Math.max(0, audio.duration - 0.25));
    this.pendingSeek = undefined;
  }

  private seekTo(second: number): void {
    if (!this.audio) return;
    this.pendingSeek = Math.max(0, second);
    this.restorePosition(this.audio);
    this.recordPosition();
    this.updatePosition();
  }

  private rewind(): void {
    if (!this.audio) return;
    const from = this.pendingSeek ?? this.audio.currentTime;
    this.seekTo(from - 10);
    const message = from > 10 ? "Rewound ten seconds." : "Rewound to the beginning.";
    if (this.playing) {
      const status = this.element("#audio-status");
      if (status) status.textContent = message;
      this.say("");
    } else this.notify(message);
  }

  private async play(): Promise<void> {
    const audio = this.audio;
    if (!audio) return;
    if (this.practising) {
      this.practising = false;
      this.renderPractice();
    }
    this.say("");
    try {
      await audio.play();
    } catch (error) {
      if (this.audio !== audio || (error instanceof DOMException && error.name === "AbortError")) return;
      this.notify("Playback could not start. Use the Play button or open the transcript.", true);
    }
  }

  private recordPosition(): void {
    if (!this.current || !this.audio || this.state(this.current).completed || this.audio.ended) return;
    const second = this.pendingSeek ?? this.audio.currentTime;
    if (Math.abs(second - this.persistedSecond) < 0.25) return;
    this.persistedSecond = second;
    this.update(this.current, { second });
  }

  private updatePosition(): void {
    const position = this.element("#audio-position");
    if (!position || !this.audio) return;
    const value = `${timeLabel(this.pendingSeek ?? this.audio.currentTime)} of ${Number.isFinite(this.audio.duration) ? timeLabel(this.audio.duration) : "loading"}`;
    if (position.textContent !== value) position.textContent = value;
  }

  private updatePlayer(): void {
    const play = this.element("#audio-play");
    if (play) play.textContent = this.playing ? "Pause" : "Play";
    const save = this.element("#audio-save");
    if (save && this.current) save.textContent = this.state(this.current).saved ? "Remove from Listen Later" : "Save for later";
    this.updatePosition();
  }

  private setSaved(saved: boolean): void {
    if (!this.current) return;
    this.recordPosition();
    this.update(this.current, { saved });
    this.updatePlayer();
    this.notify(saved ? "Saved to Listen Later. Say open Listen Later to find it, or play to continue." : "Removed from Listen Later.");
  }

  private move(offset: number): void {
    const list = this.getList();
    const current = this.current ? list.indexOf(this.current) : -1;
    const next = list[current < 0 && offset < 0 ? list.length - 1 : current + offset];
    if (next) this.openNote(next, false);
    else this.notify(offset > 0 ? "You’ve reached the last topic in this list. Say lecture plan to see your progress." : "You are at the first topic.");
  }

  private practicePrompt(): string {
    const note = this.current;
    if (!note) return "";
    const index = this.state(note).practised ?? 0;
    const question = note.questions[index];
    if (!question) return "You’ve finished both practice questions. Say next topic when you’re ready.";
    const choices = question.options.map((answer, option) => `Option ${practiceOptions[option]}, ${answer}.`).join(" ");
    return `Practice question ${index + 1} of ${note.questions.length}. ${question.prompt} ${choices}`;
  }

  private startPractice(prefix = ""): void {
    if (!this.current) return;
    this.pause();
    this.practising = true;
    this.renderPractice();
    this.notify(prefix + this.practicePrompt());
  }

  private answerPractice(option: OptionKey): void {
    const note = this.current;
    if (!note || !this.practising) return;
    const index = this.state(note).practised ?? 0;
    const question = note.questions[index];
    if (!question) {
      this.notify(this.practicePrompt());
      return;
    }
    if (option !== question.answer) {
      this.notify(`Not quite. ${question.feedback} Try that question again, or say repeat the question.`);
      return;
    }
    this.update(note, { practised: index + 1 });
    this.renderPractice();
    this.notify(`That’s right. ${question.feedback} ${this.practicePrompt()}`);
  }

  private renderPractice(): void {
    const panel = this.element("#audio-questions");
    const note = this.current;
    if (!panel || !note) return;
    panel.hidden = !this.practising;
    if (!this.practising) return;
    const index = this.state(note).practised ?? 0;
    const question = note.questions[index];
    panel.innerHTML = question ? `<h2 id="audio-practice-title" tabindex="-1">Practice question ${index + 1} of ${note.questions.length}</h2>
      <fieldset class="options learning-options"><legend>${question.prompt}</legend>
      ${question.options.map((answer, option) => `<button type="button" class="option" data-note-option="${practiceOptions[option]}">
        <span class="option-key">${practiceOptions[option]}</span><span>${answer}</span></button>`).join("")}</fieldset>`
      : '<h2 id="audio-practice-title" tabindex="-1">Practice complete</h2>';
    this.element("#audio-practice-title")?.focus();
    panel.querySelectorAll<HTMLButtonElement>("[data-note-option]").forEach((button) => {
      button.addEventListener("click", () => this.answerPractice(button.dataset.noteOption as OptionKey));
    });
  }

  private transcript(): void {
    if (!this.current) return;
    const details = this.element<HTMLDetailsElement>("#audio-transcript");
    if (details) details.open = true;
    this.say(this.current.transcript, true);
  }
}
