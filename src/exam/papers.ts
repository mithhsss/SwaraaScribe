import type { OptionKey } from "../voice/commands";

export interface Question {
  id: string;
  prompt: string;
  options: Record<OptionKey, string>;
  answer: OptionKey;
  explanation: string;
}

export interface Paper {
  id: string;
  title: string;
  questions: Question[];
}

type Item = [prompt: string, options: [string, string, string, string], answer: OptionKey, explanation: string];

function makePaper(id: string, title: string, items: Item[]): Paper {
  return {
    id,
    title,
    questions: items.map(([prompt, [A, B, C, D], answer, explanation], index) => ({
      id: `q${index + 1}`, prompt, options: { A, B, C, D }, answer, explanation,
    })),
  };
}

export const papers: readonly Paper[] = [
  makePaper("science-v2", "Everyday Science Quiz", [
    ["Which part of a plant absorbs most of its water?", ["Roots", "Flowers", "Fruit", "Seeds"], "A", "Roots absorb water from the soil."],
    ["What process makes a wet floor dry in the shade?", ["Condensation", "Evaporation", "Freezing", "Melting"], "B", "Water can evaporate from a surface below boiling temperature."],
    ["Which object would be attracted to a magnet?", ["Wooden ruler", "Paper cup", "Iron nail", "Rubber ball"], "C", "Iron is attracted to a magnet."],
    ["Where does the water on the outside of a cold glass come from?", ["The glass itself", "Liquid leaking through the glass", "Ice inside the glass", "Water vapour in the surrounding air"], "D", "Vapour in the surrounding air condenses into liquid droplets near the cold glass."],
    ["Two equally wet towels hang in the same room. Which one usually dries faster?", ["The tightly folded towel", "The towel spread flat", "Both must take exactly the same time", "The towel placed in a closed container"], "B", "A spread towel has more wet surface exposed to air."],
    ["Why can evaporation of sweat help cool your skin?", ["The sweat takes heat from your skin", "The sweat turns into ice", "The moisture blocks sunlight", "The water vapour becomes heavier"], "A", "Changing liquid to vapour takes energy, some of which comes from heat in the skin."],
  ]),
  makePaper("maths-v2", "Everyday Maths Quiz", [
    ["What is fifteen plus seven?", ["Eighteen", "Twenty", "Twenty-two", "Twenty-five"], "C", "Fifteen plus five is twenty, then add the remaining two."],
    ["How many minutes are in half an hour?", ["Fifteen", "Thirty", "Forty-five", "Sixty"], "B", "An hour is sixty minutes, and half of sixty is thirty."],
    ["Four people share twelve mangoes equally. How many does each get?", ["Two", "Four", "Six", "Three"], "D", "Twelve divided by four is three."],
    ["Which number is the largest?", ["Thirty-six", "Sixty-three", "Forty-six", "Fifty-six"], "B", "Sixty-three has the most tens."],
    ["What is one quarter of twenty?", ["Five", "Four", "Ten", "Six"], "A", "One quarter is one of four equal parts. Twenty divided by four is five."],
  ]),
  makePaper("english-v2", "English Vocabulary Quiz", [
    ["Which word means about the same as enormous?", ["Tiny", "Quiet", "Empty", "Huge"], "D", "Both enormous and huge mean very large."],
    ["Which word is the opposite of early?", ["Late", "Soon", "First", "Quick"], "A", "Early and late describe opposite positions relative to the expected time."],
    ["Where can you borrow books?", ["Bakery", "Library", "Station", "Hospital"], "B", "A library lends books."],
    ["In the phrase a chilly morning, what does chilly mean?", ["Rainy", "Silent", "Cold", "Busy"], "C", "Chilly means somewhat cold."],
    ["In Maya set the glass down gently so it would not break, what does gently mean?", ["Loudly", "Carefully", "Suddenly", "Quickly"], "B", "The clue is that Maya wanted to avoid breaking the glass."],
  ]),
];
