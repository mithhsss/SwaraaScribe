/// <reference types="vite/client" />
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { StudyPage } from "./content";

GlobalWorkerOptions.workerSrc = workerUrl;
export const maxPdfBytes = 10 * 1024 * 1024;
export const maxPdfPages = 30;

export async function readPdf(data: ArrayBuffer, signal: AbortSignal): Promise<StudyPage[]> {
  if (data.byteLength > maxPdfBytes) throw new Error("Choose a PDF under 10 megabytes.");
  signal.throwIfAborted();
  const task = getDocument({ data, useSystemFonts: false, disableFontFace: true });
  const destroy = () => { void task.destroy().catch(() => undefined); };
  signal.addEventListener("abort", destroy, { once: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > maxPdfPages) throw new Error("Choose a PDF with 30 pages or fewer.");

    const pages: StudyPage[] = [];
    let totalCharacters = 0;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent();
      const text = items.flatMap((item) => "str" in item ? [item.str + (item.hasEOL ? "\n" : " ")] : [])
        .join("").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
      totalCharacters += text.length;
      if (totalCharacters > 200_000) throw new Error("This PDF has too much text. Choose a shorter document.");
      pages.push({ number, text });
    }

    if (pages.every((page) => !page.text)) {
      throw new Error("This PDF has no selectable text. Choose a text-based PDF or convert the scan with OCR first.");
    }
    return pages;
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new Error("This PDF is password protected. Choose an unlocked copy.");
    }
    throw error;
  } finally {
    signal.removeEventListener("abort", destroy);
    if (!signal.aborted) await task.destroy().catch(() => undefined);
  }
}
