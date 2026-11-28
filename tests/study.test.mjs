import assert from "node:assert/strict";
import test from "node:test";
import { findPassage, keyPassage, pageParts, sampleNotes } from "../src/study/content.ts";
import { parseCommand } from "../src/voice/commands.ts";

const pages = sampleNotes.map((note, index) => ({ number: index + 1, text: note.paragraphs.join(" ") }));

test("PDF questions return a source passage with its original page", () => {
  const passage = findPassage(pages, "Where do droplets on a cold glass come from?", 1);
  assert.equal(passage?.page, 2);
  assert.ok(passage?.text.includes("The water comes from vapour in the surrounding air"));
  assert.equal(findPassage(pages, "What is the price of a laptop?", 1), undefined);
});

test("reading chunks and key passages keep the original text", () => {
  const text = "Water can evaporate. Water vapour mixes with surrounding air.";
  assert.deepEqual(pageParts(text, 45), ["Water can evaporate.", "Water vapour mixes with surrounding air."]);
  assert.equal(keyPassage(text), text);
  assert.equal(keyPassage(" "), "");
});

test("recognizes PDF navigation without changing quiz navigation", () => {
  assert.deepEqual(parseCommand("go to page two"), { kind: "studyPage", page: 2 });
  assert.deepEqual(parseCommand("where does it say that?"), { kind: "studySource" });
  assert.deepEqual(parseCommand("explain this"), { kind: "studyExplain" });
  assert.deepEqual(parseCommand("go to question two"), { kind: "jump", question: 2 });
});

test("recognizes interactive book commands alongside PDF and quiz commands", () => {
  assert.deepEqual(parseCommand("open the study library"), { kind: "study" });
  assert.deepEqual(parseCommand("read contents"), { kind: "studyContents" });
  assert.deepEqual(parseCommand("describe the figure"), { kind: "studyFigure" });
  assert.deepEqual(parseCommand("next section"), { kind: "next" });
  assert.deepEqual(parseCommand("try a question"), { kind: "practice" });
  assert.deepEqual(parseCommand("return to reading"), { kind: "studyReturn" });
});
