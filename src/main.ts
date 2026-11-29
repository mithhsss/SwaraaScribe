import "./style.css";
import { loadAttempt, newAttempt, saveAttempt } from "./exam/attempt";
import { papers } from "./exam/papers";
import type { Paper } from "./exam/papers";
import { AudioNotes } from "./learning/audioNotes";
import { PdfStudy } from "./study/study";
import { parseCommand } from "./voice/commands";
import type { Command, OptionKey } from "./voice/commands";
import { WebSpeechEngine } from "./voice/webSpeech";
import { loadSpeechRate, saveSpeechRate, speechRates } from "./voice/preferences";
import { askTutor, brainConfigured, chooseIntent } from "./voice/brain";
import type { LessonTurn } from "./voice/brain";
import library from "./study/library.json";
import { storyBook } from "./study/storyBook";
import voiceNotes from "./learning/voice-notes.json";

const appElement = document.querySelector<HTMLElement>("#app");

if (!appElement) {
  throw new Error("SwaraScribe could not find its app container.");
}

const app: HTMLElement = appElement;

const voice = new WebSpeechEngine();
let speechRate = loadSpeechRate(localStorage);
const announcementTimers = new Map<string, number>();
let paper = papers[0];
let questions = paper.questions;
let attempt = newAttempt();
let answers = attempt.answers;
const attempts = new Map(papers.map((test) => [test.id, loadAttempt(test)]));
let storageAvailable = true;
type Screen = "start" | "tests" | "question" | "review" | "submit" | "submitted" | "pdf" | "audio" | "independent";
let screen: Screen = "start";
let currentIndex = 0;
let pendingOption: OptionKey | undefined;
let voiceEnabled = false;
let welcomePending = voice.canListen;
let speechTurn = 0;
let activeListening: ReturnType<WebSpeechEngine["listen"]> | undefined;
let voiceStatus = "";
const groqAvailable = brainConfigured();
const tutorSetup = "Add GROQ_API_KEY in the server’s .env file and start or restart the API server to use Learn Independently.";
let tutorStatus = "";
let tutorHistory: LessonTurn[] = [];
let pendingBrain: AbortController | undefined;
const pdfStudy = new PdfStudy({ root: app, voiceControls, bindVoiceControls, speak: prompt, home: showHome });
const audioNotes = new AudioNotes({
  root: app, voiceControls, bindVoiceControls, speak: prompt, home: showHome,
});

function showAudioNotes(collection: "plan" | "saved", readWithoutVoice = false): void {
  leavePdfStudy();
  screen = "audio";
  pendingOption = undefined;
  audioNotes.open(collection, readWithoutVoice);
}

function openVoiceNote(number: number, autoplay: boolean): void {
  const fromOutside = screen !== "audio";
  leavePdfStudy();
  screen = "audio";
  pendingOption = undefined;
  audioNotes.openNumber(number, autoplay, fromOutside);
}

function leavePdfStudy(): void {
  if (screen === "pdf") pdfStudy.leave();
}

function showPdfStudy(readWithoutVoice = false): void {
  if (screen === "pdf") {
    pdfStudy.open(readWithoutVoice);
    return;
  }
  audioNotes.leave();
  screen = "pdf";
  pendingOption = undefined;
  pdfStudy.open(readWithoutVoice);
}

function setVoiceStatus(message: string): void {
  voiceStatus = message;
  const status = app.querySelector("#voice-status");
  if (status) status.textContent = message;
}

function syncVoiceButton(): void {
  const toggle = app.querySelector("#voice-toggle");
  if (!toggle) return;
  toggle.classList.toggle("primary-button", screen === "start");
  toggle.classList.toggle("text-button", screen !== "start");
  toggle.textContent = voiceEnabled ? "Turn voice off" : "Start voice";
}

function voiceControls(): string {
  return `
    <div class="voice-controls">
      <details id="voice-settings">
        <summary>Voice settings</summary>
        <form id="voice-preferences">
          <label for="speech-rate">SwaraScribe speech rate</label>
          <select id="speech-rate" name="rate">${speechRates.map((rate) => `<option value="${rate}" ${rate === speechRate ? "selected" : ""}>${rate}×</option>`).join("")}</select>
          <button class="text-button" type="submit">Save voice settings</button>
        </form>
      </details>
      <div class="voice-actions">
        ${screen === "start" ? "" : '<button type="button" class="secondary-button" id="read-again">Read again</button>'}
        <button type="button" class="text-button" id="voice-toggle" ${voice.canListen ? "" : "hidden"}></button>
        <button type="button" class="text-button" id="stop-audio">Stop audio</button>
      </div>
      <p id="voice-status" role="status" aria-atomic="true"></p>
    </div>
  `;
}

function bindVoiceControls(): void {
  const heading = app.querySelector("h1")?.textContent;
  if (heading) document.title = `${heading} | SwaraScribe`;
  syncVoiceButton();
  setVoiceStatus(voiceStatus);
  app.querySelector<HTMLFormElement>("#voice-preferences")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const rate = speechRates.find((item) => item === Number(values.get("rate")));
    if (rate === undefined) return;
    speechRate = rate;
    const saved = saveSpeechRate(localStorage, rate);
    const message = `SwaraScribe speech rate ${rate} times. ${saved ? "Settings saved." : "Settings apply for this visit."}`;
    void prompt(message, true);
  });
  app.querySelector("#read-again")?.addEventListener("click", () => {
    void prompt(repeatPrompt(), true);
  });
  app.querySelector("#stop-audio")?.addEventListener("click", () => {
    welcomePending = false;
    audioNotes.pause();
    setVoiceStatus("Audio stopped.");
    void prompt("");
  });
  app.querySelector("#voice-toggle")?.addEventListener("click", () => {
    if (voiceEnabled) stopVoice("Voice commands are off. You can still use the keyboard controls.");
    else {
      voiceEnabled = true;
      syncVoiceButton();
      void prompt(screenPrompt());
    }
  });
}

function stopVoice(message: string): void {
  voiceEnabled = false;
  pendingBrain?.abort();
  speechTurn += 1;
  voice.stopListening();
  voice.stopSpeaking();
  syncVoiceButton();
  setVoiceStatus(message);
}

function announce(message: string, error = false): void {
  const id = error ? "app-error" : "app-announcement";
  const region = document.getElementById(id);
  if (!region) return;
  window.clearTimeout(announcementTimers.get(id));
  region.textContent = "";
  announcementTimers.set(id, window.setTimeout(() => {
    region.textContent = message;
    announcementTimers.delete(id);
  }, 50));
}

function persistAttempt(): void {
  attempt.index = currentIndex;
  attempts.set(paper.id, attempt);
  storageAvailable = saveAttempt(paper, attempt);
}

function isFlagged(index: number): boolean {
  return attempt.flagged.includes(questions[index].id);
}

function progressPrompt(): string {
  const answered = Object.keys(answers).length;
  const remaining = questions.length - answered;
  return `${answered} of ${questions.length} answered. ${remaining} ${remaining === 1 ? "question remains" : "questions remain"} unanswered. ${attempt.flagged.length} marked for review.`;
}

function testStatus(id: string): string {
  const saved = attempts.get(id);
  if (saved?.submittedAt) return "Submitted";
  return saved ? "In progress" : "Ready";
}

function testsPrompt(): string {
  const scheduled = papers.filter((test) => !attempts.get(test.id)?.submittedAt).length;
  const availability = scheduled
    ? `You have ${scheduled} practice ${scheduled === 1 ? "quiz" : "quizzes"} available.`
    : "You have completed all practice quizzes.";
  const list = papers.map((test, index) => `Quiz ${index + 1}, ${test.title}, ${test.questions.length} questions, ${testStatus(test.id)}.`);
  return `${availability} ${list.join(" ")} Say attend quiz followed by its number, or say its title.`;
}

function showTests(prefix = "", readWithoutVoice = false): void {
  leavePdfStudy();
  audioNotes.leave();
  screen = "tests";
  pendingOption = undefined;
  renderTests();
  void prompt(prefix + testsPrompt(), readWithoutVoice);
}

function openTest(index: number): void {
  const selected = papers[index];
  if (!selected) {
    void prompt(`Choose a test from one to ${papers.length}.`);
    return;
  }
  openPaper(selected);
}

function openPaper(selected: Paper): void {
  leavePdfStudy();
  audioNotes.leave();
  paper = selected;
  questions = paper.questions;
  const saved = attempts.get(paper.id);
  attempt = saved ?? newAttempt();
  answers = attempt.answers;
  currentIndex = attempt.index;
  if (attempt.submittedAt) {
    screen = "submitted";
    renderSubmitted();
    void prompt(screenPrompt());
  } else {
    showQuestion(currentIndex, `${saved ? "Resuming" : "Starting"} ${paper.title}. `);
  }
}

function scorePrompt(): string {
  const correct = questions.filter((question) => answers[question.id] === question.answer).length;
  return `${correct} of ${questions.length} correct.`;
}

function reviewResultPrompt(): string {
  const missed = questions.filter((question) => answers[question.id] !== question.answer);
  if (!missed.length) return "You got every question right.";
  return missed.map((question) => `Question ${questions.indexOf(question) + 1}. ${question.prompt} The correct answer is ${question.options[question.answer]}. ${question.explanation}`).join(" ");
}

function showIndependent(readWithoutVoice = false): void {
  leavePdfStudy();
  audioNotes.leave();
  screen = "independent";
  pendingOption = undefined;
  tutorStatus = "Checking whether the Groq tutor is available.";
  app.innerHTML = `<section class="welcome" aria-labelledby="independent-title">
    <h1 id="independent-title" tabindex="-1">Learn Independently</h1>
    <p class="intro" id="tutor-status" role="status">${tutorStatus}</p>
    ${voiceControls()}
    <form id="tutor-form" hidden>
      <label for="tutor-input">What would you like to learn?</label>
      <div class="voice-actions">
        <input id="tutor-input" required maxlength="500">
        <button class="primary-button" type="submit">Ask tutor</button>
      </div>
    </form>
    <p id="tutor-reply"></p>
    <button type="button" class="secondary-button" id="independent-home">Home</button>
  </section>`;
  const form = app.querySelector<HTMLFormElement>("#tutor-form");
  const status = app.querySelector("#tutor-status");
  app.querySelector<HTMLElement>("#independent-title")?.focus();
  bindVoiceControls();
  app.querySelector("#independent-home")?.addEventListener("click", showHome);
  void prompt(screenPrompt(), readWithoutVoice);
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = app.querySelector<HTMLInputElement>("#tutor-input");
    if (input) void tutorTurn(input.value);
  });
  void groqAvailable.then((available) => {
    if (!status?.isConnected || !form) return;
    tutorStatus = available ? "Tell me what you want to learn, or continue your lesson." : tutorSetup;
    status.textContent = tutorStatus;
    form.hidden = !available;
    const latest = tutorHistory.at(-1);
    const reply = app.querySelector("#tutor-reply");
    if (reply && latest?.role === "assistant") reply.textContent = latest.content;
    void prompt(tutorStatus, readWithoutVoice);
  });
}

async function tutorTurn(message: string): Promise<void> {
  if (!message.trim()) { void prompt("Tell me what topic you want to learn."); return; }
  if (!await groqAvailable) {
    if (screen === "independent") void prompt(tutorSetup);
    return;
  }
  if (screen !== "independent") return;
  pendingBrain?.abort();
  voice.stopListening();
  voice.stopSpeaking();
  const controller = new AbortController();
  pendingBrain = controller;
  const turn = ++speechTurn;
  const userTurn: LessonTurn = { role: "user", content: message.trim().slice(0, 500) };
  setVoiceStatus("Waiting for the tutor…");
  try {
    const reply = await askTutor(userTurn.content, tutorHistory, controller.signal);
    if (speechTurn !== turn) return;
    tutorHistory = [...tutorHistory, userTurn, { role: "assistant", content: reply } as const].slice(-8);
    const output = app.querySelector("#tutor-reply");
    if (output) output.textContent = reply;
    const input = app.querySelector<HTMLInputElement>("#tutor-input");
    if (input?.value.trim() === message.trim()) input.value = "";
    setVoiceStatus("");
    void prompt(reply, true);
  } catch (error) {
    if (speechTurn !== turn) return;
    const message = error instanceof Error && error.name === "Error"
      ? error.message : "The tutor is temporarily unavailable. Try again.";
    setVoiceStatus(message);
    void prompt(message, true, true);
  } finally {
    if (pendingBrain === controller) pendingBrain = undefined;
  }
}

function setFlag(flagged: boolean): void {
  const id = questions[currentIndex].id;
  if (flagged && !isFlagged(currentIndex)) attempt.flagged.push(id);
  if (!flagged) attempt.flagged = attempt.flagged.filter((questionId) => questionId !== id);
  persistAttempt();
  refreshQuestionTools();
  void prompt(`Question ${currentIndex + 1} ${flagged ? "marked for review" : "removed from review"}. ${commandHint()}`);
}

function visitFlagged(next: boolean): void {
  const flagged = questions.flatMap((_, index) => isFlagged(index) ? [index] : []);
  if (!flagged.length) {
    void prompt("No questions are marked for review. " + commandHint());
    return;
  }
  const index = next ? flagged.find((item) => item > currentIndex) ?? flagged[0] : flagged[0];
  showQuestion(index);
}

function describeAnswer(index: number): string {
  const question = questions[index];
  const option = answers[question.id];
  return option ? `Option ${option}, ${question.options[option]}` : "Unanswered";
}

function questionPrompt(includeHint = true): string {
  const question = questions[currentIndex];
  const options = (Object.keys(question.options) as OptionKey[]).map(
    (key) => `Option ${key}, ${question.options[key]}.`,
  ).join(" ");
  const saved = answers[question.id] ? `Saved answer: ${describeAnswer(currentIndex)}. ` : "";
  const flagged = isFlagged(currentIndex) ? "Marked for review. " : "";
  const hint = includeHint ? "Say an option or say read again." : "";
  return `Question ${currentIndex + 1} of ${questions.length}. ${question.prompt} ${options} ${saved}${flagged}${hint}`;
}

function optionPrompt(option: OptionKey): string {
  return `You selected option ${option}, ${questions[currentIndex].options[option]}. Shall we proceed? Say yes to save and continue, no to cancel, or say another option.`;
}

function screenPrompt(): string {
  switch (screen) {
    case "start":
      return "SwaraScribe home. Choose Learning Paths, Quizzes, Study Library, Learn Independently, or Listen Later. Say what can I say for help.";
    case "independent":
      return `Learn Independently. ${tutorStatus} Say home or go back.`;
    case "pdf":
      return pdfStudy.orientation;
    case "audio":
      return audioNotes.announcement;
    case "tests":
      return testsPrompt();
    case "question":
      return pendingOption ? optionPrompt(pendingOption) : questionPrompt();
    case "review":
      return `Review your answers. ${progressPrompt()} ${questions.map((_, index) => `Question ${index + 1}. ${describeAnswer(index)}.${isFlagged(index) ? " Marked for review." : ""}`).join(" ")} Say review flagged, go to question followed by its number, or say submit exam.`;
    case "submit": {
      return `${progressPrompt()} Say yes to submit or no to return to review.`;
    }
    case "submitted":
      return `${paper.title} results. ${scorePrompt()} Say review my results to hear corrections, or say practice quizzes.`;
  }
}

function repeatPrompt(): string {
  if (screen === "independent" && tutorHistory.length) return tutorHistory.at(-1)!.content;
  if (screen === "pdf") return pdfStudy.repeatMessage;
  if (screen === "question" && pendingOption) return `${questionPrompt(false)} ${optionPrompt(pendingOption)}`;
  return screenPrompt();
}

async function prompt(message: string, readWithoutVoice = false, error = false): Promise<void> {
  const turn = ++speechTurn;
  pendingBrain?.abort();
  for (const timer of announcementTimers.values()) window.clearTimeout(timer);
  announcementTimers.clear();
  voice.stopListening();
  voice.stopSpeaking();
  if (activeListening) await activeListening;
  if (turn !== speechTurn) return;

  const greeting = welcomePending && voiceEnabled;
  const narration = greeting ? `Welcome to SwaraScribe. ${message || screenPrompt()} Say stop to turn voice off.` : message;
  if (narration && (voiceEnabled || readWithoutVoice)) {
    audioNotes.pause();
    setVoiceStatus("Reading aloud…");
    const spoken = await voice.speak(narration, speechRate);
    if (turn !== speechTurn) return;
    if (!spoken) {
      if (greeting && !navigator.userActivation?.hasBeenActive) {
        const instruction = "Your browser paused the welcome audio. Press Enter or tap the page to hear it and start voice commands.";
        stopVoice(instruction);
        announce(instruction);
        focusVoiceRetry();
        return;
      }
      const error = "Read aloud is unavailable. Check your browser audio settings or use the keyboard controls.";
      stopVoice(error);
      announce(error, true);
      focusVoiceRetry();
      return;
    }
    if (greeting) welcomePending = false;
  } else if (message) {
    announce(message, error);
  }

  if (!voiceEnabled) {
    if (voiceStatus === "Reading aloud…") setVoiceStatus("");
    return;
  }

  while (turn === speechTurn) {
    if (voiceStatus !== "Listening for your command…") setVoiceStatus("Starting microphone…");
    const listening = voice.listen(() => {
      if (turn === speechTurn && voiceStatus !== "Listening for your command…") {
        setVoiceStatus("Listening for your command…");
      }
    });
    activeListening = listening;
    const result = await listening;
    if (activeListening === listening) activeListening = undefined;
    if (turn !== speechTurn || result.kind === "cancelled") return;
    if (result.kind === "silence") continue;
    if (result.kind === "error") {
      stopVoice(result.message);
      audioNotes.pause();
      focusVoiceRetry();
      const message = `${result.message} Activate Start voice to try again, or use keyboard controls.`;
      announce(message, true);
      void voice.speak(message, speechRate);
      return;
    }
    const transcript = result.kind === "heard" && (result.confidence === 0 || result.confidence >= 0.45)
      ? result.transcript : "";
    const command = transcript ? parseCommand(transcript, screen === "tests") : undefined;
    if (screen === "independent" && transcript && (!command || command.kind === "continuePath" || command.kind === "paths"
      && /^evaporation$/i.test(transcript.trim()))) {
      void tutorTurn(transcript);
      return;
    }
    if (!command && transcript && tryNamedDestination(transcript)) return;
    if (screen === "pdf" && transcript && pdfStudy.tryQuestion(transcript, command)) return;
    if (command?.kind !== "stop" && !audioNotes.acceptsDuringPlayback(command)) continue;
    if (command) handleCommand(command);
    else if (transcript) await interpretCommand(transcript, turn);
    else void prompt(`I didn’t catch that. Please say it again. ${commandHint()}`);
    return;
  }
}

async function interpretCommand(transcript: string, turn: number): Promise<void> {
  const available = await groqAvailable;
  if (turn !== speechTurn) return;
  if (available) {
    const phrases = [
      "go home", "go back", "what can I say", "where am I", "stop voice", "read again",
      "open Study Library", "open Learning Paths", "open Learn Independently", "open Listen Later",
      "open Quizzes",
      ...papers.map(({ title }) => `attend ${title}`),
      ...[...library, storyBook].map(({ title }) => `open ${title}`),
      ...voiceNotes.map(({ title }) => `open ${title}`),
    ];
    const candidates = phrases.map((phrase) => ({ label: phrase, phrase }));
    if (screen === "question") {
      for (const [option, text] of Object.entries(questions[currentIndex].options)) {
        candidates.push({ label: `Select option ${option}: ${text}`, phrase: `option ${option}` });
      }
      for (const phrase of ["next question", "previous question", "mark for review", "review answers", "pause test"]) {
        candidates.push({ label: phrase, phrase });
      }
    }
    if (screen === "pdf" || screen === "audio") {
      const actions = screen === "pdf" ? ["read section", "next section", "contents", "return to reading"]
        : ["play", "pause audio", "rewind ten seconds", "next topic", "save for later"];
      for (const phrase of actions) candidates.push({ label: phrase, phrase });
    }
    const controller = new AbortController();
    pendingBrain = controller;
    setVoiceStatus("Interpreting your command…");
    const choice = await chooseIntent(transcript, candidates.map(({ label }) => label), controller.signal);
    if (pendingBrain === controller) pendingBrain = undefined;
    if (turn !== speechTurn) return;
    const candidate = candidates[choice - 1];
    if (candidate) {
      const action = parseCommand(candidate.phrase, screen === "tests");
      if (action) { handleCommand(action); return; }
      if (tryNamedDestination(candidate.phrase)) return;
    }
  }
  void prompt(`I didn’t catch that. Please say it again. ${commandHint()}`);
}

function focusVoiceRetry(): void {
  if (screen === "start" && document.activeElement?.id === "welcome-title") {
    app.querySelector<HTMLButtonElement>("#voice-toggle")?.focus();
  }
}

function tryNamedDestination(transcript: string): boolean {
  const namedRoute = /^(?:open|read|attend|play|go back to|go to)\s+/i.test(transcript);
  const name = transcript.toLowerCase().trim().replace(/[.!?]$/, "")
    .replace(/^(?:attend|open|go back to|go to) (?:the )?/, "").replace(/ (?:page|results)$/, "");
  if (screen === "tests" || namedRoute) {
    const selected = papers.find((item) => item.title.toLowerCase() === name);
    if (selected) {
      openPaper(selected);
      return true;
    }
  }
  if (screen === "pdf" && pdfStudy.tryCatalog(transcript)) return true;
  if (namedRoute && pdfStudy.recognizesBook(transcript)) {
    showPdfStudy();
    return pdfStudy.tryCatalog(transcript);
  }
  if (screen === "audio" && audioNotes.tryTopic(transcript)) return true;
  if (namedRoute && audioNotes.recognizesTopic(transcript)) {
    leavePdfStudy();
    screen = "audio";
    pendingOption = undefined;
    return audioNotes.tryTopic(transcript, true);
  }
  return false;
}

function commandHint(): string {
  if (screen === "audio") return audioNotes.hint;
  if (screen === "start") return screenPrompt();
  if (screen === "independent") return "Say what you want to learn, read again, or go back.";
  if (screen === "pdf") return pdfStudy.hint;
  if (screen === "tests") return "Say attend quiz followed by its number, or say a quiz title.";
  if (screen === "submitted") return "Say review my results or practice quizzes.";
  if (screen === "submit") return "Say yes to submit or no to return to review.";
  if (screen === "review") return "Say go to question followed by its number, or say submit exam.";
  if (pendingOption) return "Say yes, no, or another option.";
  return "Say an option, read again, or review answers.";
}

function showQuestion(index: number, prefix = ""): void {
  screen = "question";
  pendingOption = undefined;
  currentIndex = index;
  persistAttempt();
  renderQuestion();
  void prompt(prefix + questionPrompt());
}

function showReview(prefix = ""): void {
  screen = "review";
  pendingOption = undefined;
  renderReview();
  void prompt(prefix + screenPrompt());
}

function requestSubmission(): void {
  screen = "submit";
  pendingOption = undefined;
  renderReview();
  void prompt(screenPrompt());
}

function submitExam(): void {
  attempt.submittedAt = new Date().toISOString();
  persistAttempt();
  screen = "submitted";
  renderSubmitted();
  void prompt(screenPrompt());
}

function nextQuestion(prefix = ""): void {
  if (currentIndex === questions.length - 1) showReview(prefix);
  else showQuestion(currentIndex + 1, prefix);
}

function goBack(): void {
  switch (screen) {
    case "audio": audioNotes.back(); break;
    case "pdf": pdfStudy.back(); break;
    case "submit": showReview(); break;
    case "review": showQuestion(currentIndex); break;
    case "question": handleCommand({ kind: "pause" }); break;
    case "submitted": showTests(); break;
    case "start": void prompt(screenPrompt()); break;
    default: showHome();
  }
}

function handleCommand(command: Command): void {
  if (command.kind === "stop") {
    audioNotes.pause();
    const message = "Voice stopped. Use Start voice to turn it back on.";
    stopVoice(message);
    void voice.speak(message, speechRate);
    return;
  }
  if (command.kind === "orientation") {
    const heading = app.querySelector("h1")?.textContent ?? "SwaraScribe";
    const location = screen === "question" ? `Question ${currentIndex + 1} of ${questions.length}. ` : "";
    const message = screen === "audio" ? audioNotes.announcement
      : screen === "pdf" ? pdfStudy.orientation : `${location}${heading}. ${commandHint()}`;
    void prompt(message);
    return;
  }
  if (command.kind === "help") {
    const extra = screen === "question" ? " Say review this, how many questions are remaining, or pause test." : "";
    void prompt(commandHint() + extra + " You can say go back, home, or open Listen Later from any screen.");
    return;
  }
  if (command.kind === "audioPlan" || command.kind === "listenLater") {
    showAudioNotes(command.kind === "audioPlan" ? "plan" : "saved");
    return;
  }
  if (command.kind === "voiceNote") {
    openVoiceNote(command.note, command.play);
    return;
  }
  if (command.kind === "lesson") {
    openVoiceNote(command.lesson, false);
    return;
  }
  if (command.kind === "repeat") {
    void prompt(repeatPrompt());
    return;
  }
  if (command.kind === "home") {
    showHome();
    return;
  }
  if (command.kind === "back") {
    goBack();
    return;
  }
  if (command.kind === "study") {
    showPdfStudy();
    return;
  }
  if (command.kind === "studyLibrary" && screen !== "pdf") {
    showPdfStudy();
    pdfStudy.handle(command);
    return;
  }
  if (command.kind === "results" && attempt.submittedAt) {
    leavePdfStudy();
    audioNotes.leave();
    screen = "submitted";
    renderSubmitted();
    void prompt(screenPrompt());
    return;
  }
  if (command.kind === "paths") {
    showAudioNotes("plan");
    return;
  }
  if (command.kind === "learn") {
    showIndependent();
    return;
  }
  if (command.kind === "continuePath") {
    leavePdfStudy();
    screen = "audio";
    pendingOption = undefined;
    audioNotes.continuePath();
    return;
  }
  if (command.kind === "tests" && screen !== "question" && screen !== "review" && screen !== "submit") {
    showTests();
    return;
  }
  if (command.kind === "test") {
    openTest(command.test - 1);
    return;
  }
  if (screen === "pdf") {
    pdfStudy.handle(command);
    return;
  }
  if (screen === "audio") {
    audioNotes.handle(command);
    return;
  }
  if (screen === "tests" || screen === "independent" || screen === "start") {
    void prompt(commandHint());
    return;
  }
  if (screen === "submitted") {
    if (command.kind === "missed" || command.kind === "review") void prompt(reviewResultPrompt());
    else void prompt(commandHint());
    return;
  }
  if (command.kind === "progress") {
    void prompt(progressPrompt() + " " + commandHint());
    return;
  }
  if (command.kind === "pause" || command.kind === "tests") {
    persistAttempt();
    showTests(storageAvailable ? "Test paused. Your progress is saved. " : "Test paused. Your progress is available until you close this page. ");
    return;
  }
  if (screen === "submit") {
    if (command.kind === "yes") submitExam();
    else if (command.kind === "no" || command.kind === "review") showReview();
    else void prompt(commandHint());
    return;
  }

  switch (command.kind) {
    case "flag":
    case "unflag":
      if (screen !== "question") break;
      setFlag(command.kind === "flag");
      return;
    case "flagged":
    case "nextFlagged":
      visitFlagged(command.kind === "nextFlagged");
      return;
    case "option":
      if (screen !== "question") break;
      pendingOption = command.option;
      updateAnswerInstruction();
      void prompt(optionPrompt(command.option));
      return;
    case "yes":
      if (screen !== "question" || !pendingOption) break;
      answers[questions[currentIndex].id] = pendingOption;
      nextQuestion("Answer saved. ");
      return;
    case "no":
    case "change":
      if (screen !== "question") break;
      pendingOption = undefined;
      updateAnswerInstruction();
      void prompt("Say the option you want to select.");
      return;
    case "jump":
      if (command.question > questions.length) {
        void prompt(`This paper has ${questions.length} questions. Say a question number from one to ${questions.length}.`);
      } else {
        showQuestion(command.question - 1);
      }
      return;
    case "next":
      if (screen !== "question") break;
      nextQuestion();
      return;
    case "previous":
      if (screen === "review") showQuestion(currentIndex);
      else if (currentIndex > 0) showQuestion(currentIndex - 1);
      else void prompt("You are already on the first question. " + commandHint());
      return;
    case "review":
      showReview();
      return;
    case "submit":
      requestSubmission();
      return;
  }
  void prompt(commandHint());
}

function showHome(): void {
  leavePdfStudy();
  audioNotes.leave();
  screen = "start";
  pendingOption = undefined;
  renderStart();
  void prompt(screenPrompt());
}

function renderStart(): void {
  app.innerHTML = `
    <section class="welcome" aria-labelledby="welcome-title">
      <div class="brand-mark" aria-hidden="true">S</div>
      <h1 id="welcome-title" tabindex="-1">SwaraScribe</h1>
      <p id="app-mode" role="status">Checking app mode…</p>
      <p class="intro">Follow an audio lesson, explore the study library, or take a practice quiz.</p>
      ${voiceControls()}
      <nav class="voice-actions" aria-label="Learning sections">
        <button class="secondary-button" id="open-paths">Learning Paths</button>
        <button class="secondary-button" id="start-exam">Quizzes</button>
        <button class="secondary-button" id="open-pdf">Study Library</button>
        <button class="secondary-button" id="open-learn">Learn Independently</button>
        <button class="secondary-button" id="open-listen-later">Listen Later</button>
      </nav>
      <p class="hint">Voice starts automatically when supported. Allow microphone access if asked. If voice is off, use Start voice or navigate with the keyboard.</p>
    </section>
  `;
  app.querySelector<HTMLElement>("#welcome-title")?.focus();
  const mode = app.querySelector("#app-mode");
  void groqAvailable.then((configured) => {
    if (!mode?.isConnected) return;
    mode.textContent = configured
      ? "Groq configured. Standard controls remain available if Groq is unavailable."
      : "Default mode · No Groq API key available. Voice commands, lessons, quizzes, and the Study Library still work.";
  });
  bindVoiceControls();
  app.querySelector("#open-listen-later")?.addEventListener("click", () => {
    showAudioNotes("saved");
  });
  app.querySelector("#open-learn")?.addEventListener("click", () => {
    showIndependent();
  });
  app.querySelector("#open-paths")?.addEventListener("click", () => {
    showAudioNotes("plan");
  });
  app.querySelector("#open-pdf")?.addEventListener("click", () => {
    showPdfStudy();
  });
  app.querySelector("#start-exam")?.addEventListener("click", () => {
    showTests();
  });
}

function renderTests(): void {
  const scheduled = papers.filter((test) => !attempts.get(test.id)?.submittedAt).length;
  const available = scheduled
    ? `${scheduled} practice ${scheduled === 1 ? "quiz" : "quizzes"} remaining.`
    : "All practice quizzes are complete.";
  app.innerHTML = `
    <section class="welcome test-picker" aria-labelledby="tests-title">
      <h1 id="tests-title" tabindex="-1">Practice quizzes</h1>
      <button class="text-button" id="tests-home">Home</button>
      <p>${available}</p>
      <p class="instruction">Say “attend quiz one” or choose a quiz below.</p>
      ${voiceControls()}
      <ol class="test-list">
        ${papers.map((test, index) => {
          const status = testStatus(test.id);
          const action = status === "Submitted" ? "View answers" : status === "In progress" ? "Resume" : "Attend quiz";
          return `<li><button type="button" class="test-choice" data-test="${index}">
            <span class="test-number">Quiz ${index + 1}</span>
            <strong>${test.title}</strong>
            <span class="test-meta">${test.questions.length} questions · ${status}</span>
            <span class="test-action">${action}</span>
          </button></li>`;
        }).join("")}
      </ol>
    </section>`;
  app.querySelector<HTMLElement>("#tests-title")?.focus();
  bindVoiceControls();
  app.querySelector("#tests-home")?.addEventListener("click", showHome);
  app.querySelectorAll<HTMLButtonElement>("[data-test]").forEach((button) => {
    button.addEventListener("click", () => openTest(Number(button.dataset.test)));
  });
}

function refreshQuestionTools(): void {
  const flag = app.querySelector("#flag-question");
  if (flag) flag.setAttribute("aria-pressed", String(isFlagged(currentIndex)));
  const flagNote = app.querySelector("#flag-note");
  if (flagNote) flagNote.textContent = isFlagged(currentIndex) ? "Marked for review" : "";
  const progress = app.querySelector("#exam-counts");
  if (progress) progress.textContent = progressPrompt();
}

function updateAnswerInstruction(): void {
  const instruction = app.querySelector("#answer-instruction");
  if (instruction) {
    instruction.textContent = pendingOption
      ? `Option ${pendingOption} pending. Say yes to save, no to cancel, or choose another option.`
      : "Choose one answer";
  }
}

function renderQuestion(): void {
  const question = questions[currentIndex];
  const selected = answers[question.id];
  const keys = Object.keys(question.options) as OptionKey[];
  app.innerHTML = `
    <section class="exam" aria-labelledby="question-title">
      <header class="topbar">
        <div><strong>SwaraScribe</strong><span class="topbar-subtitle">${paper.title}</span></div>
        <span class="progress-label">Question ${currentIndex + 1} of ${questions.length}</span>
      </header>
      <div class="question-area">
        <p class="eyebrow">Question ${currentIndex + 1}</p>
        <h1 id="question-title" tabindex="-1">${question.prompt}</h1>
        <p class="instruction" id="answer-instruction" aria-live="polite">Choose one answer</p>
        ${voiceControls()}
        <button type="button" class="secondary-button flag-button" id="flag-question" aria-pressed="false">Mark for review</button>
        <span class="question-state" id="flag-note"></span>
        <fieldset class="options">
          <legend class="sr-only">Answer choices</legend>
          ${keys.map((key) => `<label class="option ${selected === key ? "selected" : ""}"><input type="radio" name="answer" value="${key}" ${selected === key ? "checked" : ""}><span class="option-key">${key}</span><span>${question.options[key]}</span></label>`).join("")}
        </fieldset>
      </div>
      <div class="exam-tools">
        <p id="exam-counts" role="status"></p>
        <div class="voice-actions">
          <button class="text-button" id="open-review">Review answers</button>
          <button class="text-button" id="pause-test">Pause test</button>
        </div>
      </div>
      <footer class="exam-footer">
        <button class="secondary-button" id="previous" ${currentIndex === 0 ? "disabled" : ""}>Previous</button>
        <span class="saved-status" aria-live="polite">${selected ? `Answer ${selected} saved` : "No answer saved"}</span>
        <button class="primary-button" id="next">${currentIndex === questions.length - 1 ? "Review answers" : "Next question"}</button>
      </footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#question-title")?.focus();
  bindVoiceControls();
  refreshQuestionTools();
  app.querySelector("#flag-question")?.addEventListener("click", () => setFlag(!isFlagged(currentIndex)));
  app.querySelector("#open-review")?.addEventListener("click", () => showReview());
  app.querySelector("#pause-test")?.addEventListener("click", () => handleCommand({ kind: "pause" }));
  app.querySelectorAll<HTMLInputElement>('input[name="answer"]').forEach((input) => {
    input.addEventListener("change", () => {
      answers[question.id] = input.value as OptionKey;
      pendingOption = undefined;
      persistAttempt();
      refreshQuestionTools();
      updateAnswerInstruction();
      const status = app.querySelector(".saved-status");
      if (status) status.textContent = `Answer ${input.value} saved`;
      app.querySelectorAll(".option").forEach((label) => {
        label.classList.toggle("selected", label === input.closest("label"));
      });
      void prompt(`Answer ${input.value} saved. Say next to continue or say another option.`);
    });
  });
  app.querySelector("#previous")?.addEventListener("click", () => showQuestion(currentIndex - 1));
  app.querySelector("#next")?.addEventListener("click", () => nextQuestion());
}

function renderReview(): void {
  const confirming = screen === "submit";
  const rows = questions.map((question, index) => {
    const answer = answers[question.id];
    const answerText = answer ? `${answer}. ${question.options[answer]}` : "Not answered";
    return `<li><span>Question ${index + 1}${isFlagged(index) ? " · Flagged" : ""}</span><strong>${answerText}</strong>${confirming ? "" : `<button class="text-button" data-question="${index}" aria-label="Change question ${index + 1}">Change</button>`}</li>`;
  }).join("");
  app.innerHTML = `
    <section class="review" aria-labelledby="review-title">
      <header class="topbar"><strong>SwaraScribe</strong><span class="topbar-subtitle">${paper.title}</span></header>
      <div class="question-area">
        <h1 id="review-title" tabindex="-1">${confirming ? "Submit your exam?" : "Review your answers"}</h1>
        <p class="instruction">${confirming ? "Confirm to submit the answers below." : "Choose a question to change an answer, or submit when you’re ready."}</p>
        ${voiceControls()}
        ${!confirming && attempt.flagged.length ? '<button class="secondary-button" id="review-flagged">Review flagged questions</button>' : ""}
        <ol class="answer-list">${rows}</ol>
      </div>
      <footer class="exam-footer"><button class="secondary-button" id="back-to-exam">${confirming ? "Back to review" : "Back to exam"}</button><span class="saved-status">${progressPrompt()}</span><button class="primary-button" id="submit">${confirming ? "Confirm submission" : "Submit exam"}</button></footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#review-title")?.focus();
  bindVoiceControls();
  app.querySelector("#review-flagged")?.addEventListener("click", () => visitFlagged(false));
  app.querySelectorAll<HTMLButtonElement>("[data-question]").forEach((button) => button.addEventListener("click", () => {
    showQuestion(Number(button.dataset.question));
  }));
  app.querySelector("#back-to-exam")?.addEventListener("click", () => confirming ? showReview() : showQuestion(currentIndex));
  app.querySelector("#submit")?.addEventListener("click", () => confirming ? submitExam() : requestSubmission());
}

function renderSubmitted(): void {
  const rows = questions.map((question, index) => {
    const answer = answers[question.id];
    const choice = answer ? question.options[answer] : "Unanswered";
    const result = answer === question.answer ? "Correct" : `Correct answer: ${question.options[question.answer]}. ${question.explanation}`;
    return `<li><span>Question ${index + 1}</span><div><strong>${question.prompt}</strong><p>Your answer: ${choice}. ${result}</p></div></li>`;
  }).join("");
  app.innerHTML = `<section class="review" aria-labelledby="done-title">
    <h1 id="done-title" tabindex="-1">${paper.title} results</h1>
    <p class="paper-title">${paper.title}</p>
    <p>${progressPrompt()}</p>
    <p><strong>${scorePrompt()}</strong></p>
    ${voiceControls()}
    <ol class="answer-list">${rows}</ol>
    <div class="voice-actions">
      <button class="primary-button" id="download-sheet">Download answer sheet</button>
      <button class="secondary-button" id="review-missed">Review my results</button>
      <button class="secondary-button" id="return-home">Back to practice quizzes</button>
    </div>
  </section>`;
  app.querySelector<HTMLElement>("#done-title")?.focus();
  bindVoiceControls();
  app.querySelector("#return-home")?.addEventListener("click", () => showTests());
  app.querySelector("#review-missed")?.addEventListener("click", () => void prompt(reviewResultPrompt(), true));
  app.querySelector("#download-sheet")?.addEventListener("click", downloadAnswerSheet);
}

function downloadAnswerSheet(): void {
  const rows = questions.map((question, index) => `${index + 1}. ${question.prompt}\n${describeAnswer(index)}`);
  const file = new Blob([[paper.title, progressPrompt(), ...rows].join("\n\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${paper.id}-answer-sheet.txt`;
  link.click();
  void prompt("Answer sheet download started.");
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  if (!voiceEnabled && voiceStatus !== "Reading aloud…" && !audioNotes.playing) return;
  welcomePending = false;
  audioNotes.pause();
  stopVoice("Audio stopped. Use Start voice to resume voice commands.");
});

function resumeWelcome(event: MouseEvent | KeyboardEvent): void {
  if (!event.isTrusted || !welcomePending || voiceEnabled || screen !== "start") return;
  if (event instanceof KeyboardEvent && !["Enter", " ", "Tab"].includes(event.key)) return;
  if (event.target instanceof Element && event.target.closest("#stop-audio")) return;
  if (event.target instanceof Element && event.target.closest("#voice-toggle")) {
    // Enter and Space already activate the focused button. Tab can start speech
    // on browsers that count it as activation and still move focus normally.
    if (!(event instanceof KeyboardEvent) || event.key !== "Tab") return;
  }
  if (event instanceof KeyboardEvent && !navigator.userActivation?.isActive) return;
  voiceEnabled = true;
  syncVoiceButton();
  const turn = speechTurn;
  queueMicrotask(() => {
    if (turn === speechTurn && voiceEnabled) void prompt("");
  });
}

document.addEventListener("click", resumeWelcome, true);
document.addEventListener("keydown", resumeWelcome, true);
renderStart();
if (voice.canListen) {
  voiceEnabled = true;
  syncVoiceButton();
  void prompt("");
} else {
  setVoiceStatus("Voice commands need a supported browser and a secure connection. Keyboard controls are available.");
}
