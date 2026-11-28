# SwaraScribe

SwaraScribe is a voice-operated practice exam prototype for blind and low-vision learners. The learner listens to questions, answers by voice, corrects responses, reviews the paper, and submits.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite in Chrome. Select **Start exam**, allow microphone access when prompted, and wait for **Listening for your command** before speaking. The bundled sample paper has three questions.

## Take the practice exam

1. SwaraScribe reads the question and choices. Say **read again** to hear them again.
2. Say **option A**, **option B**, **option C**, or **option D**. SwaraScribe reads the choice back. Say **yes** to save and advance, **no** to cancel the pending choice, or say another option.
3. Say **next question**, **previous question**, or **go to question two** to navigate. Returning to an answered question reads the saved answer. Confirm a different choice to replace it.
4. Say **review answers** to hear saved and unanswered questions. Say **submit exam**, then **yes** to submit and open the answer sheet. Say **no** to return to review.

The microphone waits while SwaraScribe reads aloud. **Turn voice off** stops listening. **Read again**, the answer choices, and the navigation controls also work with a keyboard.

## Speech and privacy

SwaraScribe uses the browser's Web Speech API. Speech recognition transcribes English commands, with `en-IN` as the recognition locale. The browser chooses the recognition backend and may send audio to its cloud service. The app needs no API key or separately configured model. Browser speech synthesis reads questions and prompts, preferring an installed local English voice when available. Microphone access requires `localhost` or HTTPS.

## Verify

`npm run build` type-checks and bundles the app. On Node.js 22.18 or newer, run `node --test tests/commands.test.mjs` to check the voice command parser. For a microphone check, try **read again**, select and correct an answer, review, and confirm submission in Chrome on the local URL.

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
