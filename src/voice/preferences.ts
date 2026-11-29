export const speechRates = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export type SpeechRate = typeof speechRates[number];

const key = "swarascribe.voice.preferences";

export function loadSpeechRate(storage: Pick<Storage, "getItem">): SpeechRate {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "null");
    return speechRates.find((rate) => rate === value?.rate) ?? 1;
  } catch {
    return 1;
  }
}

export function saveSpeechRate(storage: Pick<Storage, "setItem">, rate: SpeechRate): boolean {
  try {
    storage.setItem(key, JSON.stringify({ rate }));
    return true;
  } catch {
    return false;
  }
}
