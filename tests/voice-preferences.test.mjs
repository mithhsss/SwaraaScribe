import assert from "node:assert/strict";
import test from "node:test";
import { loadSpeechRate, saveSpeechRate } from "../src/voice/preferences.ts";

test("speech rate survives reload and preserves rates saved with the old voice picker", () => {
  const values = new Map([["exam", "saved"]]);
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(loadSpeechRate(storage), 1);
  assert.equal(loadSpeechRate({ getItem: () => '{"mode":"reader","rate":1.5}' }), 1.5);
  assert.equal(saveSpeechRate(storage, 2), true);
  assert.equal(loadSpeechRate(storage), 2);
  assert.equal(values.get("exam"), "saved");
});

test("invalid values and blocked storage have safe defaults", () => {
  assert.equal(loadSpeechRate({ getItem: () => "{" }), 1);
  assert.equal(loadSpeechRate({ getItem: () => '{"rate":20}' }), 1);
  assert.equal(saveSpeechRate({ setItem() { throw new Error("blocked"); } }, 0.75), false);
});
