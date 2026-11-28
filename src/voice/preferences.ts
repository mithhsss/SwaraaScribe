export type OutputMode = "voice" | "reader";

export const speechRates = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export type SpeechRate = typeof speechRates[number];
export interface VoicePreferences {
  mode: OutputMode;
  rate: SpeechRate;
}

const key = "swarascribe.voice.preferences";

export function loadVoicePreferences(storage: Pick<Storage, "getItem">): VoicePreferences | undefined {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "null");
    if (value?.mode !== "voice" && value?.mode !== "reader") return undefined;
    return { mode: value.mode, rate: speechRates.find((rate) => rate === value.rate) ?? 1 };
  } catch {
    return undefined;
  }
}

export function saveVoicePreferences(storage: Pick<Storage, "setItem">, preferences: VoicePreferences): boolean {
  try {
    storage.setItem(key, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}
