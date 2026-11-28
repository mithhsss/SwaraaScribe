import { findPassage, keyPassage, pageParts, sampleNotes } from "./content";
import type { Passage, StudyPage } from "./content";
import type { Command } from "../voice/commands";
import bookList from "./library.json";
import { storyBook, storyChapters } from "./storyBook";
import type { OptionKey } from "../voice/commands";

const books = [...bookList, storyBook];
const bookUrls = import.meta.glob<string>("../assets/*.pdf", { eager: true, query: "?url", import: "default" });
const subjects = [...new Set(bookList.map(({ subject }) => subject))];
const emptyHelp = "Say a subject, say list books, or say open followed by a book title.";
const readingHelp = "Say read page, next, next page, explain this, or ask a question.";
const emptyPage = "This page has no selectable text.";
const storyHelp = "Say contents, next section, describe the figure, or try a question.";
const optionKeys = ["A", "B", "C"] as const;
type Position = { pageIndex: number; partIndex: number };

interface StudyOptions {
  root: HTMLElement;
  voiceControls: () => string;
  bindVoiceControls: () => void;
  speak: (message: string, readWithoutVoice?: boolean, error?: boolean) => Promise<void>;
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
  private bookId = "";
  private sourceReturn?: Position;
  private practiceAttempts = 0;
  private practicing = false;

  constructor(private readonly options: StudyOptions) {}

  get hint(): string {
    if (this.awaitingQuestion) return "Ask about a topic in the book, or say cancel.";
    if (this.practicing) return "Say option A, B, or C, or continue reading.";
    return this.pages.length ? (this.isStory ? storyHelp : readingHelp) : emptyHelp;
  }

  get orientation(): string {
    return this.pages.length ? `${this.title}. ${this.location()}. ${this.hint}` : this.catalogPrompt();
  }

  get repeatMessage(): string {
    if (this.practicing) return this.practicePrompt();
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
        <h1 id="study-title" tabindex="-1">Study Library</h1>
        <p class="intro">Choose a subject or say a book’s title.</p>
        ${voiceControls()}
        <div class="voice-actions">
          <button type="button" class="primary-button" id="study-all">All books</button>
          <button type="button" class="text-button" id="study-home">Home</button>
        </div>
        <section id="study-catalog" aria-label="Book catalogue"></section>
        <p id="study-status" role="status"></p>
        <section id="study-reader" aria-labelledby="study-document" hidden>
          <button type="button" class="text-button" id="study-back">Back to library</button>
          <h2 id="study-document"></h2>
          <p class="eyebrow" id="study-location"></p>
          <p id="study-text"></p>
          <figure class="study-figure" id="study-water-figure" hidden>
            <div aria-hidden="true" class="study-figure-diagram">
              <span>Air</span>
              <span>↑ ↑ ↑</span>
              <span>Water surface</span>
              <span>Shallow plate</span>
            </div>
            <figcaption></figcaption>
          </figure>
          <details id="study-contents">
            <summary>Contents</summary>
            <ol id="study-chapters"></ol>
          </details>
          <div class="voice-actions">
            <button type="button" class="secondary-button" id="study-previous">Previous section</button>
            <button type="button" class="secondary-button" id="study-next">Next section</button>
            <button type="button" class="text-button" id="study-read">Read section</button>
            <button type="button" class="text-button" id="study-explain">Explain this</button>
            <button type="button" class="text-button" id="study-figure" hidden>Describe the figure</button>
            <button type="button" class="text-button" id="study-practice" hidden>Try a question</button>
          </div>
          <section id="study-practice-panel" aria-labelledby="study-practice-question" hidden>
            <h3 id="study-practice-question" tabindex="-1"></h3>
            <div class="voice-actions" id="study-practice-options"></div>
            <p id="study-practice-feedback" role="status"></p>
          </section>
          <form id="study-page-form" class="voice-actions learning-next">
            <label for="study-page-input">Go to page</label>
            <input id="study-page-input" type="number" min="1" required inputmode="numeric">
            <button class="secondary-button" type="submit">Go</button>
          </form>
          <form id="study-question">
            <label for="study-query">Find a related passage in this book</label>
            <div class="voice-actions">
              <input id="study-query" required maxlength="200" placeholder="For example, where do droplets on a cold glass come from?">
              <button class="primary-button" type="submit">Ask</button>
            </div>
          </form>
          <section class="study-answer" aria-labelledby="study-answer-title" hidden>
            <h3 id="study-answer-title">Study notes</h3>
            <p id="study-answer" role="status"></p>
            <button type="button" class="text-button" id="study-source" hidden></button>
            <button type="button" class="text-button" id="study-return" hidden>Return to reading position</button>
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
    this.element("#study-read")?.addEventListener("click", () => this.handle({ kind: "studyRead" }));
    this.element("#study-explain")?.addEventListener("click", () => this.explain());
    this.element("#study-source")?.addEventListener("click", () => this.showSource());
    this.element("#study-return")?.addEventListener("click", () => this.returnToReading());
    this.element("#study-figure")?.addEventListener("click", () => this.describeFigure());
    this.element("#study-practice")?.addEventListener("click", () => this.startPractice());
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
    this.sourceReturn = undefined;
    this.practicing = false;
  }

  back(): void {
    if (this.pages.length || this.loading || this.subject) this.openCatalog();
    else this.options.home();
  }

  recognizesBook(transcript: string): boolean {
    const title = this.requestedTitle(transcript);
    return books.some((book) => this.requestedTitle(book.title) === title);
  }

  tryCatalog(transcript: string): boolean {
    const normalized = transcript.toLowerCase().trim().replace(/[.!?]$/, "");
    const title = this.requestedTitle(transcript);
    const book = books.find((item) => this.requestedTitle(item.title) === title);
    if (book) {
      this.openBook(book.id);
      return true;
    }
    const chapter = this.chapterTitles().findIndex((name) => this.requestedTitle(name) === title.replace(/^chapter\s+(?:the\s+)?/, ""));
    if (this.pages.length && chapter >= 0 && !this.loading) {
      this.goToPage(chapter + 1);
      return true;
    }
    const subject = subjects.find((item) => item.toLowerCase() === normalized.replace(/^(?:open|list|show|choose)\s+/, "").replace(/\s+books$/, ""));
    if (!subject) return false;
    this.openCatalog(true, subject);
    return true;
  }

  private requestedTitle(transcript: string): string {
    return transcript.toLowerCase().trim().replace(/[.!?]$/, "")
      .replace(/^(?:open|read|go back to|go to)\s+(?:(?:the\s+)?book\s+)?/, "").replace(/^the\s+/, "");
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
      case "studyRead":
        if (this.sourceReturn) this.returnToReading();
        else { this.clearPractice(); this.readCurrent(true); }
        break;
      case "repeat": this.readCurrent(true); break;
      case "next": this.moveSection(1); break;
      case "previous": this.moveSection(-1); break;
      case "studyNextPage": this.goToPage(this.pageIndex + 2); break;
      case "studyPreviousPage": this.goToPage(this.pageIndex); break;
      case "studyPage": this.goToPage(command.page); break;
      case "studyExplain": this.explain(); break;
      case "studyAsk":
        this.awaitingQuestion = true;
        this.say("What would you like to find in this book?");
        break;
      case "studySource": this.showSource(); break;
      case "studyReturn": this.returnToReading(); break;
      case "studyContents": this.readContents(); break;
      case "studyFigure": this.describeFigure(); break;
      case "practice": this.startPractice(); break;
      case "option": if (this.practicing) this.answerPractice(command.option); else this.say(this.hint); break;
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
    if (!this.subject) return `Study Library. Subjects are ${subjects.join(", ")}. ${emptyHelp}`;
    const titles = books.filter((book) => book.subject === this.subject);
    return `${this.subject} books. ${titles.map(({ title }) => title).join(". ")}. Say the title you want me to open.`;
  }

  private openCatalog(list = false, subject?: string): void {
    this.leave();
    this.pages = [];
    this.title = "";
    this.subject = subject;
    const reader = this.element("#study-reader");
    if (reader) reader.hidden = true;
    this.status("");
    this.setPageTitle(subject ? `Study Library · ${subject}` : "Study Library");
    this.element("#study-all")?.removeAttribute("hidden");
    this.renderCatalog();
    const message = list && !subject
      ? `Books in the library. ${subjects.map((item) => `${item}: ${books.filter((book) => book.subject === item).map(({ title }) => title).join(", ")}.`).join(" ")} Say a book title.`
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
        <ol class="test-list">${books.filter((book) => book.subject === subject).map((book) =>
          `<li><button class="test-choice" data-book="${book.id}"><strong>${book.title}</strong><span class="test-meta">${book.id === storyBook.id ? "Interactive audio book" : "PDF"}</span></button></li>`,
        ).join("")}</ol></section>`).join("")}`;
    catalog.querySelectorAll<HTMLButtonElement>("[data-subject]").forEach((button) => {
      button.addEventListener("click", () => this.openCatalog(true, button.dataset.subject));
    });
    catalog.querySelectorAll<HTMLButtonElement>("[data-book]").forEach((button) => {
      button.addEventListener("click", () => this.openBook(button.dataset.book ?? ""));
    });
  }

  private openBook(id: string): void {
    const book = books.find((item) => item.id === id);
    if (!book) return;
    if (id === storyBook.id) {
      this.leave();
      this.showBook(id, book.title, storyChapters.map((chapter, index) => ({ number: index + 1, text: chapter.text.join(" ") })));
      return;
    }
    void this.load(id, book.title, async (signal) => {
      const response = await fetch(bookUrls[`../assets/${book.id}.pdf`], { signal });
      if (!response.ok) throw new Error("The book could not load. Try another title.");
      return response.arrayBuffer();
    });
  }

  private async load(id: string, title: string, getBytes: (signal: AbortSignal) => Promise<ArrayBuffer>): Promise<void> {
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
      this.showBook(id, title, pages);
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof Error && [
        "Choose a PDF", "This PDF", "The sample PDF",
      ].some((prefix) => error.message.startsWith(prefix)) ? error.message : "Could not read this PDF. Try a different text-based PDF.";
      this.status(message);
      void this.options.speak(message, false, true);
    } finally {
      if (this.loading === controller) {
        this.loading = undefined;
        this.element("#study-reader")?.removeAttribute("aria-busy");
      }
    }
  }

  private parts(index = this.pageIndex): string[] {
    if (this.isStory) return [...(storyChapters[index]?.text ?? [])];
    return pageParts(this.pages[index]?.text ?? "");
  }

  private get isStory(): boolean {
    return this.bookId === storyBook.id;
  }

  private chapterTitles(): string[] {
    if (this.isStory) return storyChapters.map(({ title }) => title);
    if (this.sample) return sampleNotes.map(({ title }) => title);
    const book = bookList.find(({ id }) => id === this.bookId);
    return book?.pages.map(({ title }) => title) ?? [];
  }

  private showBook(id: string, title: string, pages: StudyPage[]): void {
    this.bookId = id;
    this.pages = pages;
    this.title = title;
    this.sample = id === "science-study";
    this.sourceReturn = undefined;
    this.clearPractice();
    this.pageIndex = 0;
    this.partIndex = 0;
    const resumed = this.restorePosition();
    this.showAnswer("");
    this.element("#study-catalog")?.setAttribute("hidden", "");
    this.element("#study-all")?.setAttribute("hidden", "");
    this.setPageTitle(title);
    this.renderContents();
    this.refreshPage();
    this.status(resumed ? `Resumed at ${this.location()}.` : "");
    this.say(`${title}. ${resumed ? "Resuming. " : ""}${this.location()}. ${this.currentText()} ${this.hint}`);
  }

  private restorePosition(): boolean {
    try {
      const saved = JSON.parse(localStorage.getItem(`swarascribe.study.${this.bookId}`) ?? "null");
      if (!saved || !Number.isInteger(saved.pageIndex) || !Number.isInteger(saved.partIndex)
        || !this.pages[saved.pageIndex] || this.parts(saved.pageIndex)[saved.partIndex] === undefined) return false;
      this.pageIndex = saved.pageIndex;
      this.partIndex = saved.partIndex;
      return this.pageIndex > 0 || this.partIndex > 0;
    } catch {
      return false;
    }
  }

  private renderContents(): void {
    const details = this.options.root.querySelector<HTMLDetailsElement>("#study-contents");
    const list = this.element("#study-chapters");
    if (!details || !list) return;
    const titles = this.chapterTitles();
    details.hidden = !titles.length;
    details.open = false;
    list.replaceChildren(...titles.map((title, index) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "text-button";
      button.textContent = title;
      button.addEventListener("click", () => this.goToPage(index + 1));
      item.append(button);
      return item;
    }));
  }

  private readContents(): void {
    const titles = this.chapterTitles();
    if (!titles.length) { this.say("Use go to page followed by its number."); return; }
    this.element("#study-contents")?.setAttribute("open", "");
    this.say(`Contents. ${titles.map((title, index) => `${index + 1}. ${title}.`).join(" ")} Say a chapter title to open it.`);
  }

  private describeFigure(): void {
    const figure = this.isStory && storyChapters[this.pageIndex]?.figure;
    if (!figure) { this.say("This section has no described figure."); return; }
    const visual = this.element("#study-water-figure");
    const caption = visual?.querySelector("figcaption");
    if (caption) caption.textContent = figure;
    if (visual) visual.hidden = false;
    this.say(`Figure description. ${figure}`, true);
  }

  private clearPractice(): void {
    this.practicing = false;
    this.practiceAttempts = 0;
    this.element("#study-practice-panel")?.setAttribute("hidden", "");
  }

  private practicePrompt(): string {
    const { question, options } = storyChapters[this.pageIndex];
    return `${question} ${options.map((answer, index) => `Option ${optionKeys[index]}. ${answer}`).join(" ")}`;
  }

  private startPractice(): void {
    if (!this.isStory) { this.say("Chapter practice is available in Where Did the Puddle Go?"); return; }
    const chapter = storyChapters[this.pageIndex];
    const question = this.element("#study-practice-question");
    const options = this.element("#study-practice-options");
    if (!question || !options) return;
    this.clearPractice();
    this.practicing = true;
    question.textContent = chapter.question;
    options.replaceChildren(...chapter.options.map((answer, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = `${optionKeys[index]}. ${answer}`;
      button.addEventListener("click", () => this.answerPractice(optionKeys[index]));
      return button;
    }));
    const feedback = this.element("#study-practice-feedback");
    if (feedback) feedback.textContent = "";
    this.element("#study-practice-panel")?.removeAttribute("hidden");
    question.focus();
    this.say(this.practicePrompt());
  }

  private answerPractice(option: OptionKey): void {
    if (!this.practicing) return;
    if (option === "D") { this.say("Choose option A, B, or C."); return; }
    const chapter = storyChapters[this.pageIndex];
    const correct = option === chapter.correct;
    const done = correct || ++this.practiceAttempts >= 2;
    const message = done
      ? `${correct ? "Correct." : `The answer is ${chapter.correct}.`} ${chapter.explanation} Continue reading when you are ready.`
      : `Try again. ${chapter.hint}`;
    const feedback = this.element("#study-practice-feedback");
    if (feedback) feedback.textContent = message;
    if (done) {
      this.practicing = false;
      this.options.root.querySelectorAll<HTMLButtonElement>("#study-practice-options button").forEach((button) => { button.disabled = true; });
      this.element("#study-read")?.focus();
    }
    this.say(message);
  }

  private location(): string {
    const count = this.parts().length;
    const name = this.chapterTitles()[this.pageIndex];
    return `${this.isStory ? "Chapter" : "Page"} ${this.pageIndex + 1} of ${this.pages.length}${name ? `, ${name}` : ""}${count > 1 ? `, section ${this.partIndex + 1} of ${count}` : ""}`;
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
    this.element("#study-water-figure")?.setAttribute("hidden", "");
    this.element("#study-figure")?.toggleAttribute("hidden", !(this.isStory && storyChapters[this.pageIndex]?.figure));
    this.element("#study-practice")?.toggleAttribute("hidden", !this.isStory);
    this.element("#study-page-form")?.toggleAttribute("hidden", this.isStory);
    if (pageInput) {
      pageInput.max = String(this.pages.length);
      pageInput.value = String(this.pageIndex + 1);
    }
    if (!this.sourceReturn) {
      try {
        localStorage.setItem(`swarascribe.study.${this.bookId}`, JSON.stringify({ pageIndex: this.pageIndex, partIndex: this.partIndex }));
      } catch {
        // The book remains usable when browser storage is unavailable.
      }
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
    this.clearPractice();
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
    this.clearPractice();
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
      ? `Prepared explanation for page ${page.number}. ${sampleNotes[this.pageIndex]?.explanation ?? excerpt}`
      : `Key passage from ${this.isStory ? "chapter" : "page"} ${page.number}. ${excerpt}`;
    this.showAnswer(message, { page: page.number, text: excerpt }, this.sample ? "Prepared explanation" : "Key passage");
  }

  private answer(question: string): void {
    if (this.loading) return;
    this.awaitingQuestion = false;
    const query = question.trim().slice(0, 200);
    if (!query) {
      this.showAnswer("Ask a question about a topic in the book.");
      return;
    }
    const passage = findPassage(this.pages, query, this.pageIndex + 1);
    if (!passage) {
      this.showAnswer("I couldn't find a matching passage in this book. Try a term that appears in the text.");
      return;
    }
    this.showAnswer(`Related passage, ${this.isStory ? "chapter" : "page"} ${passage.page}. ${passage.text}`, passage, "Related passage");
  }

  private showAnswer(message: string, source?: Passage, label = "Study notes"): void {
    this.lastSource = source;
    const panel = this.element(".study-answer");
    const answer = this.element("#study-answer");
    const title = this.element("#study-answer-title");
    if (panel) panel.hidden = !message;
    if (answer) answer.textContent = message;
    if (title) title.textContent = label;
    this.refreshSource();
    if (message) this.say(message);
  }

  private refreshSource(): void {
    const button = this.element("#study-source");
    if (!button) return;
    button.hidden = !this.lastSource;
    if (this.lastSource) button.textContent = `Show source in ${this.isStory ? "chapter" : "page"} ${this.lastSource.page}`;
    this.element("#study-return")?.toggleAttribute("hidden", !this.sourceReturn);
  }

  private showSource(): void {
    if (this.loading) return;
    const passage = this.lastSource;
    if (!passage) {
      this.say("Ask a question or explain this first to find a source page.");
      return;
    }
    this.sourceReturn ??= { pageIndex: this.pageIndex, partIndex: this.partIndex };
    this.clearPractice();
    this.pageIndex = passage.page - 1;
    this.partIndex = Math.max(0, this.parts().findIndex((part) => part.includes(passage.text.slice(0, 50))));
    this.refreshPage();
    this.refreshSource();
    this.say(`Source, ${this.isStory ? "chapter" : "page"} ${passage.page}. ${passage.text} Say return to reading to go back.`);
  }

  private returnToReading(): void {
    if (!this.sourceReturn) { this.readCurrent(true); return; }
    this.pageIndex = this.sourceReturn.pageIndex;
    this.partIndex = this.sourceReturn.partIndex;
    this.sourceReturn = undefined;
    this.clearPractice();
    this.refreshSource();
    this.refreshPage();
    this.element("#study-read")?.focus();
    this.readCurrent(true);
  }
}
