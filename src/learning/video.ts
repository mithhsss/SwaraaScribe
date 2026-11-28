import evaporation from "./evaporation-video.json";

const videoUrl = new URL("../assets/evaporation.mp4", import.meta.url).href;
const captionsUrl = new URL("../assets/evaporation.vtt", import.meta.url).href;
const posterUrl = new URL("../assets/evaporation.jpg", import.meta.url).href;

export const videoTitle = evaporation.title;
export const videoTranscript = evaporation.scenes.map(({ narration }) => narration).join(" ");
export const videoHelp = "Say play, pause, rewind ten seconds, read transcript, or back to lesson.";

export function videoMarkup(): string {
  return `<div class="lesson-media">
    <video id="lesson-video" controls playsinline preload="metadata" poster="${posterUrl}" aria-label="${videoTitle}">
      <source src="${videoUrl}" type="video/mp4">
      <track src="${captionsUrl}" kind="captions" srclang="en" label="English" default>
      <a href="${videoUrl}">Open the evaporation video</a>
    </video>
    <p class="hint">${videoHelp} Headphones help the microphone hear you over the narration.</p>
    <div class="voice-actions learning-next">
      <button type="button" id="video-play" class="primary-button">Play</button>
      <button type="button" id="video-rewind" class="secondary-button">Rewind 10 seconds</button>
      <button type="button" id="video-transcript" class="secondary-button" aria-controls="lesson-transcript" aria-expanded="false">Read transcript</button>
    </div>
    <p id="video-status" class="hint" role="status"></p>
    <section id="lesson-transcript" tabindex="-1" hidden>
      <h2>Transcript</h2>
      ${evaporation.scenes.map(({ narration }) => `<p>${narration}</p>`).join("")}
    </section>
  </div>`;
}
