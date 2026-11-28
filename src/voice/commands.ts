export type OptionKey = "A" | "B" | "C" | "D";

export type Command =
  | { kind: "option"; option: OptionKey }
  | { kind: "jump"; question: number }
  | { kind: "test"; test: number }
  | { kind: "lesson"; lesson: number }
  | { kind: "studyPage"; page: number }
  | { kind: "voiceNote"; note: number; play: boolean }
  | { kind: "repeat" | "next" | "previous" | "review" | "submit" | "yes" | "no" | "change" | "stop"
      | "flag" | "unflag" | "flagged" | "nextFlagged" | "progress" | "tests" | "help" | "pause"
      | "home" | "back" | "learn" | "paths" | "continuePath" | "explain" | "example" | "practice" | "pathQuiz" | "missed" | "results"
      | "audioPlan" | "listenLater" | "audioPlay" | "audioPause" | "audioRewind" | "audioReplay" | "audioTranscript"
      | "audioSave" | "audioUnsave" | "audioNext" | "audioPrevious" | "backToLesson" | "orientation"
      | "study" | "studySample" | "studyRead" | "studyExplain" | "studyAsk" | "studySource" | "studyNextPage" | "studyPreviousPage" };

const phrases: ReadonlyMap<string, Command["kind"]> = new Map([
  ...["read again", "repeat", "repeat the question", "read the question", "repeat the options"].map((text) => [text, "repeat"] as const),
  ["next", "next"], ["next question", "next"],
  ["previous", "previous"], ["previous question", "previous"],
  ["review", "review"], ["review answers", "review"], ["review my answers", "review"],
  ["review this", "flag"], ["review this question", "flag"], ["flag this", "flag"],
  ["mark for review", "flag"], ["unflag this", "unflag"], ["remove flag", "unflag"],
  ["review flagged", "flagged"], ["review flagged questions", "flagged"], ["next flagged", "nextFlagged"],
  ["next flagged question", "nextFlagged"],
  ["how many questions are remaining", "progress"], ["how many questions are left", "progress"],
  ["how many questions remain", "progress"], ["how many questions remaining", "progress"],
  ["how many questions are unanswered", "progress"], ["how many questions", "progress"], ["progress", "progress"],
  ["how many notes are remaining", "progress"], ["how many voice notes are left", "progress"], ["how much is left", "progress"],
  ["back to tests", "tests"], ["list tests", "tests"], ["help", "help"],
  ["pause test", "pause"], ["save and exit", "pause"],
  ["submit", "submit"], ["submit exam", "submit"], ["submit the exam", "submit"],
  ["yes", "yes"], ["yes please", "yes"], ["confirm", "yes"],
  ["no", "no"], ["no thanks", "no"], ["cancel", "no"],
  ["change answer", "change"], ["change my answer", "change"], ["stop voice", "stop"],
  ["home", "home"], ["go home", "home"], ["go back", "back"],
  ["learn", "learn"], ["open learn", "learn"], ["browse lessons", "learn"],
  ["learning path", "paths"], ["learning paths", "paths"], ["open learning paths", "paths"],
  ["continue my path", "continuePath"], ["continue path", "continuePath"], ["learn this path", "continuePath"],
  ["example", "example"], ["give me an example", "example"], ["show an example", "example"],
  ["try a question", "practice"], ["practice", "practice"], ["try again", "practice"],
  ["explain again", "explain"], ["next lesson", "next"], ["previous lesson", "previous"],
  ["start path quiz", "pathQuiz"], ["take path quiz", "pathQuiz"], ["start the path quiz", "pathQuiz"],
  ["review what i missed", "missed"], ["review missed topics", "missed"], ["back to results", "results"],
  ["open quiz", "tests"], ["quiz", "tests"],
  ["lecture plan", "audioPlan"], ["open lecture plan", "audioPlan"], ["today s lecture plan", "audioPlan"],
  ["voice notes", "audioPlan"], ["back to notes", "audioPlan"],
  ["listen later", "listenLater"], ["open listen later", "listenLater"], ["saved notes", "listenLater"],
  ["play", "audioPlay"], ["resume", "audioPlay"], ["play note", "audioPlay"], ["resume note", "audioPlay"],
  ["pause", "audioPause"], ["pause note", "audioPause"], ["pause audio", "audioPause"],
  ["rewind", "audioRewind"], ["rewind ten seconds", "audioRewind"], ["rewind 10 seconds", "audioRewind"],
  ["replay", "audioReplay"], ["play it again", "audioReplay"], ["play it once again", "audioReplay"], ["start over", "audioReplay"],
  ["save for later", "audioSave"], ["save it for later", "audioSave"], ["save it to listen to later", "audioSave"],
  ["save to listen later", "audioSave"], ["remove from listen later", "audioUnsave"], ["unsave note", "audioUnsave"],
  ["next note", "audioNext"], ["next voice note", "audioNext"],
  ["previous note", "audioPrevious"], ["previous voice note", "audioPrevious"],
  ["read transcript", "audioTranscript"], ["read the transcript", "audioTranscript"],
  ["where am i", "orientation"], ["where am i now", "orientation"], ["what can i say", "help"],
  ["back to lesson", "backToLesson"], ["return to lesson", "backToLesson"],
  ["study a pdf", "study"], ["study pdf", "study"], ["open pdf study", "study"],
  ["open sample pdf", "studySample"], ["open sample", "studySample"], ["sample pdf", "studySample"],
  ["read page", "studyRead"], ["read this page", "studyRead"], ["read section", "studyRead"],
  ["explain this", "studyExplain"], ["explain this page", "studyExplain"],
  ["ask a question", "studyAsk"], ["where does it say that", "studySource"], ["show source", "studySource"],
  ["next page", "studyNextPage"], ["previous page", "studyPreviousPage"],
]);

const options: ReadonlyMap<string, OptionKey> = new Map([
  ["a", "A"], ["ay", "A"], ["one", "A"], ["1", "A"],
  ["b", "B"], ["bee", "B"], ["be", "B"], ["two", "B"], ["2", "B"],
  ["c", "C"], ["see", "C"], ["sea", "C"], ["three", "C"], ["3", "C"],
  ["d", "D"], ["dee", "D"], ["four", "D"], ["4", "D"],
]);

const numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

export function parseCommand(transcript: string, choosingTest = false): Command | undefined {
  const text = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().replace(/\s+/g, " ");
  const voiceNote = /^(?:(play|open|listen to) )?(?:voice )?note (\d+|[a-z]+)$/.exec(text);
  if (voiceNote) {
    const number = /^\d+$/.test(voiceNote[2]) ? Number(voiceNote[2]) : numbers.indexOf(voiceNote[2]);
    if (Number.isSafeInteger(number) && number > 0) {
      return { kind: "voiceNote", note: number, play: voiceNote[1] === "play" || voiceNote[1] === "listen to" };
    }
  }
  const page = /^(?:(?:go|jump) to |open )?page (\d+|[a-z]+)$/.exec(text);
  if (page) {
    const number = /^\d+$/.test(page[1]) ? Number(page[1]) : numbers.indexOf(page[1]);
    if (Number.isSafeInteger(number) && number > 0) return { kind: "studyPage", page: number };
  }
  const lesson = /^(?:(?:open|start|choose) )?(?:lesson|topic) (\d+|[a-z]+)$/.exec(text);
  if (lesson) {
    const number = /^\d+$/.test(lesson[1]) ? Number(lesson[1]) : numbers.indexOf(lesson[1]);
    if (Number.isSafeInteger(number) && number > 0) return { kind: "lesson", lesson: number };
  }
  const test = /^(?:(?:start|choose|select) )?test (\d+|[a-z]+)$/.exec(text);
  const testNumber = test?.[1] ?? (choosingTest ? text : "");
  const selection = /^\d+$/.test(testNumber) ? Number(testNumber) : numbers.indexOf(testNumber);
  if (Number.isSafeInteger(selection) && selection > 0) return { kind: "test", test: selection };

  const optionMatch = /^(?:(?:select|choose|change to) )?(?:option )?([a-z]+|[1-4])$/.exec(text);
  const option = optionMatch && options.get(optionMatch[1]);
  if (option) return { kind: "option", option };

  const jump = /^(?:(?:go|jump) to |review |change )?question (\d+|[a-z]+)$/.exec(text);
  if (jump) {
    const question = /^\d+$/.test(jump[1]) ? Number(jump[1]) : numbers.indexOf(jump[1]);
    if (Number.isSafeInteger(question) && question > 0) return { kind: "jump", question };
  }

  const kind = phrases.get(text);
  if (kind && kind !== "option" && kind !== "jump" && kind !== "test" && kind !== "lesson" && kind !== "studyPage" && kind !== "voiceNote") return { kind };
  return undefined;
}
