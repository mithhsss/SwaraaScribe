# SwaraScribe

SwaraScribe is a voice-operated learning and practice exam prototype for blind and low-vision learners. The learner can study short lessons, follow a path, and take a quiz by voice.

| Area | Current prototype |
| --- | --- |
| Learning Paths | Five recorded evaporation lessons with two practice questions per lesson, saved progress, and Listen Later |
| Quizzes | Separate Science, Maths, and English practice quizzes with answer confirmation, flagged questions, saved attempts, and scored review |
| Study Library | One original interactive audio book and four bundled PDFs, organized by subject |
| Learn Independently | Optional Groq tutor with spoken and typed turns |

## Requirements

- Node.js 22.18 or newer
- npm

## Run locally

With Docker running, use one command from the repository root.

```sh
docker compose up --build
```

Open **http://localhost:8080**. A fresh clone starts in **Default mode** without setup or a key. The home screen shows the active mode. Keyboard navigation, standard voice commands, audio lessons, quizzes, and the Study Library work in either mode. Learn Independently shows setup instructions when the key is missing.

To enable Groq locally, set `GROQ_API_KEY` in your own ignored `.env` and run the same command. Compose passes the key to the server container at runtime. The Docker image and public repository do not contain the key. An optional `SWARASCRIBE_PORT` changes the host port if 8080 is in use.

### Development without Docker

```sh
npm install
npm run dev
```

Open the local URL printed by Vite in Chrome and wait for **Listening for your command** before speaking.

## Start with voice

SwaraScribe uses its own narration. Open **Voice settings** from any screen to set its speech rate from **0.75× to 2×**. The rate is saved in this browser.

The microphone is optional. Keyboard controls, live feedback, and recorded lesson transcripts are available.

SwaraScribe tries to greet you when the page opens and starts listening after the greeting finishes. Say **stop** while it is listening to stop voice and pause any recording. Allow microphone access if prompted. If your browser blocks autoplay, press **Enter** or tap the page to hear the welcome. SwaraScribe focuses **Start voice** for keyboard users. Opening a section leaves your voice setting as chosen. Say **what can I say** for commands on the current screen, **where am I** for your location, or **go back**, **home**, or **open Listen Later** from anywhere. Use **Stop audio** to interrupt playback and return to listening when voice mode is active. Press **Escape** to stop playback and turn off voice mode. Keyboard controls work throughout.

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

With the API configured, open **Learn Independently** and say **I want to learn fractions**, or type a topic and select **Ask tutor**. The tutor asks what you know and teaches through short explanations and check questions. Say **read again** to repeat its latest reply. The conversation stays in memory for the current visit.

Without the optional API, the section shows how to enable it. Learning Paths, Quizzes, and the Study Library run without a key.

## Optional Groq API

1. In the project root, add an Groq API key to `GROQ_API_KEY` in the ignored `.env` file. Optionally set `GROQ_MODEL` for another model that supports structured outputs. The default is `openai/gpt-oss-20b`.
2. With Python 3.12, run `python -m pip install -r server/requirements.txt`, then `python -m uvicorn server.app:app --host 127.0.0.1 --port 8000`. Restart the API after changing `.env`.
3. Run `npm run dev` in another terminal. Vite proxies `/api/brain` to the Python server. Reload the app after a configuration change.
4. Try **Could you take me to the study library?** and **I’d like to choose option B** in a quiz. Existing commands run locally and answer confirmation still applies. If Groq is unavailable, say **study library** or **option B** to use the existing command parser.

The server sends unmatched transcripts and tutor turns to Groq. Requests use structured JSON, and the server validates the response with Pydantic. Model access can incur Groq charges. The production image serves the built frontend and `/api/brain` from the same origin. A container host can supply `GROQ_API_KEY` as a server-side secret and set `PORT`. The static Cloudflare upload serves the key-free app.

## Speech and privacy

SwaraScribe uses the browser's Web Speech API. Speech recognition transcribes English commands, with `en-IN` as the recognition locale. The browser chooses the recognition backend and may send audio to its cloud service. The app needs no API key or separately configured model. Browser speech synthesis reads questions and prompts, preferring an installed local English voice when available. Microphone access requires `localhost` or HTTPS.

## Verify

Run `python -m unittest server.test_app` to verify missing-key behavior, quota fallback, and validation with mocked Groq responses.

Open **Voice settings**, choose **1.5×**, and save. Reload to verify the rate persists. Open a quiz and use **Read again** to hear SwaraScribe narrate at the saved rate.

`npm run build` type-checks and bundles the app. On Node.js 22.18 or newer, run `node --test tests/*.test.mjs`. For a microphone check, start evaporation, finish a recording, and answer both practice questions. Open a practice quiz and submit it. Then open *Where Did the Puddle Go?* by title, jump to a chapter, try a question, and return to the book. Open *Water in the Air*, ask about droplets on a cold glass, visit the source, and return to your previous section.

## Design references

Question flags, direct navigation, an unanswered summary, and saved attempts follow patterns documented in [Moodle Quiz](https://docs.moodle.org/503/en/Using_Quiz). The keyboard controls, focus order, and live status text draw on [W3C accessibility guidance](https://www.w3.org/WAI/fundamentals/accessibility-principles/) and [WCAG guidance for status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages).

The interactive book uses original SwaraScribe content. Its short stories and checks for understanding draw on the [SEEDS field study](https://www.microsoft.com/en-us/research/publication/experiences-from-running-a-voice-based-education-platform-for-children-and-teachers-with-visual-impairments/) and [Vision Empower’s programme](https://visionempowertrust.org/seeds-scalable-educational-experiences-with-digital-scaffolding-summer-camp-2026/). The chapter index and return-to-reading behavior draw on [DAISY accessible publishing guidance](https://kb.daisy.org/publishing/docs/navigating.html). Voice opt-in and playback control address the listening conflicts reported in [a course taught by blind instructors to blind learners](https://pmc.ncbi.nlm.nih.gov/articles/PMC11872190/).

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
