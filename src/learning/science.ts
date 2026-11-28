import type { OptionKey } from "../voice/commands";

interface Lesson {
  id: string;
  title: string;
  explanation: string;
  example: string;
  practice: {
    question: string;
    options: Record<OptionKey, string>;
    answer: OptionKey;
    feedback: string;
  };
  quizQuestionId: string;
  quizAnswer: OptionKey;
}

export const scienceLessons: readonly Lesson[] = [
  {
    id: "roots",
    title: "How roots absorb water",
    explanation: "Roots take up most of a plant’s water from the soil. Tiny root hairs increase the area touching the soil. The water then travels through the stem to the leaves.",
    example: "When you water a pot at the soil, the roots take up water even though the leaves stay dry.",
    practice: {
      question: "What helps a root touch more of the soil?",
      options: { A: "Flower petals", B: "Root hairs", C: "Seeds", D: "Fruit skin" },
      answer: "B",
      feedback: "Root hairs increase the area where roots touch the soil, helping the plant absorb water.",
    },
    quizQuestionId: "q1",
    quizAnswer: "A",
  },
  {
    id: "evaporation",
    title: "Evaporation",
    explanation: "Evaporation is the change from liquid to gas at the surface of a liquid. Water evaporates even when it is below its boiling point.",
    example: "A wet shirt dries on a clothesline because liquid water in the fabric becomes water vapour and mixes with the air.",
    practice: {
      question: "Which is an example of evaporation?",
      options: { A: "A puddle drying", B: "Water turning into ice", C: "Ice melting", D: "Dew forming on leaves" },
      answer: "A",
      feedback: "A puddle dries as its liquid water becomes water vapour. Dew forming is condensation.",
    },
    quizQuestionId: "q2",
    quizAnswer: "B",
  },
  {
    id: "magnets",
    title: "Magnets and materials",
    explanation: "Magnets attract some materials, including iron and many kinds of steel. Being made of metal alone does not make something strongly attracted to a magnet.",
    example: "A fridge magnet can stick to a steel door. It won’t stick to a wooden cupboard door.",
    practice: {
      question: "Which object is most likely to stick to a fridge magnet?",
      options: { A: "A paper ticket", B: "A plastic cap", C: "A steel paper clip", D: "A wooden spoon" },
      answer: "C",
      feedback: "A steel paper clip usually contains iron and is attracted to the magnet.",
    },
    quizQuestionId: "q3",
    quizAnswer: "C",
  },
];

const progressKey = "swarascribe.science-lessons.v1";

export function loadLessonProgress(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(progressKey) ?? "[]");
    return new Set(scienceLessons.filter((lesson) => Array.isArray(saved) && saved.includes(lesson.id)).map((lesson) => lesson.id));
  } catch {
    return new Set();
  }
}

export function saveLessonProgress(completed: ReadonlySet<string>): void {
  try {
    localStorage.setItem(progressKey, JSON.stringify([...completed]));
  } catch {
    // The current session can still use its in-memory progress.
  }
}

export function missedLessons(answers: Readonly<Record<string, OptionKey>>): number[] {
  return scienceLessons.flatMap((lesson, index) => answers[lesson.quizQuestionId] === lesson.quizAnswer ? [] : [index]);
}
