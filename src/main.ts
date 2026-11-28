import samplePaper from "../data/sample-paper.json";
import "./style.css";

const appElement = document.querySelector<HTMLElement>("#app");

if (!appElement) {
  throw new Error("SwaraScribe could not find its app container.");
}

const app: HTMLElement = appElement;

type OptionKey = keyof (typeof samplePaper.questions)[number]["options"];

const answers: Record<string, OptionKey> = {};
let currentIndex = 0;

function renderStart(): void {
  app.innerHTML = `
    <section class="welcome" aria-labelledby="welcome-title">
      <div class="brand-mark" aria-hidden="true">S</div>
      <p class="eyebrow">A practice exam you can take by listening</p>
      <h1 id="welcome-title">SwaraScribe</h1>
      <p class="intro">Listen to each question, choose an answer, and review your work at your own pace.</p>
      <p class="paper-title">${samplePaper.title} <span>${samplePaper.questions.length} questions</span></p>
      <button class="primary-button" id="start-exam">Start practice exam</button>
      <p class="hint">You can use Tab, arrow keys, and Enter to navigate.</p>
    </section>
  `;
  app.querySelector<HTMLButtonElement>("#start-exam")?.focus();
  app.querySelector("#start-exam")?.addEventListener("click", () => {
    renderQuestion();
  });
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
        <p class="instruction">Choose one answer</p>
        <fieldset class="options">
          <legend class="sr-only">Answer choices</legend>
          ${keys.map((key) => `<label class="option ${selected === key ? "selected" : ""}"><input type="radio" name="answer" value="${key}" ${selected === key ? "checked" : ""}><span class="option-key">${key}</span><span>${question.options[key]}</span></label>`).join("")}
        </fieldset>
      </div>
      <footer class="exam-footer">
        <button class="secondary-button" id="previous" ${currentIndex === 0 ? "disabled" : ""}>Previous</button>
        <span class="saved-status" aria-live="polite">${selected ? `Answer ${selected} saved` : "No answer selected"}</span>
        <button class="primary-button" id="next">${currentIndex === samplePaper.questions.length - 1 ? "Review answers" : "Next question"}</button>
      </footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#question-title")?.focus();
  app.querySelectorAll<HTMLInputElement>('input[name="answer"]').forEach((input) => {
    input.addEventListener("change", () => {
      answers[question.id] = input.value as OptionKey;
      renderQuestion();
      app.querySelector<HTMLInputElement>(`input[value="${input.value}"]`)?.focus();
    });
  });
  app.querySelector("#previous")?.addEventListener("click", () => move(-1));
  app.querySelector("#next")?.addEventListener("click", () => {
    if (currentIndex === samplePaper.questions.length - 1) renderReview();
    else move(1);
  });
}

function move(offset: number): void {
  currentIndex += offset;
  renderQuestion();
}

function renderReview(): void {
  const rows = samplePaper.questions.map((question, index) => {
    const answer = answers[question.id];
    const answerText = answer ? `${answer}. ${question.options[answer]}` : "Not answered";
    return `<li><span>Question ${index + 1}</span><strong>${answerText}</strong><button class="text-button" data-question="${index}">Change</button></li>`;
  }).join("");
  app.innerHTML = `
    <section class="review" aria-labelledby="review-title">
      <header class="topbar"><strong>SwaraScribe</strong><span class="topbar-subtitle">${samplePaper.title}</span></header>
      <div class="question-area">
        <p class="eyebrow">Your progress</p><h1 id="review-title" tabindex="-1">Review your answers</h1>
        <p class="instruction">Select Change to return to a question.</p>
        <ol class="answer-list">${rows}</ol>
      </div>
      <footer class="exam-footer"><button class="secondary-button" id="back-to-exam">Back to exam</button><span class="saved-status">${Object.keys(answers).length} of ${samplePaper.questions.length} answered</span><button class="primary-button" id="submit">Submit practice exam</button></footer>
    </section>
  `;
  app.querySelector<HTMLElement>("#review-title")?.focus();
  app.querySelectorAll<HTMLButtonElement>("[data-question]").forEach((button) => button.addEventListener("click", () => {
    currentIndex = Number(button.dataset.question);
    renderQuestion();
  }));
  app.querySelector("#back-to-exam")?.addEventListener("click", () => renderQuestion());
  app.querySelector("#submit")?.addEventListener("click", renderSubmitted);
}

function renderSubmitted(): void {
  const rows = samplePaper.questions.map((question, index) => {
    const answer = answers[question.id];
    return `<li><span>Question ${index + 1}</span><strong>${answer ? `${answer}. ${question.options[answer]}` : "Not answered"}</strong></li>`;
  }).join("");
  app.innerHTML = `<section class="review" aria-labelledby="done-title"><div class="brand-mark" aria-hidden="true">✓</div><p class="eyebrow">Practice complete</p><h1 id="done-title" tabindex="-1">Your answers are saved</h1><ol class="answer-list">${rows}</ol><button class="secondary-button" id="return-home">Return to start</button></section>`;
  app.querySelector<HTMLElement>("#done-title")?.focus();
  app.querySelector("#return-home")?.addEventListener("click", () => {
    currentIndex = 0;
    for (const key of Object.keys(answers)) delete answers[key];
    renderStart();
  });
}

renderStart();
