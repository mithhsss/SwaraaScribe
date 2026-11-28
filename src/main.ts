import "./style.css";
import { loadAttempt, newAttempt, saveAttempt } from "./exam/attempt";
import { papers } from "./exam/papers";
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
const attempts = new Map(papers.map((test) => [test.id, loadAttempt(test)]));
let storageAvailable = true;
type Screen = "start" | "tests" | "question" | "review" | "submit" | "submitted";
let screen: Screen = "start";
let currentIndex = 0;
let pendingOption: OptionKey | undefined;
let voiceEnabled = false;
let speechTurn = 0;
let activeListening: ReturnType<WebSpeechEngine["listen"]> | undefined;
let voiceStatus = "";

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
      return `${paper.title} is submitted. ${progressPrompt()} Say back to tests when you're ready.`;
    default:
      return "";
  }
}

function repeatPrompt(): string {
  if (screen === "question" && pendingOption) return `${questionPrompt(false)} ${optionPrompt(pendingOption)}`;
  return screenPrompt();
}

async function prompt(message: string, readWithoutVoice = false): Promise<void> {
  const turn = ++speechTurn;
  voice.stopListening();
  voice.stopSpeaking();
  if (activeListening) await activeListening;
  if (turn !== speechTurn) return;

  if (voiceEnabled || readWithoutVoice) {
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
    const command = result.kind === "heard" && (result.confidence === 0 || result.confidence >= 0.45)
      ? parseCommand(result.transcript, screen === "tests")
      : undefined;
    if (command) handleCommand(command);
    else void prompt(`I didn’t catch that. Please say it again. ${commandHint()}`);
    return;
  }
}

function commandHint(): string {
  if (screen === "tests") return "Say test followed by its number, or say read again.";
  if (screen === "submitted") return "Say back to tests, or say read again.";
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

function handleCommand(command: Command): void {
  if (command.kind === "stop") {
    stopVoice("Voice commands are off. You can still use the exam controls.");
    return;
  }
  if (command.kind === "repeat") {
    void prompt(repeatPrompt());
    return;
  }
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
    if (command.kind === "tests") showTests();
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

function renderStart(): void {
  app.innerHTML = `
    <section class="welcome" aria-labelledby="welcome-title">
      <div class="brand-mark" aria-hidden="true">S</div>
      <p class="eyebrow">A practice exam you can take by listening</p>
      <h1 id="welcome-title">SwaraScribe</h1>
      <p class="intro">Listen to each question, choose an answer, and review your work at your own pace.</p>
      <button class="primary-button" id="start-exam">Start test</button>
      <p class="hint">Allow microphone access to answer aloud. You can also use the keyboard.</p>
    </section>
  `;
  app.querySelector<HTMLButtonElement>("#start-exam")?.focus();
  app.querySelector("#start-exam")?.addEventListener("click", () => {
    voiceEnabled = voice.canListen;
    voiceStatus = voiceEnabled ? "" : "Voice commands need a supported browser, such as Chrome, on localhost or HTTPS.";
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
  app.querySelectorAll<HTMLButtonElement>("[data-test]").forEach((button) => {
    button.addEventListener("click", () => openTest(Number(button.dataset.test)));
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
    ${voiceControls()}
    <ol class="answer-list">${rows}</ol>
    <div class="voice-actions">
      <button class="primary-button" id="download-sheet">Download answer sheet</button>
      <button class="secondary-button" id="return-home">Back to tests</button>
    </div>
  </section>`;
  app.querySelector<HTMLElement>("#done-title")?.focus();
  bindVoiceControls();
  app.querySelector("#return-home")?.addEventListener("click", () => showTests());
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
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

renderStart();
