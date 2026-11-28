import { findPassage, keyPassage, pageParts, sampleNotes } from "./content";
import type { Passage, StudyPage } from "./content";
import type { Command } from "../voice/commands";
import bookList from "./library.json";

const bookUrls = import.meta.glob<string>("../assets/*.pdf", { eager: true, query: "?url", import: "default" });
const subjects = [...new Set(bookList.map(({ subject }) => subject))];
const emptyHelp = "Say a subject, say list books, or say open followed by a book title.";
const readingHelp = "Say read page, next, next page, explain this, or ask a question.";
const emptyPage = "This page has no selectable text.";

interface StudyOptions {
  root: HTMLElement;
  voiceControls: () => string;
  bindVoiceControls: () => void;
  speak: (message: string, readWithoutVoice?: boolean) => Promise<void>;
  home: () => void;
}

export class PdfStudy {
  private pages: StudyPage[] = [];
  private title = "";
  private sample = false;
  private pageIndex = 0;
  private partIndex = 0;
  private awaitingQuestion = false;
  private lastSource?: Passage;
  private loading?: AbortController;
  private subject?: string;

  constructor(private readonly options: StudyOptions) {}

  get hint(): string {
    if (this.awaitingQuestion) return "Ask about a topic in the PDF, or say cancel.";
    return this.pages.length ? readingHelp : emptyHelp;
  }

  get orientation(): string {
    return this.pages.length ? `${this.title}. ${this.location()}. ${this.hint}` : this.catalogPrompt();
  }

  get repeatMessage(): string {
    return this.pages.length && !this.loading ? `${this.title}. ${this.location()}. ${this.currentText()}` : this.catalogPrompt();
  }

  open(readWithoutVoice = false): void {
    this.leave();
    this.pages = [];
    this.title = "";
    this.subject = undefined;
    const { root, home, voiceControls, bindVoiceControls } = this.options;
    root.innerHTML = `
      <section class="welcome pdf-study" aria-labelledby="study-title">
        <h1 id="study-title" tabindex="-1">Study PDFs · Library</h1>
        <p class="intro">Choose a subject or say a book’s title.</p>
        ${voiceControls()}
        <div class="voice-actions">
          <button type="button" class="primary-button" id="study-all">All books</button>
          <button type="button" class="text-button" id="study-home">Home</button>
        </div>
        <section id="study-catalog" aria-label="PDF book catalogue"></section>
        <p id="study-status" role="status"></p>
        <section id="study-reader" aria-labelledby="study-document" hidden>
          <button type="button" class="text-button" id="study-back">Back to library</button>
          <h2 id="study-document"></h2>
          <p class="eyebrow" id="study-location"></p>
          <p id="study-text"></p>
          <div class="voice-actions">
            <button type="button" class="secondary-button" id="study-previous">Previous section</button>
            <button type="button" class="secondary-button" id="study-next">Next section</button>
            <button type="button" class="text-button" id="study-read">Read section</button>
            <button type="button" class="text-button" id="study-explain">Explain this</button>
          </div>
          <form id="study-page-form" class="voice-actions learning-next">
            <label for="study-page-input">Go to page</label>
            <input id="study-page-input" type="number" min="1" required inputmode="numeric">
            <button class="secondary-button" type="submit">Go</button>
          </form>
          <form id="study-question">
            <label for="study-query">Ask about this PDF</label>
            <div class="voice-actions">
              <input id="study-query" required maxlength="200" placeholder="For example, where do droplets on a cold glass come from?">
              <button class="primary-button" type="submit">Ask</button>
            </div>
          </form>
          <section class="study-answer" aria-labelledby="study-answer-title" hidden>
            <h3 id="study-answer-title">Answer from the PDF</h3>
            <p id="study-answer" role="status"></p>
            <button type="button" class="text-button" id="study-source" hidden></button>
          </section>
        </section>
      </section>`;
    this.element("#study-title")?.focus();
    bindVoiceControls();
    this.element("#study-home")?.addEventListener("click", home);
    this.element("#study-all")?.addEventListener("click", () => this.openCatalog(true));
    this.element("#study-back")?.addEventListener("click", () => this.openCatalog());
    this.element("#study-previous")?.addEventListener("click", () => this.moveSection(-1));
    this.element("#study-next")?.addEventListener("click", () => this.moveSection(1));
    this.element("#study-read")?.addEventListener("click", () => this.readCurrent(true));
    this.element("#study-explain")?.addEventListener("click", () => this.explain());
    this.element("#study-source")?.addEventListener("click", () => this.showSource());
    this.element("#study-page-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const page = root.querySelector<HTMLInputElement>("#study-page-input");
      if (page) this.goToPage(page.valueAsNumber);
    });
    this.element("#study-question")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.answer(root.querySelector<HTMLInputElement>("#study-query")?.value ?? "");
    });
    this.renderCatalog();
    this.say(this.catalogPrompt(), readWithoutVoice);
  }

  leave(): void {
    this.loading?.abort();
    this.loading = undefined;
    this.awaitingQuestion = false;
    this.lastSource = undefined;
  }

  back(): void {
    if (this.pages.length || this.loading || this.subject) this.openCatalog();
    else this.options.home();
  }

  recognizesBook(transcript: string): boolean {
    const title = this.requestedTitle(transcript);
    return bookList.some((book) => book.title.toLowerCase() === title);
  }

  tryCatalog(transcript: string): boolean {
    const normalized = transcript.toLowerCase().trim().replace(/[.!?]$/, "");
    const title = this.requestedTitle(transcript);
    const book = bookList.find((item) => item.title.toLowerCase() === title);
    if (book) {
      this.openBook(book.id);
      return true;
    }
    const subject = subjects.find((item) => item.toLowerCase() === normalized.replace(/^(?:open|list|show|choose)\s+/, "").replace(/\s+books$/, ""));
    if (!subject) return false;
    this.openCatalog(true, subject);
    return true;
  }

  private requestedTitle(transcript: string): string {
    return transcript.toLowerCase().trim().replace(/[.!?]$/, "")
      .replace(/^(?:open|read|go back to|go to)\s+(?:the\s+)?(?:book\s+)?/, "");
  }

  tryQuestion(transcript: string, command: Command | undefined): boolean {
    if (!this.pages.length || this.loading) return false;
    const inlineQuestion = /^ask(?: the pdf)?\s+(.+)/i.exec(transcript.trim());
    if (command) return false;
    if (!inlineQuestion && !this.awaitingQuestion) return false;
    this.answer(inlineQuestion?.[1] ?? transcript);
    return true;
  }

  handle(command: Command): void {
    if (command.kind === "studyLibrary") {
      this.openCatalog(true);
      return;
    }
    if (command.kind === "studySample") {
      this.openBook("science-study");
      return;
    }
    if (this.loading) {
      this.say("The PDF is still loading.");
      return;
    }
    if (!this.pages.length) {
      this.say(this.catalogPrompt());
      return;
    }
    if (command.kind !== "studyAsk") this.awaitingQuestion = false;
    switch (command.kind) {
      case "studyRead": this.readCurrent(true); break;
      case "repeat": this.readCurrent(true); break;
      case "next": this.moveSection(1); break;
      case "previous": this.moveSection(-1); break;
      case "studyNextPage": this.goToPage(this.pageIndex + 2); break;
      case "studyPreviousPage": this.goToPage(this.pageIndex); break;
      case "studyPage": this.goToPage(command.page); break;
      case "studyExplain": this.explain(); break;
      case "studyAsk":
        this.awaitingQuestion = true;
        this.say("What would you like to ask about this PDF?");
        break;
      case "studySource": this.showSource(); break;
      case "no": this.say(readingHelp); break;
      default: this.say(this.hint);
    }
  }

  private element(selector: string): HTMLElement | null {
    return this.options.root.querySelector<HTMLElement>(selector);
  }

  private say(message: string, readWithoutVoice = false): void {
    void this.options.speak(message, readWithoutVoice);
  }

  private status(message: string): void {
    const status = this.element("#study-status");
    if (status) status.textContent = message;
  }

  private catalogPrompt(): string {
    if (!this.subject) return `Study PDFs library. Subjects are ${subjects.join(", ")}. ${emptyHelp}`;
    const books = bookList.filter((book) => book.subject === this.subject);
    return `${this.subject} books. ${books.map(({ title }) => title).join(". ")}. Say the title you want me to open.`;
  }

  private openCatalog(list = false, subject?: string): void {
    this.leave();
    this.pages = [];
    this.title = "";
    this.subject = subject;
    const reader = this.element("#study-reader");
    if (reader) reader.hidden = true;
    this.status("");
    this.setPageTitle(subject ? `Study PDFs · ${subject}` : "Study PDFs · Library");
    this.element("#study-all")?.removeAttribute("hidden");
    this.renderCatalog();
    const message = list && !subject
      ? `Books in the library. ${subjects.map((item) => `${item}: ${bookList.filter((book) => book.subject === item).map(({ title }) => title).join(", ")}.`).join(" ")} Say a book title.`
      : this.catalogPrompt();
    this.say(message);
  }

  private setPageTitle(title: string): void {
    const heading = this.element("#study-title");
    if (heading) {
      heading.textContent = title;
      heading.focus();
    }
    document.title = `${title} | SwaraScribe`;
  }

  private renderCatalog(): void {
    const catalog = this.element("#study-catalog");
    if (!catalog) return;
    catalog.hidden = false;
    const selected = this.subject ? [this.subject] : subjects;
    catalog.innerHTML = `<div class="voice-actions learning-next">${subjects.map((subject) => `<button class="secondary-button" data-subject="${subject}">${subject}</button>`).join("")}</div>
      ${selected.map((subject) => `<section class="learning-next"><h2>${subject}</h2>
        <ol class="test-list">${bookList.filter((book) => book.subject === subject).map((book) =>
          `<li><button class="test-choice" data-book="${book.id}"><strong>${book.title}</strong></button></li>`,
        ).join("")}</ol></section>`).join("")}`;
    catalog.querySelectorAll<HTMLButtonElement>("[data-subject]").forEach((button) => {
      button.addEventListener("click", () => this.openCatalog(true, button.dataset.subject));
    });
    catalog.querySelectorAll<HTMLButtonElement>("[data-book]").forEach((button) => {
      button.addEventListener("click", () => this.openBook(button.dataset.book ?? ""));
    });
  }

  private openBook(id: string): void {
    const book = bookList.find((item) => item.id === id);
    if (!book) return;
    void this.load(book.title, book.id === "science-study", async (signal) => {
      const response = await fetch(bookUrls[`../assets/${book.id}.pdf`], { signal });
      if (!response.ok) throw new Error("The book could not load. Try another title.");
      return response.arrayBuffer();
    });
  }

  private async load(title: string, sample: boolean, getBytes: (signal: AbortSignal) => Promise<ArrayBuffer>): Promise<void> {
    this.loading?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    this.loading = controller;
    this.awaitingQuestion = false;
    this.status("Reading the PDF…");
    this.element("#study-reader")?.setAttribute("aria-busy", "true");
    try {
      const [data, { readPdf }] = await Promise.all([getBytes(signal), import("./readPdf")]);
      const pages = await readPdf(data, signal);
      if (signal.aborted) return;
      this.pages = pages;
      this.title = title;
      this.sample = sample;
      this.pageIndex = 0;
      this.partIndex = 0;
      this.lastSource = undefined;
      this.showAnswer("");
      const catalog = this.element("#study-catalog");
      if (catalog) catalog.hidden = true;
      this.element("#study-all")?.setAttribute("hidden", "");
      this.setPageTitle(title);
      this.refreshPage();
      this.status(`PDF ready. ${pages.length} ${pages.length === 1 ? "page" : "pages"}.`);
      this.say(`${title}. ${pages.length} ${pages.length === 1 ? "page" : "pages"}. ${this.location()}. ${this.currentText()} ${readingHelp}`);
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof Error && [
        "Choose a PDF", "This PDF", "The sample PDF",
      ].some((prefix) => error.message.startsWith(prefix)) ? error.message : "Could not read this PDF. Try a different text-based PDF.";
      this.status(message);
      this.say(message);
    } finally {
      if (this.loading === controller) {
        this.loading = undefined;
        this.element("#study-reader")?.removeAttribute("aria-busy");
      }
    }
  }

  private parts(index = this.pageIndex): string[] {
    return pageParts(this.pages[index]?.text ?? "");
  }

  private location(): string {
    const count = this.parts().length;
    return `Page ${this.pageIndex + 1} of ${this.pages.length}${count > 1 ? `, section ${this.partIndex + 1} of ${count}` : ""}`;
  }

  private currentText(): string {
    return this.parts()[this.partIndex] ?? emptyPage;
  }

  private refreshPage(): void {
    const reader = this.element("#study-reader");
    if (!reader || !this.pages.length) return;
    reader.hidden = false;
    const title = this.element("#study-document");
    const location = this.element("#study-location");
    const text = this.element("#study-text");
    const pageInput = this.options.root.querySelector<HTMLInputElement>("#study-page-input");
    if (title) title.textContent = this.title;
    if (location) location.textContent = this.location();
    if (text) text.textContent = this.currentText();
    if (pageInput) {
      pageInput.max = String(this.pages.length);
      pageInput.value = String(this.pageIndex + 1);
    }
  }

  private readCurrent(readWithoutVoice = false): void {
    if (this.loading) return;
    this.say(`${this.location()}. ${this.currentText()}`, readWithoutVoice);
  }

  private goToPage(page: number): void {
    if (this.loading) return;
    if (!this.pages[page - 1]) {
      this.say(`Choose a page between 1 and ${this.pages.length}.`);
      return;
    }
    this.pageIndex = page - 1;
    this.partIndex = 0;
    this.refreshPage();
    this.readCurrent();
  }

  private moveSection(offset: 1 | -1): void {
    if (this.loading) return;
    const next = this.partIndex + offset;
    if (next >= 0 && next < this.parts().length) this.partIndex = next;
    else {
      if (!this.pages[this.pageIndex + offset]) {
        this.say(offset === 1 ? "You are at the end of this PDF." : "You are at the beginning of this PDF.");
        return;
      }
      this.pageIndex += offset;
      this.partIndex = offset === 1 ? 0 : Math.max(0, this.parts().length - 1);
    }
    this.refreshPage();
    this.readCurrent();
  }

  private explain(): void {
    if (this.loading) return;
    const page = this.pages[this.pageIndex];
    if (!page.text) {
      this.showAnswer(emptyPage);
      return;
    }
    const excerpt = keyPassage(this.currentText());
    const message = this.sample
      ? `Prepared explanation for page ${page.number}. ${sampleNotes[this.pageIndex].explanation}`
      : `Key passage from page ${page.number}. ${excerpt}`;
    this.showAnswer(message, { page: page.number, text: excerpt });
  }

  private answer(question: string): void {
    if (this.loading) return;
    this.awaitingQuestion = false;
    const query = question.trim().slice(0, 200);
    if (!query) {
      this.showAnswer("Ask a question about a topic in the PDF.");
      return;
    }
    const passage = findPassage(this.pages, query, this.pageIndex + 1);
    if (!passage) {
      this.showAnswer("I couldn't find a matching passage in this PDF. Try a term that appears in the document.");
      return;
    }
    this.showAnswer(`Closest passage, page ${passage.page}. ${passage.text}`, passage);
  }

  private showAnswer(message: string, source?: Passage): void {
    this.lastSource = source;
    const panel = this.element(".study-answer");
    const answer = this.element("#study-answer");
    if (panel) panel.hidden = !message;
    if (answer) answer.textContent = message;
    this.refreshSource();
    if (message) this.say(message);
  }

  private refreshSource(): void {
    const button = this.element("#study-source");
    if (!button) return;
    button.hidden = !this.lastSource;
    if (this.lastSource) button.textContent = `Show source on page ${this.lastSource.page}`;
  }

  private showSource(): void {
    if (this.loading) return;
    const passage = this.lastSource;
    if (!passage) {
      this.say("Ask a question or explain this first to find a source page.");
      return;
    }
    this.pageIndex = passage.page - 1;
    this.partIndex = Math.max(0, this.parts().findIndex((part) => part.includes(passage.text.slice(0, 50))));
    this.refreshPage();
    this.say(`Source, page ${passage.page}. ${passage.text}`);
  }
}
