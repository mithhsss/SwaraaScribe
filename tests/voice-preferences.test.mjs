import assert from "node:assert/strict";
import test from "node:test";
import { loadVoicePreferences, saveVoicePreferences } from "../src/voice/preferences.ts";

test("voice output and rate survive reload without touching other saved data", () => {
  const values = new Map([["exam", "saved"]]);
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(loadVoicePreferences(storage), undefined);
  assert.equal(saveVoicePreferences(storage, { mode: "reader", rate: 2 }), true);
  assert.deepEqual(loadVoicePreferences(storage), { mode: "reader", rate: 2 });
  assert.equal(values.get("exam"), "saved");
});

test("invalid values and blocked storage have safe defaults", () => {
  assert.equal(loadVoicePreferences({ getItem: () => "{" }), undefined);
  assert.deepEqual(loadVoicePreferences({ getItem: () => '{"mode":"voice","rate":20}' }), { mode: "voice", rate: 1 });
  assert.equal(saveVoicePreferences({ setItem() { throw new Error("blocked"); } }, { mode: "reader", rate: 0.75 }), false);
});
