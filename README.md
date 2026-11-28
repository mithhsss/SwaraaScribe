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

Open the local URL printed by Vite. The current milestone is the project foundation. The next milestone adds the accessible learner interface and keyboard flow. The demo will use a bundled three-question sample paper and will not require API keys.

Microphone access for the later voice workflow requires `localhost` or HTTPS and the learner must grant permission. The current browser speech-recognition option may send audio to a browser-provided cloud service. See the privacy note and offline-engine evaluation in [plan.md](plan.md).

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
