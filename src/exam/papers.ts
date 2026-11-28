import science from "../../data/sample-paper.json";
import type { OptionKey } from "../voice/commands";

export interface Paper {
  id: string;
  title: string;
  questions: { id: string; prompt: string; options: Record<OptionKey, string> }[];
}

export const sciencePaper: Paper = { id: "science", ...science };
export const sciencePathQuiz: Paper = { ...sciencePaper, id: "science-path", title: "Everyday Science Path Quiz" };

export const papers: readonly Paper[] = [
  sciencePaper,
  {
    id: "maths",
    title: "Everyday Maths",
    questions: [
      { id: "q1", prompt: "What is fifteen plus seven?", options: { A: "Eighteen", B: "Twenty", C: "Twenty-two", D: "Twenty-five" } },
      { id: "q2", prompt: "How many minutes are in half an hour?", options: { A: "Fifteen", B: "Thirty", C: "Forty-five", D: "Sixty" } },
      { id: "q3", prompt: "If four people share twelve mangoes equally, how many does each person get?", options: { A: "Two", B: "Four", C: "Six", D: "Three" } },
      { id: "q4", prompt: "Which number is the largest?", options: { A: "Thirty-six", B: "Sixty-three", C: "Forty-six", D: "Fifty-six" } },
    ],
  },
  {
    id: "english",
    title: "English Vocabulary",
    questions: [
      { id: "q1", prompt: "Which word means about the same as enormous?", options: { A: "Tiny", B: "Quiet", C: "Empty", D: "Huge" } },
      { id: "q2", prompt: "Which word is the opposite of early?", options: { A: "Late", B: "Soon", C: "First", D: "Quick" } },
      { id: "q3", prompt: "Which word names a place where you can borrow books?", options: { A: "Bakery", B: "Library", C: "Station", D: "Hospital" } },
    ],
  },
];
