export type OptionKey = "A" | "B" | "C" | "D";

export type Command =
  | { kind: "option"; option: OptionKey }
  | { kind: "jump"; question: number }
  | { kind: "repeat" | "next" | "previous" | "review" | "submit" | "yes" | "no" | "change" | "stop" };

const phrases: ReadonlyMap<string, Command["kind"]> = new Map([
  ...["read again", "repeat", "repeat the question", "read the question", "repeat the options"].map((text) => [text, "repeat"] as const),
  ["next", "next"], ["next question", "next"],
  ["previous", "previous"], ["previous question", "previous"],
  ["review", "review"], ["review answers", "review"], ["review my answers", "review"],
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

export function parseCommand(transcript: string): Command | undefined {
  const text = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().replace(/\s+/g, " ");
  const optionMatch = /^(?:(?:select|choose|change to) )?(?:option )?([a-z]+|[1-4])$/.exec(text);
  const option = optionMatch && options.get(optionMatch[1]);
  if (option) return { kind: "option", option };

  const jump = /^(?:(?:go|jump) to |review |change )?question (\d+|[a-z]+)$/.exec(text);
  if (jump) {
    const question = /^\d+$/.test(jump[1]) ? Number(jump[1]) : numbers.indexOf(jump[1]);
    if (Number.isSafeInteger(question) && question > 0) return { kind: "jump", question };
  }

  const kind = phrases.get(text);
  if (kind && kind !== "option" && kind !== "jump") return { kind };
  return undefined;
}
