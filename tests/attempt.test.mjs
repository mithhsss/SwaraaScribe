import assert from "node:assert/strict";
import test from "node:test";
import { loadAttempt, newAttempt, saveAttempt } from "../src/exam/attempt.ts";

const science = { id: "science", questions: [{ id: "q1", options: { A: "Roots", B: "Leaves" } }, { id: "q2", options: { A: "Water" } }] };
const maths = { id: "maths", questions: [{ id: "q1", options: { A: "Two" } }] };

test("restores saved answers, flags, and position independently for each paper", () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  const attempt = newAttempt();
  attempt.answers.q1 = "B";
  attempt.flagged.push("q2");
  attempt.index = 1;
  assert.equal(saveAttempt(science, attempt), true);
  assert.deepEqual(loadAttempt(science), attempt);
  assert.equal(loadAttempt(maths), undefined);

  attempt.submittedAt = "2026-11-28T09:30:00.000Z";
  assert.equal(saveAttempt(science, attempt), true);
  assert.deepEqual(loadAttempt(science), attempt);
});
