import type { OptionKey } from "../voice/commands";

export const storyBook = {
  id: "puddle-story",
  title: "Where Did the Puddle Go?",
  subject: "Science",
} as const;

interface StoryChapter {
  title: string;
  text: readonly string[];
  figure?: string;
  question: string;
  options: readonly [string, string, string];
  correct: OptionKey;
  hint: string;
  explanation: string;
}

export const storyChapters: readonly StoryChapter[] = [
  {
    title: "The shrinking puddle",
    text: [
      "After the rain, Meera notices a puddle beside the school gate. At lunch the puddle is smaller. By the time she goes home, there is only a damp patch.",
      "Some of the water may have soaked into the ground. Some also escaped from the surface as water vapour, a gas that mixes with the air. The change from liquid water to water vapour at the surface is called evaporation.",
      "Meera puts a few drops of water on a flat steel plate to check. The plate cannot soak up the water. An hour later there is less water on it. She has seen evaporation without needing a puddle or direct sunlight.",
    ],
    figure: "A shallow plate holds a layer of liquid water. Arrows rise from the exposed surface into the air. The arrows represent water leaving the liquid as vapour. They begin at the surface, where the water touches the air.",
    question: "A few drops disappear from a dry steel plate. What happened to the water that evaporated?",
    options: ["It became a gas in the air.", "It soaked into the steel.", "It stopped existing."],
    correct: "A",
    hint: "Think about what happens at the boundary between water and air.",
    explanation: "The liquid changed into water vapour and mixed with the air.",
  },
  {
    title: "Two wet handkerchiefs",
    text: [
      "At home, Meera hangs two equally wet handkerchiefs side by side in the shade. She spreads one out and leaves the other folded. The spread-out cloth usually dries faster under the same conditions.",
      "Water can escape from either cloth without boiling. The spread-out cloth exposes more wet surface to the air. Air can also move around it more easily, carrying water vapour away.",
      "Try applying the same idea to food on a plate. If two equal amounts of water sit in the same room, the water spread across a wide plate has a larger exposed surface than water in a narrow cup.",
    ],
    question: "Which usually loses water faster in the same room, assuming both start with the same amount of water?",
    options: ["The narrow cup, because it is taller.", "The wide plate, because more water is exposed to air.", "Both must dry at the same speed."],
    correct: "B",
    hint: "Compare how much of the water touches the air in each container.",
    explanation: "The wide plate exposes a larger water surface, giving evaporation more room to happen.",
  },
  {
    title: "Drops on a cold glass",
    text: [
      "Meera sets a glass of cold water on the table. A few minutes later, there are droplets on the outside. She wipes the outside dry and, after a while, droplets form again.",
      "Water vapour in the surrounding air cools next to the glass. Some changes from a gas into liquid drops. This change is called condensation. The water on the outside comes from the air around the glass.",
      "Evaporation and condensation are changes in opposite directions. Evaporation takes liquid water into the air as vapour. Condensation turns water vapour back into liquid.",
    ],
    question: "Where did the new droplets on the outside of the cold glass come from?",
    options: ["The glass made new water.", "The glass pulled liquid straight through its wall.", "Water vapour in the surrounding air."],
    correct: "C",
    hint: "Think about what happens when the air next to the glass cools.",
    explanation: "Some of the water vapour next to the cold glass condensed into liquid droplets.",
  },
] as const;
