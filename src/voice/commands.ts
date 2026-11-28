export type OptionKey = "A" | "B" | "C" | "D";

export type Command =
  | { kind: "option"; option: OptionKey }
  | { kind: "jump"; question: number }
  | { kind: "test"; test: number }
  | { kind: "repeat" | "next" | "previous" | "review" | "submit" | "yes" | "no" | "change" | "stop"
      | "flag" | "unflag" | "flagged" | "nextFlagged" | "progress" | "tests" | "help" | "pause" };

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
  ["back to tests", "tests"], ["list tests", "tests"], ["help", "help"],
  ["pause test", "pause"], ["save and exit", "pause"],
  ["submit", "submit"], ["submit exam", "submit"], ["submit the exam", "submit"],
  ["yes", "yes"], ["yes please", "yes"], ["confirm", "yes"],
  ["no", "no"], ["no thanks", "no"], ["cancel", "no"],
  ["change answer", "change"], ["change my answer", "change"], ["stop voice", "stop"],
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
  if (kind && kind !== "option" && kind !== "jump" && kind !== "test") return { kind };
  return undefined;
}
