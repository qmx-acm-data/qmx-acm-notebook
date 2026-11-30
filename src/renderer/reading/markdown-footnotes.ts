import type { Token, TokenizerAndRendererExtension } from 'marked';

type Definition = { tokens: Token[] };
type Note = { number: number; references: number; body: string };
type DocumentNotes = {
  scope: string;
  definitions: Map<string, Definition>;
  notes: Map<string, Note>;
  renderDefinition?: (definition: Definition) => string;
};

const definitionPattern = /^ {0,3}\[\^([^\s[\]\\]+)\]:([^\n]*)/u;
export const startsFootnoteDefinition = (line: string): boolean => definitionPattern.test(line);
const continuationPattern = /^\n((?:[ \t]*\n)*)(?: {4}| {0,3}\t)([^\n]*)/;
const referencePattern = /^\[\^([^\s[\]\\]+)\]/u;
let documentNotes: DocumentNotes | undefined;
let scopeSequence = 0;

function footnoteScope(): string {
  // Keep labels out of attributes and make collisions with author-supplied IDs unlikely.
  const random = globalThis.crypto?.getRandomValues(new Uint32Array(3));
  return `qmx-footnote-${++scopeSequence}${random ? `-${Array.from(random, value => value.toString(36)).join('-')}` : ''}`;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const definitionExtension: TokenizerAndRendererExtension = {
  name: 'notebookFootnoteDefinition',
  level: 'block',
  start(source) { return /\n {0,3}\[\^[^\s[\]\\]+\]:/u.exec(source)?.index; },
  tokenizer(source) {
    const document = documentNotes;
    if (!document) return;
    const match = definitionPattern.exec(source);
    if (!match) return;

    let end = match[0].length;
    const lines = [match[2].trimStart()];
    for (let continuation = continuationPattern.exec(source.slice(end)); continuation; continuation = continuationPattern.exec(source.slice(end))) {
      end += continuation[0].length;
      lines.push('\n', continuation[1], continuation[2]);
    }

    const label = match[1].toLowerCase();
    if (!document.definitions.has(label)) {
      const definition: Definition = { tokens: [] };
      document.definitions.set(label, definition);
      // Keep Marked's inline queue and link definitions shared with the document.
      // Use top-level Markdown rules even if this definition came from a list item.
      const { top } = this.lexer.state;
      this.lexer.state.top = true;
      try { this.lexer.blockTokens(lines.join(''), definition.tokens); }
      finally { this.lexer.state.top = top; }
    }
    return { type: 'notebookFootnoteDefinition', raw: source.slice(0, end) };
  },
  renderer() { return ''; }
};

const referenceExtension: TokenizerAndRendererExtension = {
  name: 'notebookFootnoteReference',
  level: 'inline',
  start(source) { return source.indexOf('[^'); },
  tokenizer(source) {
    if (!documentNotes || this.lexer.state.inLink || this.lexer.state.inRawBlock) return;
    const match = referencePattern.exec(source);
    if (!match || source[match[0].length] === '(') return;
    const label = match[1].toLowerCase();
    if (documentNotes.definitions.has(label)) return { type: 'notebookFootnoteReference', raw: match[0], label };
  },
  renderer(token) {
    const document = documentNotes;
    const label: unknown = token.label;
    if (!document || typeof label !== 'string') return escapeHtml(token.raw);
    if (!document.scope) document.scope = footnoteScope();
    document.renderDefinition ??= definition => this.parser.parse(definition.tokens);
    let note = document.notes.get(label);
    if (!note) {
      note = { number: document.notes.size + 1, references: 0, body: '' };
      document.notes.set(label, note);
    }
    const { number } = note;
    const reference = ++note.references;
    const id = `${document.scope}-${number}`;
    return `<sup class="markdown-footnote-ref" id="${id}-ref-${reference}"><a href="#${id}" aria-label="脚注 ${number}">${number}</a></sup>`;
  }
};

function renderNotes(document: DocumentNotes): string {
  const renderDefinition = document.renderDefinition;
  if (!renderDefinition) return '';

  // Rendering can discover more references inside notes. A Map iterator visits
  // newly inserted entries and gives them numbers in the order they are reached.
  for (const [label, note] of document.notes) {
    const definition = document.definitions.get(label);
    if (definition) note.body = renderDefinition(definition);
  }

  const items: string[] = [];
  for (const { number, body, references } of document.notes.values()) {
    const id = `${document.scope}-${number}`;
    const backlinks = Array.from({ length: references }, (_, index) => {
      const reference = index + 1;
      const label = references === 1 ? `返回脚注 ${number} 的引用` : `返回脚注 ${number} 的第 ${reference} 处引用`;
      return `<a class="markdown-footnote-backref" href="#${id}-ref-${reference}" aria-label="${label}">↩</a>`;
    }).join(' ');
    items.push(`<li id="${id}">${body}<span class="markdown-footnote-backrefs">${backlinks}</span></li>`);
  }
  return `\n<section class="markdown-footnotes" aria-label="脚注"><p class="markdown-footnotes-title">脚注</p><ol>${items.join('\n')}</ol></section>\n`;
}

function parse(parseDocument: () => string): string {
  const previousDocument = documentNotes;
  const document: DocumentNotes = { scope: '', definitions: new Map(), notes: new Map() };
  documentNotes = document;
  try { return parseDocument() + renderNotes(document); }
  finally { documentNotes = previousDocument; }
}

export const MarkdownFootnotes = Object.freeze({ extensions: [definitionExtension, referenceExtension], parse });
