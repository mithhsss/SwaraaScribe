export interface NoteProgress {
  saved: boolean;
  completed: boolean;
  second: number;
  practised?: number;
}

const key = "swarascribe.voice-notes.v1";
export const initialNoteProgress: Readonly<NoteProgress> = { saved: false, completed: false, second: 0 };

export function loadAudioProgress(ids: readonly string[]): Map<string, NoteProgress> {
  const notes = new Map<string, NoteProgress>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (!saved || typeof saved !== "object") return notes;
    for (const id of ids) {
      if (!Object.hasOwn(saved, id)) continue;
      const value: unknown = (saved as Record<string, unknown>)[id];
      if (!value || typeof value !== "object") continue;
      const note = value as Partial<NoteProgress>;
      notes.set(id, {
        saved: note.saved === true,
        completed: note.completed === true,
        second: typeof note.second === "number" && Number.isFinite(note.second) ? Math.max(0, note.second) : 0,
        ...(typeof note.practised === "number" && Number.isInteger(note.practised) && note.practised > 0 ? { practised: note.practised } : {}),
      });
    }
  } catch {
    // The learner can still use the current session without storage.
  }
  return notes;
}

export function saveAudioProgress(notes: ReadonlyMap<string, NoteProgress>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(notes)));
  } catch {
    // Keep in-memory progress if storage is unavailable.
  }
}
