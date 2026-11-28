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

## Learn and follow a path

- Open **Learn** to browse the three science lessons. Say **lesson two** for evaporation, **give me an example** to hear it applied, and **try a question** to practise. Say an option to receive immediate feedback.
- Open **Learning Paths** and say **continue my path** to pick up the first unfinished lesson. Answer each lesson's practice question correctly to complete it. Progress is saved in this browser.
- After practising all three lessons, say **continue my path** or **start path quiz** from the path screen. The path quiz has its own attempt and uses the existing voice exam controls.
- Submit either science quiz and say **review what I missed** to open lessons for incorrect or unanswered questions. Say **back to results** to return to the answer sheet.

The lessons and feedback are bundled content. They use the same speech recognition and read-aloud controls as the quiz.

### Listen to today’s lecture plan

Open **Learning Paths → Today’s lecture plan**, or say **lecture plan**. SwaraScribe announces the five voice notes and how many are completed or pending. Say **play voice note two**, **pause**, **rewind ten seconds**, **replay**, or **next note**. Each recording also has a transcript.

Say **save for later** to bookmark the current note, then **open Listen Later** from any screen to find it. Bookmarks, completion, and unfinished playback positions stay in this browser. Listening to all five notes unlocks the same path quiz as finishing the three lesson practices.

The microphone stays active during a recording so you can pause it by voice. Headphones help the microphone hear you over the narration. App prompts pause the recording and microphone. Say **play** after the prompt to resume. If Chrome blocks voice-initiated playback, activate the **Play** button.

## Study a PDF

- Open **Study a PDF**. Say **open sample PDF** to try *Water in the Air*, or use **Choose PDF** to open your own notes. Use a text-based PDF up to 10 MB and 30 pages. Scans need OCR first, and complex layouts may extract out of order.
- Say **read page**, **next** for the next short section, or **go to page two** for a particular page. Each section is read with its page number.
- Say **explain this** for a prepared explanation in the sample or a short key passage from an uploaded page.
- Say **ask a question**, then ask about the document, or use the text box. The reader finds a matching passage and reads its page number. Say **where does it say that** to open the evidence. When it cannot find a match, it tells you.

PDF.js runs in the browser and opens files locally. The PDF tutor uses prepared sample explanations and passage matching, with no model downloads or API keys. The document itself stays on the device, while spoken questions use the browser speech service described below.

## Take the practice exam

1. SwaraScribe announces the schedule. Say **test one**, **test two**, or **test three** to open a paper.
2. Listen to the question and choices. Say **read again** to repeat them. Say **option A**, **option B**, **option C**, or **option D**, then **yes** to save and advance, **no** to cancel, or another option.
3. Say **review this** to flag the question, or **unflag this** to clear the flag. Say **how many questions are remaining** for the total, unanswered count, and flagged count. The question screen shows progress inline. Open **Review answers** to jump to a specific question with the keyboard.
4. Say **review answers** to hear the whole paper summary, **review flagged** to open the first flagged question, or **next flagged** to cycle through them. **Go to question two** jumps directly to a question.
5. Say **pause test** to return to the schedule. Confirmed answers, flags, and question position are saved in this browser. Choose the same test to resume.
6. Say **submit exam**, then **yes** to submit. You can reopen submitted sheets from the schedule and download them as text. Say **back to tests** to return to the schedule.

The microphone waits while SwaraScribe reads aloud and quietly reopens when a listening window ends without speech. **Turn voice off** stops listening. All exam actions have keyboard controls. Progress is stored per paper in this browser. The bundled schedule is for demonstration, and clearing site data clears its local attempts.

## Speech and privacy

SwaraScribe uses the browser's Web Speech API. Speech recognition transcribes English commands, with `en-IN` as the recognition locale. The browser chooses the recognition backend and may send audio to its cloud service. The app needs no API key or separately configured model. Browser speech synthesis reads questions and prompts, preferring an installed local English voice when available. Microphone access requires `localhost` or HTTPS.

## Verify

`npm run build` type-checks and bundles the app. On Node.js 22.18 or newer, run `node --test tests/*.test.mjs`. For a microphone check, open **Learning Paths**, continue the path, practise each lesson, and take the path quiz. Submit it with at least one incorrect or unanswered question and say **review what I missed** to check the return to a relevant lesson.

## Design references

Question flags, direct navigation, an unanswered summary, and saved attempts follow patterns documented in [Moodle Quiz](https://docs.moodle.org/503/en/Using_Quiz). The keyboard controls, focus order, and live status text draw on [W3C accessibility guidance](https://www.w3.org/WAI/fundamentals/accessibility-principles/) and [WCAG guidance for status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages).

## Project workflow

1. Install dependencies and run the Vite development server.
2. Implement and verify each milestone in [plan.md](plan.md).
3. Update this README as setup and features change.
4. Commit each completed milestone with the message listed in the plan.
