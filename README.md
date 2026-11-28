# SwaraScribe

SwaraScribe is a voice-operated learning and practice exam prototype for blind and low-vision learners. The learner can study short lessons, follow a path, and take a quiz by voice.

## Requirements

- Node.js 22.18 or newer
- npm

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite in Chrome and wait for **Listening for your command** before speaking.

## Start with voice

On the home screen, activate **Start voice** with Enter or a click and allow microphone access once. SwaraScribe reads the available sections. Say **what can I say** for commands on the current screen, **where am I** for your location, or **go back**, **home**, or **open Listen Later** from anywhere. Press **Escape** to stop playback and voice mode. Keyboard controls work throughout.

## Learning Paths

Open **Learning Paths** and say **start evaporation** to begin or resume the course. It has five episodes, each with a longer recording and two questions.

1. Why a puddle gets smaller
2. Evaporation and boiling
3. What helps clothes dry faster
4. Why evaporating water can cool you
5. Evaporation and condensation together

Say a topic title to open it directly. When the recording ends, SwaraScribe starts the practice questions and explains your answers. Say **next topic** when you are ready. Playback and practice progress are saved in this browser. **Pause**, **rewind ten seconds**, **replay**, and **save for later** work during recordings. Say **open Listen Later** to find a saved topic.

## Quizzes

Open **Quizzes**. SwaraScribe announces today's demo schedule for Science, Maths, and English. Say **attend quiz one**, or **attend Everyday Science Quiz**. Every quiz has five or six questions and is available independently of the learning path.

- Say **option A**, **option B**, **option C**, or **option D**, then **yes** to save and advance.
- Say **review this** to flag the question, **go to question two** to jump, or **review answers** to hear your choices before submitting.
- Say **go back to the home page** or **pause test** to leave. The quiz will resume from the last saved question.
- Say **submit exam**, then **yes** to receive your score. **Review my results** speaks the corrections and reasons within the results section.

## Study PDFs

Open **Study PDFs**. Say **list books** to hear the catalogue, or say **Science**, **Maths**, or **English**. Say **open Water in the Air**, **Everyday Magnets**, **Fractions in Everyday Life**, or **Context Clues** to open a title. The library comes with these PDFs.

Say **read page**, **go to page two**, **explain this**, or **ask a question**. SwaraScribe reads a passage and cites the page when it finds a match. **Where does it say that?** opens the source. The reader uses local text extraction, prepared explanations for *Water in the Air*, and passage matching for the other titles.

## Learn Independently

This section is listed on the home screen and announces that it is coming soon.

## Speech and privacy

SwaraScribe uses the browser's Web Speech API. Speech recognition transcribes English commands, with `en-IN` as the recognition locale. The browser chooses the recognition backend and may send audio to its cloud service. The app needs no API key or separately configured model. Browser speech synthesis reads questions and prompts, preferring an installed local English voice when available. Microphone access requires `localhost` or HTTPS.

## Verify

`npm run build` type-checks and bundles the app. On Node.js 22.18 or newer, run `node --test tests/*.test.mjs`. For a microphone check, start evaporation, finish a recording, and answer both practice questions. Say **go back to the home page**, open a scheduled quiz, and submit it. Then open a library book by title and ask for a page citation.

## Design references

Question flags, direct navigation, an unanswered summary, and saved attempts follow patterns documented in [Moodle Quiz](https://docs.moodle.org/503/en/Using_Quiz). The keyboard controls, focus order, and live status text draw on [W3C accessibility guidance](https://www.w3.org/WAI/fundamentals/accessibility-principles/) and [WCAG guidance for status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages).

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
