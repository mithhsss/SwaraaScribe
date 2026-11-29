export type LessonTurn = { role: "user" | "assistant"; content: string };

export async function brainConfigured(): Promise<boolean> {
  try {
    const response = await fetch("/api/brain/status", { cache: "no-store", signal: AbortSignal.timeout(1500) });
    return response.ok && (await response.json()).configured === true;
  } catch {
    return false;
  }
}

export async function chooseIntent(transcript: string, candidates: readonly string[], signal: AbortSignal): Promise<number> {
  try {
    const response = await fetch("/api/brain/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript: transcript.slice(0, 500), candidates }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) return 0;
    const { choice } = await response.json();
    return Number.isInteger(choice) && choice >= 1 && choice <= candidates.length ? choice : 0;
  } catch {
    return 0;
  }
}

export async function askTutor(message: string, history: readonly LessonTurn[], signal: AbortSignal): Promise<string> {
  const response = await fetch("/api/brain/lesson", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: message.trim().slice(0, 500), history }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]),
  });
  const data = await response.json();
  if (response.ok && typeof data.reply === "string" && data.reply.trim()) return data.reply.trim();
  const messages: Record<string, string> = {
    key_missing: "Add GROQ_API_KEY to the server’s .env file and restart the server to use Learn Independently.",
    key_rejected: "Groq rejected the API key. Check the server configuration and try again.",
    quota_unavailable: "The Groq API limit or credit balance has been reached. Try again later.",
  };
  throw new Error(messages[data.detail] ?? "The tutor is temporarily unavailable. Try again.");
}
