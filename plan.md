# SwaraScribe Implementation Plan

## Current product structure

The application has four separate sections. The original prototype plan below records the earlier implementation stages.

1. **Learning Paths:** One ordered Evaporation course with five named audio topics, two practice questions per topic, and saved listening and practice progress.
2. **Quizzes:** A stand-alone schedule for Science, Maths, and English. Each quiz has five or six questions and gives a score and corrections after submission.
3. **Study PDFs:** A subject catalogue of bundled books. Learners can ask for book titles, open a book by name, navigate by page, and ask for evidence.
4. **Learn Independently:** A named entry reserved for a future workflow.

**Listen Later** is a utility for saved recordings. Voice navigation uses named destinations and includes spoken recovery when recognition cannot continue.

## Product goal

SwaraScribe is a voice-operated practice examination prototype for blind and low-vision learners. A learner starts an exam, listens to questions and choices, answers by voice, corrects answers, reviews the paper, and submits it. Version 1 is a local English multiple-choice demo with a bundled sample paper.

## Scope and constraints

- The main demo must start without API keys.
- The core learner flow must work by speech after the initial microphone permission.
- Keep a visible interface for setup, status, and review, with keyboard access as a fallback.
- Speech recognition: start with browser speech recognition (Web Speech API), then evaluate a local offline engine (Vosk or Whisper) on the target laptop before choosing the packaged engine.
- Spoken feedback uses browser text-to-speech.
- The first paper is a three-question sample. PDF upload comes later and supports one documented format.
- This is a practice prototype, not an approved high-stakes examination system.

> **Honesty note:** Chrome's Web Speech API sends audio to a cloud service. It is not local or offline. Describe it as "browser speech recognition (cloud)" until the offline engine replaces it.

## Stack

| Layer    | Choice                                                                                    |
| -------- | ----------------------------------------------------------------------------------------- |
| Frontend | Vite + vanilla TypeScript                                                                 |
| Backend  | None until Step 5, then FastAPI + `pdfplumber` for PDF parsing                            |
| Voice    | `SpeechEngine` interface with `WebSpeechEngine` (now) and `VoskEngine` (later)            |
| TTS      | `speechSynthesis`                                                                         |
| State    | Single exam state machine: `idle → reading → listening → confirming → review → submitted` |

## Project layout

```
swarascribe/
├─ docs/PLAN.md
├─ README.md
├─ data/sample-paper.json
├─ src/
│  ├─ main.ts
│  ├─ state/examMachine.ts
│  ├─ voice/{engine.ts, webSpeech.ts, tts.ts, commands.ts}
│  ├─ ui/{start.ts, exam.ts, review.ts}
│  └─ lib/{paper.ts, answerSheet.ts}
├─ server/            # Step 5 only
├─ Dockerfile
└─ docker-compose.yml
```

## Delivery steps

### Step 1 — Project foundation and workflow

- Create this plan, a README with setup and demo instructions, and a Vite skeleton.
- Add `data/sample-paper.json` with three questions.
- Confirm the GitHub remote.
- **Verify:** `npm run dev` loads a blank page.
- **Commit:** `feat: scaffold Vite app and sample paper`

### Step 2 — Accessible exam interface

- Start screen and exam screen with large readable controls.
- `aria-live` status region showing listening / speaking state.
- Focus management and a full keyboard path.
- All exam state lives in the app.
- **Verify:** complete the sample paper with keyboard only and with a screen reader.
- **Commit:** `feat: add accessible practice exam interface`

### Step 3 — Voice interaction

- Start/stop voice mode, speech recognition, spoken question and choices.
- Command grammar in `commands.ts`: `option A–D`, `repeat`, `next`, `previous`, `change answer`, `review`, `submit`, `yes`, `no`.
- Confirm before saving: "You chose B. Say yes to confirm."
- Pause recognition while text-to-speech is speaking.
- Handle: mic denied, unsupported browser, no speech heard (re-prompt after timeout), low-confidence match (ask again).
- **Verify:** unit tests for the command parser, including misheard variants ("bee", "see", "be"); manual run in Chrome.
- **Commit:** `feat: add voice-operated exam workflow`

### Step 4 — Review and answer sheet

- Spoken review of saved answers and unanswered questions.
- Jump to a question by number.
- Two-step confirmation before submission.
- Final answer sheet reflecting corrections.
- **Verify:** the sheet matches corrected answers exactly.
- **Commit:** `feat: add answer review and submission summary`

### Step 5 — Teacher paper import

- Upload and preview for a text-based PDF in one documented layout, e.g. `1. Question text` followed by `A) … B) … C) … D) …`.
- Let the teacher fix parsing errors in the preview before use.
- On failure, show and speak the supported format.
- Sample paper stays the default.
- **Verify:** two valid PDFs and two broken ones.
- **Commit:** `feat: import and preview supported exam PDFs`

### Step 6 — Packaging and final documentation

- Package the Vite build and FastAPI in one image with `Dockerfile` and `docker-compose.yml`.
- Show the active mode on the home screen. Use the same image in both modes, with the optional Groq key injected at runtime.
- Document microphone permissions (requires `localhost` or HTTPS) and first-run model download behavior.
- Demo script and pitch-deck source notes.
- **Verify:** fresh clone → `docker compose up --build` → full demo works without secrets.
- **Commit:** `build: package SwaraScribe with Docker Compose`

## Offline engine decision (after Step 3)

Test Vosk (small English model, ~50 MB, WASM in browser) against Whisper. Recommendation: Vosk. The command vocabulary is tiny, so a constrained grammar gives high accuracy and low latency on weak laptops. Whisper is heavier and slower for short commands.

## Risks

- **A/B/C/D misrecognition** is the main failure mode. Mitigation: confirmation step and constrained vocabulary.
- **Autoplay and mic permission rules.** Mitigation: require one explicit start gesture.
- **Demo-day network.** Mitigation: record the demo on the offline engine if ready, otherwise keep a Chrome fallback recording.

## Acceptance checklist

- [ ] Start the app without API keys.
- [ ] Begin the sample exam and hear questions and choices.
- [ ] Answer by voice and hear the app confirm the selected option.
- [ ] Correct an existing answer by voice.
- [ ] Review saved and unanswered questions by voice.
- [ ] Confirm submission and see the accurate final answer sheet.
- [ ] Complete a clean `docker compose up --build` startup.
- [ ] Publish a public repository and record a demo video under three minutes.

## Workflow

Work in small steps. For each step: implement one deliverable, run its verification, update the README, and commit with the message listed above. Keep the public demo usable with the bundled sample paper even if PDF import or the optional offline speech engine is unavailable.

## Study Library milestone

- Add one original interactive audio book with short story chapters, keyboard and voice navigation, a described figure, and a practice question with a hint per chapter.
- Give bundled PDFs section indexes, label search results as related passages, and preserve reading position when visiting a source.
- Greet the learner before opening the microphone, with a first-interaction retry and a spoken stop command, provide a Stop audio button, and label the bundled practice quizzes accurately.
- Verify the book, PDF round trip, and quiz entry in the browser. Test live recognition and screen readers on learner devices during the accessibility pilot.
- Commit as `feat: add SEEDS-inspired interactive study books`.

## Current milestone sequence

1. **Screen reader coexistence** — SwaraScribe narration, persisted speech rate, live feedback, an optional microphone, and keyboard focus on screen changes. The follow-up removed the output picker. Commit as `feat: add screen reader mode and speech rate control`. Run the production build and test suite, then stop at this milestone.
2. **Voice interaction quality** — push-to-talk, optional earcons, and recognition recovery.
3. **Optional Groq integration** — a FastAPI proxy with Pydantic validation, allowlisted natural-language commands, and a basic voice tutor. Verify the key-free workflow and mocked provider responses before testing with an Groq key. Hosting and library-grounded tutoring are follow-up work. Commit as `feat: add optional Groq voice intent and tutor`.
4. **PDF upload** — structured reading and figure access.
