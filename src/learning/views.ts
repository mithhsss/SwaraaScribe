import { scienceLessons } from "./science";
import type { OptionKey } from "../voice/commands";

export const pathTitle = "Everyday Science";

export function lessonList(indices: readonly number[], completed: ReadonlySet<string>): string {
  return `<ol class="test-list">
    ${indices.map((index) => {
      const lesson = scienceLessons[index];
      return `<li><button type="button" class="test-choice" data-lesson="${index}">
        <span class="test-number">Lesson ${index + 1}</span>
        <strong>${lesson.title}</strong>
        <span class="test-meta">${completed.has(lesson.id) ? "Practice completed" : "Practice available"}</span>
      </button></li>`;
    }).join("")}
  </ol>`;
}

export function practiceChoices(index: number): string {
  const practice = scienceLessons[index].practice;
  return `<fieldset class="options learning-options">
    <legend>${practice.question}</legend>
    ${(Object.keys(practice.options) as OptionKey[]).map((option) =>
      `<button type="button" class="option" data-practice="${option}">
         <span class="option-key">${option}</span><span>${practice.options[option]}</span>
       </button>`,
    ).join("")}
  </fieldset>`;
}
