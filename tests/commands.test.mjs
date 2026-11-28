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
