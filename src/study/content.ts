export interface StudyPage {
  number: number;
  text: string;
}

export interface Passage {
  page: number;
  text: string;
}

export const sampleNotes = [
  {
    title: "Evaporation",
    paragraphs: [
      "Evaporation is the process in which liquid water becomes water vapour at the surface. Water vapour is a gas that mixes with the surrounding air.",
      "Evaporation can happen below the boiling point. A puddle can shrink on a cool day because some liquid water leaves its surface as vapour.",
      "A wet shirt dries in the same way. Water in the fabric evaporates and moves into the air.",
    ],
    explanation: "When a puddle dries, its water is still present. It changes from a visible liquid into water vapour that mixes with the air, even when it is too cool to boil. A wet shirt dries the same way.",
  },
  {
    title: "Condensation",
    paragraphs: [
      "Condensation is the process in which water vapour cools and becomes liquid water. Small droplets can form on a surface when the air next to it cools enough.",
      "When you take a cold glass outside, droplets can form on the outside of the glass. The water comes from vapour in the surrounding air.",
      "Evaporation changes liquid water into a gas. Condensation changes water vapour back into a liquid.",
    ],
    explanation: "Condensation reverses evaporation. Think of a cold glass: water vapour in the nearby air cools and turns into the liquid droplets you can feel on its outside.",
  },
] as const;

const stopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "could", "did", "do", "does", "find", "for", "from", "happen",
  "how", "i", "in", "is", "it", "me", "of", "on", "say", "some", "tell", "that", "the", "their", "there", "these",
  "this", "to", "was", "were", "what", "when", "where", "which", "who", "why", "will", "with", "would", "you",
]);

function terms(text: string): string[] {
  return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 1 && !stopWords.has(word))
    .map((word) => word.length > 4 ? word.replace(/s$/, "") : word))];
}

function sentences(text: string): string[] {
  const normalized = text.trim().replace(/\s+/g, " ");
  return normalized ? normalized.split(/(?<=[.!?])\s+/) : [];
}

export function pageParts(text: string, limit = 540): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences(text)) {
    if (current && current.length + sentence.length + 1 > limit) {
      chunks.push(current);
      current = "";
    }
    if (sentence.length > limit) {
      for (const word of sentence.split(" ")) {
        if (current && current.length + word.length + 1 > limit) {
          chunks.push(current);
          current = "";
        }
        current += current ? ` ${word}` : word;
      }
    } else current += current ? ` ${sentence}` : sentence;
  }
  if (current) chunks.push(current);
  return chunks;
}

export function findPassage(pages: readonly StudyPage[], question: string, currentPage: number): Passage | undefined {
  const query = terms(question);
  if (!query.length) return undefined;

  let best: { passage: Passage; score: number } | undefined;
  for (const page of pages) {
    const lines = sentences(page.text);
    for (const [index, line] of lines.entries()) {
      const words = new Set(terms(line));
      const matched = query.filter((term) => words.has(term)).length;
      if (matched < (query.length === 1 ? 1 : Math.max(2, Math.ceil(query.length / 2)))) continue;
      const score = matched / query.length + (page.number === currentPage ? 0.01 : 0);
      if (!best || score > best.score) {
        const next = lines[index + 1];
        const excerpt = next && line.length + next.length < 440 ? `${line} ${next}` : line;
        best = { passage: { page: page.number, text: pageParts(excerpt)[0] }, score };
      }
    }
  }
  return best?.passage;
}

export function keyPassage(text: string): string {
  const excerpt = sentences(text).slice(0, 2).join(" ");
  return pageParts(excerpt, 360)[0] ?? "";
}
