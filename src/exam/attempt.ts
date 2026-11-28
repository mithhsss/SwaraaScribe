import type { Paper } from "./papers";
import type { OptionKey } from "../voice/commands";

export interface Attempt {
  index: number;
  answers: Record<string, OptionKey>;
  flagged: string[];
  submittedAt?: string;
}

const storagePrefix = "swarascribe.attempt.v1.";

export function newAttempt(): Attempt {
  return { index: 0, answers: {}, flagged: [] };
}

export function loadAttempt(paper: Paper): Attempt | undefined {
  try {
    const raw = localStorage.getItem(storagePrefix + paper.id);
    const saved: Partial<Attempt> | null = raw ? JSON.parse(raw) : null;
    if (!saved) return undefined;

    const attempt = newAttempt();
    if (typeof saved.index === "number" && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < paper.questions.length) {
      attempt.index = saved.index;
    }
    for (const question of paper.questions) {
      const option = saved.answers?.[question.id];
      if (option && Object.hasOwn(question.options, option)) attempt.answers[question.id] = option;
      if (Array.isArray(saved.flagged) && saved.flagged.includes(question.id)) attempt.flagged.push(question.id);
    }
    if (typeof saved.submittedAt === "string" && Number.isFinite(Date.parse(saved.submittedAt))) {
      attempt.submittedAt = saved.submittedAt;
    }
    return attempt;
  } catch {
    return undefined;
  }
}

export function saveAttempt(paper: Paper, attempt: Attempt): boolean {
  try {
    localStorage.setItem(storagePrefix + paper.id, JSON.stringify(attempt));
    return true;
  } catch {
    return false;
  }
}
