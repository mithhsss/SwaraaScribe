import assert from "node:assert/strict";
import test from "node:test";
import { parseCommand } from "../src/voice/commands.ts";

test("recognizes options and common spoken variants", () => {
  for (const [phrase, option] of [
    ["Option A.", "A"], ["option bee", "B"], ["option be", "B"],
    ["change to option see", "C"], ["select option D", "D"], ["option two", "B"],
  ]) {
    assert.deepEqual(parseCommand(phrase), { kind: "option", option });
  }
});

test("recognizes repeat, confirmation, review, and submission commands", () => {
  for (const [phrase, kind] of [
    ["Read again!", "repeat"], ["yes", "yes"], ["no", "no"], ["review answers", "review"],
    ["submit exam", "submit"], ["next question", "next"], ["previous question", "previous"],
  ]) {
    assert.deepEqual(parseCommand(phrase), { kind });
  }
});

test("recognizes question numbers and rejects ambiguous phrases", () => {
  assert.deepEqual(parseCommand("go to question two"), { kind: "jump", question: 2 });
  assert.deepEqual(parseCommand("go to question 3"), { kind: "jump", question: 3 });
  for (const phrase of ["go to question zero", "option E", "yes or no", "option A or B", ""]) {
    assert.equal(parseCommand(phrase), undefined);
  }
});

test("selects a test by number while preserving numeric answer choices inside exams", () => {
  assert.deepEqual(parseCommand("start test two", true), { kind: "test", test: 2 });
  assert.deepEqual(parseCommand("three", true), { kind: "test", test: 3 });
  assert.deepEqual(parseCommand("three"), { kind: "option", option: "C" });
  assert.deepEqual(parseCommand("test 4"), { kind: "test", test: 4 });
});

test("distinguishes marking a question, reviewing answers, and reporting progress", () => {
  for (const [phrase, kind] of [
    ["review this", "flag"], ["unflag this", "unflag"], ["review answers", "review"],
    ["review flagged", "flagged"], ["next flagged", "nextFlagged"],
    ["how many questions are remaining", "progress"], ["pause test", "pause"], ["back to tests", "tests"],
  ]) {
    assert.deepEqual(parseCommand(phrase), { kind });
  }
});

test("recognizes learning navigation and keeps lesson choice distinct from quiz choice", () => {
  assert.deepEqual(parseCommand("lesson two"), { kind: "lesson", lesson: 2 });
  assert.deepEqual(parseCommand("open topic 3"), { kind: "lesson", lesson: 3 });
  for (const [phrase, kind] of [
    ["learning paths", "paths"], ["continue my path", "continuePath"],
    ["give me an example", "example"], ["try a question", "practice"], ["explain again", "explain"],
    ["start path quiz", "pathQuiz"], ["review what I missed", "missed"], ["back to results", "results"],
  ]) {
    assert.deepEqual(parseCommand(phrase), { kind });
  }
});

test("recognizes media controls without changing the exam pause command", () => {
  for (const [phrase, kind] of [
    ["watch video", "video"], ["play", "videoPlay"], ["pause", "videoPause"],
    ["rewind ten seconds", "videoRewind"], ["rewind 10 seconds", "videoRewind"],
    ["read transcript", "videoTranscript"], ["back to lesson", "backToLesson"],
    ["pause test", "pause"],
  ]) {
    assert.deepEqual(parseCommand(phrase), { kind });
  }
});
