interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
}

interface RecognitionResult extends Event {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>>;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

type ListenResult =
  | { kind: "heard"; transcript: string; confidence: number }
  | { kind: "silence" | "cancelled" }
  | { kind: "error"; message: string };

const speechWindow = window as SpeechWindow;
const RecognitionConstructor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

export class WebSpeechEngine {
  private cancelListening?: () => void;
  private cancelSpeaking?: () => void;

  get canListen(): boolean {
    return window.isSecureContext && Boolean(RecognitionConstructor);
  }

  stopListening(): void {
    this.cancelListening?.();
  }

  stopSpeaking(): void {
    this.cancelSpeaking?.();
  }

  listen(onStart: () => void): Promise<ListenResult> {
    if (!RecognitionConstructor) return Promise.resolve({ kind: "error", message: "Speech recognition is unavailable." });

    const recognition = new RecognitionConstructor();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    return new Promise((resolve) => {
      let result: ListenResult = { kind: "silence" };
      let timer: number;
      let endingTimer: number;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        window.clearTimeout(endingTimer);
        if (this.cancelListening === cancel) this.cancelListening = undefined;
        resolve(result);
      };
      const abort = () => {
        window.clearTimeout(timer);
        window.clearTimeout(endingTimer);
        endingTimer = window.setTimeout(finish, 600);
        try {
          recognition.abort();
        } catch {
          finish();
        }
      };
      const cancel = () => {
        result = { kind: "cancelled" };
        abort();
      };
      this.cancelListening = cancel;

      recognition.addEventListener("start", () => {
        if (result.kind === "cancelled") return;
        window.clearTimeout(timer);
        timer = window.setTimeout(abort, 12_000);
        onStart();
      });
      recognition.addEventListener("result", (event) => {
        if (result.kind === "cancelled") return;
        const { results, resultIndex } = event as RecognitionResult;
        const match = results[resultIndex]?.[0];
        if (match) result = { kind: "heard", transcript: match.transcript, confidence: match.confidence };
      });
      recognition.addEventListener("error", (event) => {
        if (result.kind === "cancelled") return;
        const { error } = event as Event & { error: string };
        if (error === "no-speech" || error === "aborted") return;
        const messages: Record<string, string> = {
          "not-allowed": "Microphone access was blocked. Allow it in your browser and turn voice on again.",
          "service-not-allowed": "The browser blocked its speech service. Try opening the exam in Chrome.",
          "audio-capture": "The microphone is unavailable. Connect a microphone and turn voice on again.",
          network: "The speech service could not connect. Check your internet connection and turn voice on again.",
        };
        result = { kind: "error", message: messages[error] ?? "Speech recognition stopped. Turn voice on to try again." };
      });
      recognition.addEventListener("end", finish, { once: true });

      timer = window.setTimeout(() => {
        result = { kind: "error", message: "The microphone did not start. Check permission and turn voice on again." };
        abort();
      }, 45_000);

      try {
        recognition.start();
      } catch {
        result = { kind: "error", message: "The microphone did not start. Turn voice on to try again." };
        finish();
      }
    });
  }

  speak(message: string, rate: number): Promise<boolean> {
    if (!("speechSynthesis" in window)) return Promise.resolve(false);
    const synthesis = window.speechSynthesis;
    const sentences = message.match(/[^.!?]+[.!?]*/g) ?? [message];
    const chunks: string[] = [];
    for (const sentence of sentences) {
      const previous = chunks.at(-1);
      if (previous && previous.length + sentence.length <= 160) {
        chunks[chunks.length - 1] = previous + sentence;
      } else {
        chunks.push(sentence.trimStart());
      }
    }

    return new Promise((resolve) => {
      const voices = synthesis.getVoices();
      const preferredVoice = voices.find((voice) => voice.lang === "en-IN" && voice.localService)
        ?? voices.find((voice) => voice.lang.startsWith("en") && voice.localService) ?? null;
      let timer: number;
      const finish = (spoken: boolean) => {
        if (this.cancelSpeaking !== cancel) return;
        window.clearTimeout(timer);
        this.cancelSpeaking = undefined;
        resolve(spoken);
      };
      const cancel = () => {
        finish(false);
        synthesis.cancel();
      };
      this.cancelSpeaking = cancel;
      const speakChunk = (index: number) => {
        if (this.cancelSpeaking !== cancel) return;
        window.clearTimeout(timer);
        if (index === chunks.length) {
          finish(true);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.voice = preferredVoice;
        utterance.lang = utterance.voice?.lang ?? "en-IN";
        utterance.rate = rate;
        timer = window.setTimeout(cancel, Math.max(15_000, chunks[index].length * 180));
        utterance.onend = () => speakChunk(index + 1);
        utterance.onerror = () => finish(false);
        synthesis.speak(utterance);
      };
      speakChunk(0);
    });
  }
}
