import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadLessonProgress, missedLessons, saveLessonProgress, scienceLessons } from "../src/learning/science.ts";

test("each science question maps to a lesson and missing answers are revisitable", () => {
  const { questions } = JSON.parse(readFileSync(new URL("../data/sample-paper.json", import.meta.url), "utf8"));
  assert.deepEqual(scienceLessons.map((lesson) => lesson.quizQuestionId), questions.map((question) => question.id));
  for (const [index, lesson] of scienceLessons.entries()) {
    assert.ok(questions[index].options[lesson.quizAnswer]);
  }
  assert.deepEqual(missedLessons({ q1: "A", q2: "D" }), [1, 2]);
  assert.deepEqual(missedLessons({ q1: "A", q2: "B", q3: "C" }), []);
});

test("reloads completed lessons and ignores invalid saved lesson ids", () => {
  let saved;
  globalThis.localStorage = {
    getItem: () => saved,
    setItem: (_, value) => { saved = value; },
  };
  assert.deepEqual([...loadLessonProgress()], []);
  saveLessonProgress(new Set(["evaporation", "unknown"]));
  assert.deepEqual([...loadLessonProgress()], ["evaporation"]);
});
