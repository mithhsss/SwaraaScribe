import assert from "node:assert/strict";
import test from "node:test";
import { loadAudioProgress, saveAudioProgress } from "../src/learning/audioProgress.ts";

test("saved notes, completion and playback position survive reload", () => {
  let stored = null;
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (_, value) => { stored = value; },
  };
  const saved = { saved: true, completed: false, second: 12.5 };
  const finished = { saved: false, completed: true, second: 0, practised: 2 };
  assert.equal(loadAudioProgress(["roots"]).size, 0);
  saveAudioProgress(new Map([["roots", saved], ["magnets", finished], ["unused", saved]]));
  assert.deepEqual(loadAudioProgress(["roots", "magnets"]), new Map([["roots", saved], ["magnets", finished]]));
});
