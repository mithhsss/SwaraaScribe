import "./style.css";
import { loadAttempt, newAttempt, saveAttempt } from "./exam/attempt";
import { papers, sciencePaper, sciencePathQuiz } from "./exam/papers";
import type { Paper } from "./exam/papers";
import { loadLessonProgress, missedLessons, saveLessonProgress, scienceLessons } from "./learning/science";
import { lessonList, pathTitle, practiceChoices } from "./learning/views";
import { videoHelp, videoMarkup, videoTitle, videoTranscript } from "./learning/video";
import { PdfStudy } from "./study/study";
import { parseCommand } from "./voice/commands";
import type { Command, OptionKey } from "./voice/commands";
import { WebSpeechEngine } from "./voice/webSpeech";

const appElement = document.querySelector<HTMLElement>("#app");

if (!appElement) {
  throw new Error("SwaraScribe could not find its app container.");
}

const app: HTMLElement = appElement;

const voice = new WebSpeechEngine();
let paper = papers[0];
let questions = paper.questions;
let attempt = newAttempt();
let answers = attempt.answers;
const attempts = new Map([...papers, sciencePathQuiz].map((test) => [test.id, loadAttempt(test)]));
let storageAvailable = true;
type LearningScreen = "learn" | "paths" | "lesson" | "example" | "practice" | "feedback" | "missed" | "video";
type LessonSource = "learn" | "paths" | "missed";
type Screen = "start" | "tests" | "question" | "review" | "submit" | "submitted" | "pdf" | LearningScreen;
let screen: Screen = "start";
const lessonIndices = scienceLessons.map((_, index) => index);
const completedLessons = loadLessonProgress();
let lessonIndex = 0;
let lessonSource: LessonSource = "learn";
let practiceChoice: OptionKey = "A";
let currentIndex = 0;
let pendingOption: OptionKey | undefined;
let voiceEnabled = false;
let speechTurn = 0;
let activeListening: ReturnType<WebSpeechEngine["listen"]> | undefined;
let voiceStatus = "";
const pdfStudy = new PdfStudy({ root: app, voiceControls, bindVoiceControls, speak: prompt, home: showHome });

function leavePdfStudy(): void {
  if (screen === "pdf") pdfStudy.leave();
}

function showPdfStudy(readWithoutVoice = false): void {
  if (screen === "pdf") {
    void prompt(pdfStudy.hint);
    return;
  }
  pauseLessonVideo();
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
  toggle.textContent = voiceEnabled ? "Turn voice off" : "Turn voice on";
}

function voiceControls(): string {
  return `
    <div class="voice-controls">
      <div class="voice-actions">
        <button type="button" class="secondary-button" id="read-again">Read again</button>
        <button type="button" class="text-button" id="voice-toggle" ${voice.canListen ? "" : "hidden"}></button>
      </div>
      <p id="voice-status" role="status"></p>
    </div>
  `;
}

function bindVoiceControls(): void {
  syncVoiceButton();
  setVoiceStatus(voiceStatus);
  app.querySelector("#read-again")?.addEventListener("click", () => {
    void prompt(repeatPrompt(), true);
  });
  app.querySelector("#voice-toggle")?.addEventListener("click", () => {
    if (voiceEnabled) stopVoice("Voice commands are off. You can still use the exam controls.");
    else {
      voiceEnabled = true;
      syncVoiceButton();
      void prompt(screenPrompt());
    }
  });
}

function stopVoice(message: string): void {
  voiceEnabled = false;
  speechTurn += 1;
  voice.stopListening();
  voice.stopSpeaking();
  syncVoiceButton();
  setVoiceStatus(message);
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
    ? `You have ${scheduled} practice ${scheduled === 1 ? "test" : "tests"} scheduled for today.`
    : "You have completed all of today's practice tests.";
  const list = papers.map((test, index) => `Test ${index + 1}, ${test.title}, ${test.questions.length} questions, ${testStatus(test.id)}.`);
  return `${availability} ${list.join(" ")} Say test followed by its number.`;
}

function showTests(prefix = "", readWithoutVoice = false): void {
  leavePdfStudy();
  pauseLessonVideo();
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
  pauseLessonVideo();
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

function pathProgress(): string {
  return `${completedLessons.size} of ${scienceLessons.length} lessons practised.`;
}

function pathQuizAction(): string {
  const saved = attempts.get(sciencePathQuiz.id);
  if (saved?.submittedAt) return "View path quiz results";
  return saved ? "Resume path quiz" : "Start path quiz";
}

function showLearning(next: LearningScreen, readWithoutVoice = false): void {
  leavePdfStudy();
  pauseLessonVideo();
  screen = next;
  pendingOption = undefined;
  renderLearning(next);
  void prompt(screenPrompt(), readWithoutVoice);
}

function openLesson(index: number, source: LessonSource = lessonSource): void {
  if (!scienceLessons[index]) {
    void prompt(`Choose a lesson from one to ${scienceLessons.length}.`);
    return;
  }
  if (source === "missed" && !missedLessons(answers).includes(index)) {
    void prompt("That lesson is outside this quiz review. Say browse lessons to find it.");
    return;
  }
  lessonIndex = index;
  lessonSource = source;
  showLearning("lesson");
}

function openPathQuiz(): void {
  if (completedLessons.size < scienceLessons.length) {
    void prompt(`${pathProgress()} Answer each lesson’s practice question correctly to unlock the path quiz.`);
    return;
  }
  openPaper(sciencePathQuiz);
}

function continuePath(): void {
  const next = scienceLessons.findIndex((lesson) => !completedLessons.has(lesson.id));
  if (next >= 0) openLesson(next, "paths");
  else openPathQuiz();
}

function moveLesson(offset: number): void {
  const sequence = lessonSource === "missed" ? missedLessons(answers) : lessonIndices;
  const next = sequence[sequence.indexOf(lessonIndex) + offset];
  if (next !== undefined) openLesson(next);
  else showLearning(lessonSource);
}

function answerPractice(option: OptionKey): void {
  practiceChoice = option;
  const lesson = scienceLessons[lessonIndex];
  if (option === lesson.practice.answer) {
    completedLessons.add(lesson.id);
    saveLessonProgress(completedLessons);
  }
  showLearning("feedback");
}

function practiceFeedback(): string {
  const { practice } = scienceLessons[lessonIndex];
  const correct = practiceChoice === practice.answer;
  return `${correct ? "Correct." : `You chose ${practice.options[practiceChoice]}. The answer is ${practice.options[practice.answer]}.`} ${practice.feedback}`;
}

function canReviewMissed(): boolean {
  return paper.id === sciencePaper.id || paper.id === sciencePathQuiz.id;
}

function lessonVideo(): HTMLVideoElement | null {
  return app.querySelector<HTMLVideoElement>("#lesson-video");
}

function pauseLessonVideo(): void {
  lessonVideo()?.pause();
}

function setVideoStatus(message: string): void {
  const status = app.querySelector("#video-status");
  if (status && status.textContent !== message) status.textContent = message;
}

async function playLessonVideo(): Promise<void> {
  const video = lessonVideo();
  if (!video) return;
  void prompt("");
  try {
    await video.play();
  } catch (error) {
    if (video !== lessonVideo() || (error instanceof DOMException && error.name === "AbortError")) return;
    const message = "Playback could not start. Use the Play button or read the transcript.";
    setVideoStatus(message);
    if (voiceEnabled) void prompt(message);
  }
}

function rewindLessonVideo(): void {
  const video = lessonVideo();
  if (!video) return;
  if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
    setVideoStatus("Start the video before rewinding.");
    void prompt("Start the video before rewinding.");
    return;
  }
  const target = Math.max(0, video.currentTime - 10);
  video.currentTime = target;
  const message = target === 0 ? "Rewound to the beginning." : "Rewound ten seconds.";
  setVideoStatus(message);
  void prompt(video.paused ? message : "");
}

function readVideoTranscript(): void {
  pauseLessonVideo();
  const transcript = app.querySelector<HTMLElement>("#lesson-transcript");
  if (transcript) transcript.hidden = false;
  app.querySelector("#video-transcript")?.setAttribute("aria-expanded", "true");
  transcript?.focus();
  void prompt(videoTranscript, true);
}

function bindVideoControls(): void {
  const video = lessonVideo();
  const play = app.querySelector<HTMLButtonElement>("#video-play");
  if (!video || !play) return;

  const updatePlayback = () => {
    play.textContent = video.paused ? "Play" : "Pause";
    setVideoStatus(video.ended ? "Video ended." : video.paused ? "Video paused." : "Video playing.");
  };
  video.addEventListener("play", () => {
    if (video !== lessonVideo()) return;
    updatePlayback();
    if (voiceStatus === "Reading aloud…") void prompt("");
  });
  video.addEventListener("pause", () => {
    if (video === lessonVideo()) updatePlayback();
  });
  video.addEventListener("ended", updatePlayback);
  video.addEventListener("error", () => setVideoStatus("The video could not load. The transcript is available."));
  play.addEventListener("click", () => {
    if (video.paused) void playLessonVideo();
    else video.pause();
  });
  app.querySelector("#video-rewind")?.addEventListener("click", rewindLessonVideo);
  app.querySelector("#video-transcript")?.addEventListener("click", readVideoTranscript);
}

function exitQuiz(): void {
  if (paper.id === sciencePathQuiz.id) showLearning("paths");
  else showTests();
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
  const lesson = scienceLessons[lessonIndex];
  const lessonNames = () => lessonIndices.map((index) => `Lesson ${index + 1}. ${scienceLessons[index].title}.`).join(" ");
  switch (screen) {
    case "start":
      return "SwaraScribe. Say learn, learning paths, study a PDF, or quiz.";
    case "pdf":
      return pdfStudy.hint;
    case "learn":
      return `Learn. ${lessonNames()} Say lesson followed by its number.`;
    case "paths": {
      const action = completedLessons.size === scienceLessons.length
        ? `${pathQuizAction()}. Say continue my path to open the quiz.`
        : "Say continue my path to open your next lesson.";
      return `${pathTitle} learning path. ${pathProgress()} ${action} ${lessonNames()} You can also choose a lesson by number.`;
    }
    case "lesson":
      return `${lesson.title}. ${lesson.explanation} Say give me an example, try a question, or next lesson.${lesson.id === "evaporation" ? " Say watch video for the narrated clip." : ""}`;
    case "video":
      return `${videoTitle}. ${videoHelp}`;
    case "example":
      return `Here’s an example. ${lesson.example} Say try a question or explain again.`;
    case "practice":
      return `${lesson.practice.question} ${(Object.keys(lesson.practice.options) as OptionKey[]).map(
        (key) => `Option ${key}, ${lesson.practice.options[key]}.`,
      ).join(" ")} Say an option.`;
    case "feedback":
      return `${practiceFeedback()} ${lessonSource === "paths" ? pathProgress() + " " : ""}Say next lesson, try again, or explain again.`;
    case "missed": {
      const missed = missedLessons(answers);
      return missed.length
        ? `Topics to revisit. ${missed.map((index) => `Lesson ${index + 1}. ${scienceLessons[index].title}.`).join(" ")} Say lesson followed by its number, or back to results.`
        : "You answered all the science questions correctly. Say back to results.";
    }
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
      return `${paper.title} is submitted. ${progressPrompt()} ${canReviewMissed() ? `${scienceScore()} Say review what I missed to revisit lesson topics. ` : ""}${paper.id === sciencePathQuiz.id ? "Say learning paths to return to your path." : "Say back to tests when you’re ready."}`;
  }
}

function repeatPrompt(): string {
  if (screen === "pdf") return pdfStudy.repeatMessage;
  if (screen === "question" && pendingOption) return `${questionPrompt(false)} ${optionPrompt(pendingOption)}`;
  return screenPrompt();
}

async function prompt(message: string, readWithoutVoice = false): Promise<void> {
  const turn = ++speechTurn;
  voice.stopListening();
  voice.stopSpeaking();
  if (activeListening) await activeListening;
  if (turn !== speechTurn) return;

  if (message && (voiceEnabled || readWithoutVoice)) {
    pauseLessonVideo();
    setVoiceStatus("Reading aloud…");
    const spoken = await voice.speak(message);
    if (turn !== speechTurn) return;
    if (!spoken) {
      stopVoice("Read aloud is unavailable. Check your browser audio settings or use the exam controls.");
      return;
    }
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
      return;
    }
    const transcript = result.kind === "heard" && (result.confidence === 0 || result.confidence >= 0.45)
      ? result.transcript : "";
    const command = transcript ? parseCommand(transcript, screen === "tests") : undefined;
    if (screen === "pdf" && transcript && pdfStudy.tryQuestion(transcript, command)) return;
    const video = lessonVideo();
    if (video && !video.paused && command?.kind !== "videoPause" && command?.kind !== "videoRewind"
      && command?.kind !== "videoPlay" && command?.kind !== "backToLesson" && command?.kind !== "videoTranscript"
      && command?.kind !== "stop") continue;
    if (command) handleCommand(command);
    else void prompt(`I didn’t catch that. Please say it again. ${commandHint()}`);
    return;
  }
}

function commandHint(): string {
  if (screen === "video") return videoHelp;
  if (screen === "start") return "Say learn, learning paths, study a PDF, or quiz.";
  if (screen === "pdf") return pdfStudy.hint;
  if (screen === "learn" || screen === "missed") return "Say lesson followed by its number.";
  if (screen === "paths") return "Say continue my path or choose a lesson number.";
  if (screen === "practice") return "Say option A, B, C, or D.";
  if (screen === "lesson" || screen === "example") return "Say explain again, give me an example, or try a question.";
  if (screen === "feedback") return "Say next lesson, try again, or explain again.";
  if (screen === "tests") return "Say test followed by its number, or say read again.";
  if (screen === "submitted") return canReviewMissed() ? "Say review what I missed or back to tests." : "Say back to tests or read again.";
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

function handleLearningCommand(command: Command): boolean {
  if (screen === "learn" || screen === "paths" || screen === "missed") {
    if (command.kind === "lesson") openLesson(command.lesson - 1, screen);
    else void prompt(commandHint());
    return true;
  }
  if (screen === "video") {
    switch (command.kind) {
      case "videoPlay": void playLessonVideo(); break;
      case "videoPause":
        pauseLessonVideo();
        void prompt("Video paused. Say play to resume.");
        break;
      case "videoRewind": rewindLessonVideo(); break;
      case "videoTranscript": readVideoTranscript(); break;
      case "backToLesson":
      case "explain": showLearning("lesson"); break;
      case "practice": showLearning("practice"); break;
      default: void prompt(videoHelp);
    }
    return true;
  }
  if (screen !== "lesson" && screen !== "example" && screen !== "practice" && screen !== "feedback") return false;
  switch (command.kind) {
    case "video":
    case "videoPlay":
      if (scienceLessons[lessonIndex].id === "evaporation") {
        showLearning("video");
        if (command.kind === "videoPlay") void playLessonVideo();
      } else {
        void prompt("The narrated video is in the evaporation lesson.");
      }
      break;
    case "explain": showLearning("lesson"); break;
    case "example": showLearning("example"); break;
    case "practice": showLearning("practice"); break;
    case "option":
      if (screen === "practice") answerPractice(command.option);
      else void prompt("Say try a question to start practising.");
      break;
    case "next": moveLesson(1); break;
    case "previous": moveLesson(-1); break;
    default: void prompt(commandHint());
  }
  return true;
}

function handleCommand(command: Command): void {
  if (command.kind === "stop") {
    stopVoice("Voice commands are off. You can still use the exam controls.");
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
  if (command.kind === "study") {
    showPdfStudy();
    return;
  }
  if (command.kind === "learn" || command.kind === "paths") {
    showLearning(command.kind);
    return;
  }
  if (command.kind === "continuePath") {
    continuePath();
    return;
  }
  if (command.kind === "pathQuiz" && screen === "paths") {
    openPathQuiz();
    return;
  }
  if (command.kind === "results" &&
    (screen === "missed" || (lessonSource === "missed" && ["lesson", "example", "practice", "feedback", "video"].includes(screen)))) {
    pauseLessonVideo();
    screen = "submitted";
    renderSubmitted();
    void prompt(screenPrompt());
    return;
  }
  if (command.kind === "tests" && screen !== "question" && screen !== "review" && screen !== "submit") {
    showTests();
    return;
  }
  if (screen === "pdf") {
    pdfStudy.handle(command);
    return;
  }
  if (handleLearningCommand(command)) return;
  if (command.kind === "help") {
    const extra = screen === "question" ? " You can also say review this, how many questions are remaining, or pause test." : "";
    void prompt(commandHint() + extra);
    return;
  }
  if (screen === "tests") {
    if (command.kind === "test") openTest(command.test - 1);
    else void prompt(commandHint());
    return;
  }
  if (screen === "submitted") {
    if (command.kind === "missed" && canReviewMissed()) showLearning("missed");
    else void prompt(commandHint());
    return;
  }
  if (command.kind === "progress") {
    void prompt(progressPrompt() + " " + commandHint());
    return;
  }
  if (command.kind === "pause" || command.kind === "tests") {
    persistAttempt();
    if (paper.id === sciencePathQuiz.id) exitQuiz();
    else showTests(storageAvailable ? "Test paused. Your progress is saved. " : "Test paused. Your progress is available until you close this page. ");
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

function enableVoiceFromStart(): void {
  voiceEnabled = voice.canListen;
  voiceStatus = voiceEnabled ? "" : "Voice commands need a supported browser, such as Chrome, on localhost or HTTPS.";
}

function showHome(): void {
  leavePdfStudy();
  pauseLessonVideo();
  screen = "start";
  pendingOption = undefined;
  renderStart();
  if (voiceEnabled) void prompt(screenPrompt());
}

function renderStart(): void {
  app.innerHTML = `
    <section class="welcome" aria-labelledby="welcome-title">
      <div class="brand-mark" aria-hidden="true">S</div>
      <h1 id="welcome-title">SwaraScribe</h1>
      <p class="intro">Learn by voice with lessons, your own notes, and practice quizzes.</p>
      <div class="voice-actions">
        <button class="primary-button" id="open-learn">Learn</button>
        <button class="secondary-button" id="open-paths">Learning Paths</button>
        <button class="secondary-button" id="open-pdf">Study a PDF</button>
        <button class="secondary-button" id="start-exam">Start test</button>
      </div>
      <p class="hint">Allow microphone access to use voice commands. You can also use the keyboard.</p>
      ${voiceControls()}
    </section>
  `;
  app.querySelector<HTMLButtonElement>("#open-learn")?.focus();
  bindVoiceControls();
  app.querySelector("#open-learn")?.addEventListener("click", () => {
    enableVoiceFromStart();
    showLearning("learn", true);
  });
  app.querySelector("#open-paths")?.addEventListener("click", () => {
    enableVoiceFromStart();
    showLearning("paths", true);
  });
  app.querySelector("#open-pdf")?.addEventListener("click", () => {
    enableVoiceFromStart();
    showPdfStudy(true);
  });
  app.querySelector("#start-exam")?.addEventListener("click", () => {
    enableVoiceFromStart();
    showTests("", true);
  });
}

function renderTests(): void {
  const scheduled = papers.filter((test) => !attempts.get(test.id)?.submittedAt).length;
  const available = scheduled
    ? `${scheduled} practice ${scheduled === 1 ? "test" : "tests"} scheduled for today.`
    : "All of today's practice tests are complete.";
  app.innerHTML = `
    <section class="welcome test-picker" aria-labelledby="tests-title">
      <h1 id="tests-title" tabindex="-1">Today's practice tests</h1>
      <button class="text-button" id="tests-home">Home</button>
      <p>${available}</p>
      <p class="instruction">Say “test one” or choose a test below.</p>
      ${voiceControls()}
      <ol class="test-list">
        ${papers.map((test, index) => {
          const status = testStatus(test.id);
          const action = status === "Submitted" ? "View answers" : status === "In progress" ? "Resume" : "Start";
          return `<li><button type="button" class="test-choice" data-test="${index}">
            <span class="test-number">Test ${index + 1}</span>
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

function renderLearning(view: LearningScreen): void {
  const lesson = scienceLessons[lessonIndex];
  let title = lesson.title;
  let body = "";
  const actions = new Map<string, () => void>();
  const action = (label: string, handler: () => void, primary = false): string => {
    const key = String(actions.size);
    actions.set(key, handler);
    return `<button type="button" class="${primary ? "primary-button" : "secondary-button"}" data-learning-action="${key}">${label}</button>`;
  };

  if (view === "learn") {
    title = "Learn";
    body = `<p>Choose a science lesson to study at your own pace.</p>${lessonList(lessonIndices, completedLessons)}`;
  } else if (view === "paths") {
    title = pathTitle;
    const ready = completedLessons.size === scienceLessons.length;
    const quizStatus = attempts.get(sciencePathQuiz.id)?.submittedAt ? "Path quiz complete." : "Finish the lessons, then take the path quiz.";
    body = `<p class="eyebrow">Learning Paths</p>
      <p role="status">${pathProgress()} ${quizStatus}</p>
      <div class="voice-actions">${action(ready ? pathQuizAction() : "Continue my path", continuePath, true)}</div>
      ${lessonList(lessonIndices, completedLessons)}`;
  } else if (view === "missed") {
    title = "Topics to revisit";
    const missed = missedLessons(answers);
    body = missed.length
      ? `<p>Revisit lessons linked to incorrect or unanswered questions.</p>${lessonList(missed, completedLessons)}`
      : "<p>You answered all the science questions correctly.</p>";
  } else if (view === "video") {
    title = videoTitle;
    body = videoMarkup();
  } else {
    if (view === "lesson") body = `<p class="lesson-text">${lesson.explanation}</p>`;
    if (view === "example") body = `<h2>Example</h2><p class="lesson-text">${lesson.example}</p>`;
    if (view === "practice") body = practiceChoices(lessonIndex);
    if (view === "feedback") body = `<h2>Practice feedback</h2><p class="lesson-text">${practiceFeedback()}</p>`;

    const practiceLabel = view === "feedback" ? "Try again" : "Try a question";
    const nextLabel = lessonSource === "paths" && lessonIndex === scienceLessons.length - 1 ? "Back to learning path" : "Next lesson";
    const controls = [
      view !== "practice" ? action(practiceLabel, () => showLearning("practice"), true) : "",
      view === "lesson" ? action("Give me an example", () => showLearning("example")) : action("Explain again", () => showLearning("lesson")),
      view === "lesson" && lesson.id === "evaporation" ? action("Watch video", () => showLearning("video")) : "",
      view !== "practice" ? action(nextLabel, () => moveLesson(1)) : "",
    ].join("");
    body += `<div class="voice-actions learning-next">${controls}</div>`;
  }

  const back = view === "video"
    ? action("Back to lesson", () => showLearning("lesson"))
    : view === "missed"
    ? action("Back to results", () => handleCommand({ kind: "results" }))
    : view === "learn" || view === "paths"
      ? action("Home", showHome)
      : action("Back to lesson list", () => showLearning(lessonSource));

  app.innerHTML = `<section class="welcome learning-view" aria-labelledby="learning-title">
    <h1 id="learning-title" tabindex="-1">${title}</h1>
    ${voiceControls()}
    ${body}
    <div class="voice-actions learning-next">${back}</div>
  </section>`;
  app.querySelector<HTMLElement>("#learning-title")?.focus();
  bindVoiceControls();
  if (view === "video") bindVideoControls();
  app.querySelectorAll<HTMLButtonElement>("[data-learning-action]").forEach((button) => {
    const handler = actions.get(button.dataset.learningAction ?? "");
    if (handler) button.addEventListener("click", handler);
  });
  app.querySelectorAll<HTMLButtonElement>("[data-lesson]").forEach((button) => {
    if (view !== "learn" && view !== "paths" && view !== "missed") return;
    button.addEventListener("click", () => openLesson(Number(button.dataset.lesson), view));
  });
  app.querySelectorAll<HTMLButtonElement>("[data-practice]").forEach((button) => {
    button.addEventListener("click", () => answerPractice(button.dataset.practice as OptionKey));
  });
}

function refreshQuestionTools(): void {
  app.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((button) => {
    const index = Number(button.dataset.jump);
    const answered = Boolean(answers[questions[index].id]);
    const flagged = isFlagged(index);
    button.dataset.answered = String(answered);
    button.setAttribute("aria-label", `Question ${index + 1}, ${answered ? "answered" : "unanswered"}${flagged ? ", marked for review" : ""}`);
    const state = button.querySelector(".question-state");
    if (state) state.textContent = `${answered ? "Answered" : "Unanswered"}${flagged ? " · Flagged" : ""}`;
  });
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
      <div class="exam-layout">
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
      <aside class="exam-sidebar" aria-label="Exam overview">
        <nav aria-label="Question navigation">
          <h2>Questions</h2>
          <p id="exam-counts" role="status"></p>
          <ol class="question-list">
            ${questions.map((_, index) => `<li><button type="button" data-jump="${index}" ${index === currentIndex ? 'aria-current="step"' : ""}><strong>${index + 1}</strong><span class="question-state"></span></button></li>`).join("")}
          </ol>
        </nav>
        <button class="secondary-button" id="open-review">Review answers</button>
        <button class="text-button" id="pause-test">Pause test</button>
      </aside>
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
  app.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((button) => {
    button.addEventListener("click", () => showQuestion(Number(button.dataset.jump)));
  });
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
    return `<li><span>Question ${index + 1}</span><strong>${answer ? `${answer}. ${question.options[answer]}` : "Not answered"}</strong></li>`;
  }).join("");
  app.innerHTML = `<section class="review" aria-labelledby="done-title">
    <h1 id="done-title" tabindex="-1">Exam submitted</h1>
    <p class="paper-title">${paper.title}</p>
    <p>${progressPrompt()}</p>
    ${canReviewMissed() ? `<p><strong>${scienceScore()}</strong></p>` : ""}
    ${voiceControls()}
    <ol class="answer-list">${rows}</ol>
    <div class="voice-actions">
      <button class="primary-button" id="download-sheet">Download answer sheet</button>
      ${canReviewMissed() ? '<button class="secondary-button" id="review-missed">Review what I missed</button>' : ""}
      <button class="secondary-button" id="return-home">${paper.id === sciencePathQuiz.id ? "Back to learning path" : "Back to tests"}</button>
    </div>
  </section>`;
  app.querySelector<HTMLElement>("#done-title")?.focus();
  bindVoiceControls();
  app.querySelector("#return-home")?.addEventListener("click", exitQuiz);
  app.querySelector("#review-missed")?.addEventListener("click", () => showLearning("missed"));
  app.querySelector("#download-sheet")?.addEventListener("click", downloadAnswerSheet);
}

function scienceScore(): string {
  return `${questions.length - missedLessons(answers).length} of ${questions.length} correct.`;
}

function downloadAnswerSheet(): void {
  const rows = questions.map((question, index) => `${index + 1}. ${question.prompt}\n${describeAnswer(index)}`);
  const file = new Blob([[paper.title, progressPrompt(), ...rows].join("\n\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${paper.id}-answer-sheet.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

renderStart();
