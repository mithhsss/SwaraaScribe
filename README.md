# SwaraScribe

SwaraScribe is a voice-operated learning and practice exam prototype for blind and low-vision learners. The learner can study short lessons, follow a path, and take a quiz by voice.

| Area | Current prototype |
| --- | --- |
| Learning Paths | Five recorded evaporation lessons with two practice questions per lesson, saved progress, and Listen Later |
| Quizzes | Separate Science, Maths, and English practice quizzes with answer confirmation, flagged questions, saved attempts, and scored review |
| Study Library | One original interactive audio book and four bundled PDFs, organized by subject |
| Learn Independently | Coming-soon screen for a future AI tutor |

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

On your first visit, choose **SwaraScribe voice** or **My screen reader** under **Choose how SwaraScribe speaks**, then select **Save voice settings**. Open **Voice settings** from any screen to change your choice or set synthesized speech from **0.75× to 2×**. Both preferences are saved in this browser.

In **My screen reader** mode, the app sends prompts and feedback to polite live announcements and reports errors through alerts. The microphone remains optional. Recorded lessons play when requested and have a transcript. Your screen reader controls its own speaking rate.

Activate **Start voice** with Enter or a click and allow microphone access. Opening a section leaves your voice setting as chosen. Say **what can I say** for commands on the current screen, **where am I** for your location, or **go back**, **home**, or **open Listen Later** from anywhere. Use **Stop audio** to interrupt playback and return to listening when voice mode is active. Press **Escape** to stop playback and turn off voice mode. Keyboard controls work throughout.

## Learning Paths

Open **Learning Paths** and say **start evaporation** to begin or resume the course. It has five episodes, each with a longer recording and two questions.

1. Why a puddle gets smaller
2. Evaporation and boiling
3. What helps clothes dry faster
4. Why evaporating water can cool you
5. Evaporation and condensation together

Say a topic title to open it directly. When the recording ends, SwaraScribe starts the practice questions and explains your answers. Say **next topic** when you are ready. Playback and practice progress are saved in this browser. **Pause**, **rewind ten seconds**, **replay**, and **save for later** work during recordings. Say **open Listen Later** to find a saved topic.

## Quizzes

Open **Quizzes** for the Science, Maths, and English practice set. Say **attend quiz one**, or **attend Everyday Science Quiz**. Every quiz has five or six questions and is available independently of the learning path.

- Say **option A**, **option B**, **option C**, or **option D**, then **yes** to save and advance.
- Say **review this** to flag the question, **go to question two** to jump, or **review answers** to hear your choices before submitting.
- Say **go back to the home page** or **pause test** to leave. The quiz will resume from the last saved question.
- Say **submit exam**, then **yes** to receive your score. **Review my results** speaks the corrections and reasons within the results section.

## Study Library

Open **Study Library**. Say **list books** to hear the catalogue, or say **Science**, **Maths**, or **English**. Open a title by name or choose it with the keyboard.

### Interactive audio book

Say **open Where Did the Puddle Go** to follow Meera as she investigates evaporation and condensation. The book uses browser narration and has a visible transcript in short sections. Say **contents**, **open Two Wet Handkerchiefs**, **next section**, or **read section**. The first chapter includes a diagram with a written and spoken description. Say **try a question** to hear the chapter's practice question, then say an option. A first incorrect attempt gives a hint. The next attempt gives an explanation.

### PDF books

The four bundled PDFs are *Water in the Air*, *Everyday Magnets*, *Fractions in Everyday Life*, and *Context Clues*. Say **contents**, a section title, **go to page two**, or **read section**. **Explain this** uses prepared notes in *Water in the Air* and a key passage in the other titles. **Ask a question** searches for a related passage. The result identifies its source instead of claiming to be a direct answer.

Visiting a search result does not replace your reading position. Say **show source**, then **return to reading** to go back to your original section. Reopening a book resumes at the last saved section in this browser.

## Learn Independently

This section announces that it is coming soon. The current lessons and book practice use authored content, and the library uses keyword search.

## Speech and privacy

SwaraScribe uses the browser's Web Speech API. Speech recognition transcribes English commands, with `en-IN` as the recognition locale. The browser chooses the recognition backend and may send audio to its cloud service. The app needs no API key or separately configured model. Browser speech synthesis reads questions and prompts, preferring an installed local English voice when available. Microphone access requires `localhost` or HTTPS.

## Verify

To check coexistence with the keyboard, choose **My screen reader**, save, and open a quiz. Tab to an answer and select it. Check that the screen reader receives the question and saved-answer feedback. Reload to verify the mode and rate persisted. With the screen reader still selected, activate **Start voice**, then say **quizzes**, **attend quiz one**, **option A**, and **yes**. The app should accept the commands and send confirmations to the live region. Switch to **SwaraScribe voice** at **1.5×** and use **Read again** to check the synthesized output.

`npm run build` type-checks and bundles the app. On Node.js 22.18 or newer, run `node --test tests/*.test.mjs`. For a microphone check, start evaporation, finish a recording, and answer both practice questions. Open a practice quiz and submit it. Then open *Where Did the Puddle Go?* by title, jump to a chapter, try a question, and return to the book. Open *Water in the Air*, ask about droplets on a cold glass, visit the source, and return to your previous section.

## Design references

Question flags, direct navigation, an unanswered summary, and saved attempts follow patterns documented in [Moodle Quiz](https://docs.moodle.org/503/en/Using_Quiz). The keyboard controls, focus order, and live status text draw on [W3C accessibility guidance](https://www.w3.org/WAI/fundamentals/accessibility-principles/) and [WCAG guidance for status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages).

The interactive book uses original SwaraScribe content. Its short stories and checks for understanding draw on the [SEEDS field study](https://www.microsoft.com/en-us/research/publication/experiences-from-running-a-voice-based-education-platform-for-children-and-teachers-with-visual-impairments/) and [Vision Empower’s programme](https://visionempowertrust.org/seeds-scalable-educational-experiences-with-digital-scaffolding-summer-camp-2026/). The chapter index and return-to-reading behavior draw on [DAISY accessible publishing guidance](https://kb.daisy.org/publishing/docs/navigating.html). Voice opt-in and playback control address the listening conflicts reported in [a course taught by blind instructors to blind learners](https://pmc.ncbi.nlm.nih.gov/articles/PMC11872190/).

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
