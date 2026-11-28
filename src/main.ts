import samplePaper from "../data/sample-paper.json";

const app = document.querySelector<HTMLElement>("#app");

if (!app) {
  throw new Error("SwaraScribe could not find its app container.");
}

app.innerHTML = `
  <h1>SwaraScribe</h1>
  <p>Voice-operated practice exams for blind and low-vision learners.</p>
  <p>${samplePaper.questions.length} sample questions are ready for the next milestone.</p>
`;
