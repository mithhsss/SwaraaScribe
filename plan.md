# SwaraScribe Implementation Plan

## Product goal

SwaraScribe is a voice-operated practice examination prototype for blind and low-vision learners. A learner starts an exam, listens to questions and choices, answers by voice, corrects answers, reviews the paper, and submits it. The first version is a local English multiple-choice demo with a bundled sample paper.

## Scope and constraints

- A judge must be able to start the main demo without API keys.
- The core learner flow must be usable with speech after initial microphone permission.
- Keep a visible interface for setup, status, and review, with keyboard access as a fallback.
- Use local speech recognition where practical. Start with browser speech recognition for the first working slice, then evaluate a bundled local Whisper or Vosk service against the target laptop before choosing the packaged engine.
- Spoken feedback uses browser text-to-speech.
- The first paper is a three-question sample. PDF upload is a later step and will support a documented, constrained format.
- This is a practice prototype, not an approved high-stakes examination system.

## Delivery steps

### Step 1 — Project foundation and workflow

Create this plan, a README with setup and demo instructions, and a small runnable application skeleton. Confirm the GitHub remote and commit the project foundation.

**Commit:** `docs: define SwaraScribe build plan and workflow`

### Step 2 — Accessible exam interface

Build the start screen and exam screen with large readable controls, clear listening/speaking status, sample questions, and keyboard navigation. Keep all exam state in the app.

**Commit:** `feat: add accessible practice exam interface`

### Step 3 — Voice interaction

Add start/stop voice mode, speech recognition, spoken question and choices, answer confirmation, repeat, next, previous, review, correction, and submit commands. Pause recognition while text-to-speech is speaking. Handle unsupported microphone/recognition states with clear guidance.

**Commit:** `feat: add voice-operated exam workflow`

### Step 4 — Review and answer sheet

Add a spoken review of saved answers and unanswered questions, a confirmation before submission, and a final answer sheet that reflects corrections.

**Commit:** `feat: add answer review and submission summary`

### Step 5 — Teacher paper import

Add upload and preview for a text-based PDF using one documented multiple-choice layout. Keep the sample paper available. If extraction fails, explain the supported format.

**Commit:** `feat: import and preview supported exam PDFs`

### Step 6 — Packaging and final documentation

Add Dockerfile and docker-compose.yml, document microphone permissions and first-run model/download behavior, and verify a fresh checkout can start without secrets. Add demo script and pitch-deck source notes.

**Commit:** `build: package SwaraScribe with Docker Compose`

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

Work in small steps. At each step, implement one deliverable, run the relevant local verification, update README documentation, and create a commit with the message listed above. Keep the public demo usable with the bundled sample paper even if PDF import or an optional speech engine is unavailable.
