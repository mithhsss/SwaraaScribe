import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { papers } from "../src/exam/papers.ts";

test("the evaporation lesson plan has five distinct topics and two or three feedback questions per topic", () => {
  const notes = JSON.parse(readFileSync(new URL("../src/learning/voice-notes.json", import.meta.url), "utf8"));
  assert.equal(notes.length, 5);
  assert.equal(new Set(notes.map((note) => note.title)).size, notes.length);
  for (const note of notes) {
    assert.ok(note.transcript.split(" ").length > 95);
    assert.ok(note.questions.length >= 2 && note.questions.length <= 3);
    for (const question of note.questions) {
      assert.ok(question.options["ABC".indexOf(question.answer)]);
      assert.ok(question.feedback);
    }
  }
});

test("each independent scheduled quiz has five or six gradeable questions", () => {
  assert.equal(papers.length, 3);
  for (const paper of papers) {
    assert.ok(paper.questions.length >= 5 && paper.questions.length <= 6);
    for (const question of paper.questions) {
      assert.ok(question.options[question.answer]);
      assert.ok(question.explanation);
    }
  }
});
