import samplePaper from "../data/sample-paper.json";
import "./style.css";
import { parseCommand } from "./voice/commands";
import type { Command, OptionKey } from "./voice/commands";
import { WebSpeechEngine } from "./voice/webSpeech";

const appElement = document.querySelector<HTMLElement>("#app");

if (!appElement) {
  throw new Error("SwaraScribe could not find its app container.");
}

const app: HTMLElement = appElement;

const answers: Record<string, OptionKey> = {};
const voice = new WebSpeechEngine();
const questions = samplePaper.questions;
type Screen = "start" | "question" | "review" | "submit" | "submitted";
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
  const hint = includeHint ? "Say an option or say read again." : "";
  return `Question ${currentIndex + 1} of ${questions.length}. ${question.prompt} ${options} ${saved}${hint}`;
}

function optionPrompt(option: OptionKey): string {
  return `You selected option ${option}, ${questions[currentIndex].options[option]}. Shall we proceed? Say yes to save and continue, no to cancel, or say another option.`;
}

function screenPrompt(): string {
  switch (screen) {
    case "question":
      return pendingOption ? optionPrompt(pendingOption) : questionPrompt();
    case "review":
      return `Review your answers. ${questions.map((_, index) => `Question ${index + 1}. ${describeAnswer(index)}.`).join(" ")} Say go to question followed by its number, or say submit exam.`;
    case "submit": {
      const answered = Object.keys(answers).length;
      return `You have answered ${answered} of ${questions.length} questions. ${questions.length - answered} unanswered. Say yes to submit or no to return to review.`;
    }
    case "submitted":
      return "Your exam has been submitted.";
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

  if (!voiceEnabled || screen === "submitted") {
    if (voiceStatus === "Reading aloud…") setVoiceStatus("");
    return;
  }

  setVoiceStatus("Starting microphone…");
  const listening = voice.listen(() => {
    if (turn === speechTurn) setVoiceStatus("Listening for your command…");
  });
  activeListening = listening;
  const result = await listening;
  if (activeListening === listening) activeListening = undefined;
  if (turn !== speechTurn || result.kind === "cancelled") return;
  if (result.kind === "error") {
    stopVoice(result.message);
    return;
  }
  const command = result.kind === "heard" && (result.confidence === 0 || result.confidence >= 0.45)
    ? parseCommand(result.transcript)
    : undefined;
  if (command) handleCommand(command);
  else void prompt(`I didn’t catch that. Please say it again. ${commandHint()}`);
}

function commandHint(): string {
  if (screen === "submit") return "Say yes to submit or no to return to review.";
  if (screen === "review") return "Say go to question followed by its number, or say submit exam.";
  if (pendingOption) return "Say yes, no, or another option.";
  return "Say an option, read again, or review answers.";
}

function showQuestion(index: number, prefix = ""): void {
  screen = "question";
  pendingOption = undefined;
  currentIndex = index;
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
  if (screen === "submit") {
    if (command.kind === "yes") submitExam();
    else if (command.kind === "no" || command.kind === "review") showReview();
    else void prompt(commandHint());
    return;
  }

  switch (command.kind) {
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
      <p class="paper-title">${samplePaper.title} <span>${samplePaper.questions.length} questions</span></p>
      <button class="primary-button" id="start-exam">Start exam</button>
      <p class="hint">Allow microphone access to answer aloud. You can also use the keyboard.</p>
    </section>
  `;
  app.querySelector<HTMLButtonElement>("#start-exam")?.focus();
  app.querySelector("#start-exam")?.addEventListener("click", () => {
    voiceEnabled = voice.canListen;
    voiceStatus = voiceEnabled ? "" : "Voice commands need a supported browser, such as Chrome, on localhost or HTTPS.";
    screen = "question";
    renderQuestion();
    void prompt(questionPrompt(), true);
  });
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
  const question = samplePaper.questions[currentIndex];
  const selected = answers[question.id];
  const keys = Object.keys(question.options) as OptionKey[];
  app.innerHTML = `
    <section class="exam" aria-labelledby="question-title">
      <header class="topbar">
        <div><strong>SwaraScribe</strong><span class="topbar-subtitle">${samplePaper.title}</span></div>
        <span class="progress-label">Question ${currentIndex + 1} of ${samplePaper.questions.length}</span>
      </header>
      <div class="progress-track" role="progressbar" aria-label="Exam progress" aria-valuemin="1" aria-valuemax="${samplePaper.questions.length}" aria-valuenow="${currentIndex + 1}"><span style="width:${((currentIndex + 1) / samplePaper.questions.length) * 100}%"></span></div>
      <div class="question-area">
        <p class="eyebrow">Question ${currentIndex + 1}</p>
        <h1 id="question-title" tabindex="-1">${question.prompt}</h1>
        <p class="instruction" id="answer-instruction" aria-live="polite">Choose one answer</p>
        ${voiceControls()}
        <fieldset class="options">
          <legend class="sr-only">Answer choices</legend>
          ${keys.map((key) => `<label class="option ${selected === key ? "selected" : ""}"><input type="radio" name="answer" value="${key}" ${selected === key ? "checked" : ""}><span class="option-key">${key}</span><span>${question.options[key]}</span></label>`).join("")}
        </fieldset>
      </div>
      <footer class="exam-footer">
        <button class="secondary-button" id="previous" ${currentIndex === 0 ? "disabled" : ""}>Previous</button>
        <span class="saved-status" aria-live="polite">${selected ? `Answer ${selected} saved` : "No answer saved"}</span>
        <button class="primary-button" id="next">${currentIndex === samplePaper.questions.length - 1 ? "Review answers" : "Next question"}</button>
      </footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#question-title")?.focus();
  bindVoiceControls();
  app.querySelectorAll<HTMLInputElement>('input[name="answer"]').forEach((input) => {
    input.addEventListener("change", () => {
      answers[question.id] = input.value as OptionKey;
      pendingOption = undefined;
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
  const rows = samplePaper.questions.map((question, index) => {
    const answer = answers[question.id];
    const answerText = answer ? `${answer}. ${question.options[answer]}` : "Not answered";
    return `<li><span>Question ${index + 1}</span><strong>${answerText}</strong>${confirming ? "" : `<button class="text-button" data-question="${index}" aria-label="Change question ${index + 1}">Change</button>`}</li>`;
  }).join("");
  app.innerHTML = `
    <section class="review" aria-labelledby="review-title">
      <header class="topbar"><strong>SwaraScribe</strong><span class="topbar-subtitle">${samplePaper.title}</span></header>
      <div class="question-area">
        <h1 id="review-title" tabindex="-1">${confirming ? "Submit your exam?" : "Review your answers"}</h1>
        <p class="instruction">${confirming ? "Confirm to submit the answers below." : "Choose a question to change an answer, or submit when you’re ready."}</p>
        ${voiceControls()}
        <ol class="answer-list">${rows}</ol>
      </div>
      <footer class="exam-footer"><button class="secondary-button" id="back-to-exam">${confirming ? "Back to review" : "Back to exam"}</button><span class="saved-status">${Object.keys(answers).length} of ${samplePaper.questions.length} answered</span><button class="primary-button" id="submit">${confirming ? "Confirm submission" : "Submit exam"}</button></footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#review-title")?.focus();
  bindVoiceControls();
  app.querySelectorAll<HTMLButtonElement>("[data-question]").forEach((button) => button.addEventListener("click", () => {
    showQuestion(Number(button.dataset.question));
  }));
  app.querySelector("#back-to-exam")?.addEventListener("click", () => confirming ? showReview() : showQuestion(currentIndex));
  app.querySelector("#submit")?.addEventListener("click", () => confirming ? submitExam() : requestSubmission());
}

function renderSubmitted(): void {
  const rows = samplePaper.questions.map((question, index) => {
    const answer = answers[question.id];
    return `<li><span>Question ${index + 1}</span><strong>${answer ? `${answer}. ${question.options[answer]}` : "Not answered"}</strong></li>`;
  }).join("");
  app.innerHTML = `<section class="review" aria-labelledby="done-title"><div class="brand-mark" aria-hidden="true">✓</div><h1 id="done-title" tabindex="-1">Exam submitted</h1><p id="voice-status" role="status"></p><ol class="answer-list">${rows}</ol><button class="secondary-button" id="return-home">Return to start</button></section>`;
  app.querySelector<HTMLElement>("#done-title")?.focus();
  app.querySelector("#return-home")?.addEventListener("click", () => {
    stopVoice("");
    screen = "start";
    currentIndex = 0;
    for (const key of Object.keys(answers)) delete answers[key];
    renderStart();
  });
}

renderStart();
