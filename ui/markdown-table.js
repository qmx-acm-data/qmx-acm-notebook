// Generated from src/renderer/reading/markdown-table.ts; run pnpm modules:build.
(function () {
"use strict";
var __QMXStandalone = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/renderer/reading/markdown-table.ts
  var markdown_table_exports = {};
  __export(markdown_table_exports, {
    MarkdownTable: () => MarkdownTable
  });

  // src/renderer/reading/markdown-footnotes.ts
  var definitionPattern = /^ {0,3}\[\^([^\s[\]\\]+)\]:([^\n]*)/u;
  var startsFootnoteDefinition = (line) => definitionPattern.test(line);
  var continuationPattern = /^\n((?:[ \t]*\n)*)(?: {4}| {0,3}\t)([^\n]*)/;
  var referencePattern = /^\[\^([^\s[\]\\]+)\]/u;
  var documentNotes;
  var scopeSequence = 0;
  function footnoteScope() {
    const random = globalThis.crypto?.getRandomValues(new Uint32Array(3));
    return `qmx-footnote-${++scopeSequence}${random ? `-${Array.from(random, (value) => value.toString(36)).join("-")}` : ""}`;
  }
  function escapeHtml(value) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  var definitionExtension = {
    name: "notebookFootnoteDefinition",
    level: "block",
    start(source) {
      return /\n {0,3}\[\^[^\s[\]\\]+\]:/u.exec(source)?.index;
    },
    tokenizer(source) {
      const document = documentNotes;
      if (!document) return;
      const match = definitionPattern.exec(source);
      if (!match) return;
      let end = match[0].length;
      const lines = [match[2].trimStart()];
      for (let continuation = continuationPattern.exec(source.slice(end)); continuation; continuation = continuationPattern.exec(source.slice(end))) {
        end += continuation[0].length;
        lines.push("\n", continuation[1], continuation[2]);
      }
      const label = match[1].toLowerCase();
      if (!document.definitions.has(label)) {
        const definition = { tokens: [] };
        document.definitions.set(label, definition);
        const { top } = this.lexer.state;
        this.lexer.state.top = true;
        try {
          this.lexer.blockTokens(lines.join(""), definition.tokens);
        } finally {
          this.lexer.state.top = top;
        }
      }
      return { type: "notebookFootnoteDefinition", raw: source.slice(0, end) };
    },
    renderer() {
      return "";
    }
  };
  var referenceExtension = {
    name: "notebookFootnoteReference",
    level: "inline",
    start(source) {
      return source.indexOf("[^");
    },
    tokenizer(source) {
      if (!documentNotes || this.lexer.state.inLink || this.lexer.state.inRawBlock) return;
      const match = referencePattern.exec(source);
      if (!match || source[match[0].length] === "(") return;
      const label = match[1].toLowerCase();
      if (documentNotes.definitions.has(label)) return { type: "notebookFootnoteReference", raw: match[0], label };
    },
    renderer(token) {
      const document = documentNotes;
      const label = token.label;
      if (!document || typeof label !== "string") return escapeHtml(token.raw);
      if (!document.scope) document.scope = footnoteScope();
      document.renderDefinition ??= (definition) => this.parser.parse(definition.tokens);
      let note = document.notes.get(label);
      if (!note) {
        note = { number: document.notes.size + 1, references: 0, body: "" };
        document.notes.set(label, note);
      }
      const { number } = note;
      const reference = ++note.references;
      const id = `${document.scope}-${number}`;
      return `<sup class="markdown-footnote-ref" id="${id}-ref-${reference}"><a href="#${id}" aria-label="脚注 ${number}">${number}</a></sup>`;
    }
  };
  function renderNotes(document) {
    const renderDefinition = document.renderDefinition;
    if (!renderDefinition) return "";
    for (const [label, note] of document.notes) {
      const definition = document.definitions.get(label);
      if (definition) note.body = renderDefinition(definition);
    }
    const items = [];
    for (const { number, body, references } of document.notes.values()) {
      const id = `${document.scope}-${number}`;
      const backlinks = Array.from({ length: references }, (_, index) => {
        const reference = index + 1;
        const label = references === 1 ? `返回脚注 ${number} 的引用` : `返回脚注 ${number} 的第 ${reference} 处引用`;
        return `<a class="markdown-footnote-backref" href="#${id}-ref-${reference}" aria-label="${label}">↩</a>`;
      }).join(" ");
      items.push(`<li id="${id}">${body}<span class="markdown-footnote-backrefs">${backlinks}</span></li>`);
    }
    return `
<section class="markdown-footnotes" aria-label="脚注"><p class="markdown-footnotes-title">脚注</p><ol>${items.join("\n")}</ol></section>
`;
  }
  function parse(parseDocument) {
    const previousDocument = documentNotes;
    const document = { scope: "", definitions: /* @__PURE__ */ new Map(), notes: /* @__PURE__ */ new Map() };
    documentNotes = document;
    try {
      return parseDocument() + renderNotes(document);
    } finally {
      documentNotes = previousDocument;
    }
  }
  var MarkdownFootnotes = Object.freeze({ extensions: [definitionExtension, referenceExtension], parse });

  // src/renderer/reading/markdown-table.ts
  function isEscaped(source, index) {
    let count = 0;
    while (index > 0 && source[--index] === "\\") count++;
    return count % 2 === 1;
  }
  function codeEnd(source, index) {
    const opening = /^`+/.exec(source.slice(index))[0];
    const runs = /`+/g;
    runs.lastIndex = index + opening.length;
    let match;
    while (match = runs.exec(source)) if (match[0].length === opening.length) return match.index + opening.length;
    return -1;
  }
  function splitCells(row, count, formula) {
    const cells = [];
    let cell = "", leadingDelimiter = false, lastDelimiter = -1;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (!isEscaped(row, i)) {
        const math = (ch === "$" || ch === "\\") && formula(row.slice(i));
        if (math && math.raw) {
          cell += math.raw;
          i += math.raw.length - 1;
          continue;
        }
        if (ch === "`") {
          const end = codeEnd(row, i);
          if (end !== -1) {
            cell += row.slice(i, end);
            i = end - 1;
            continue;
          }
        }
      }
      if (ch === "|") {
        if (isEscaped(row, i)) cell = cell.slice(0, -1) + "|";
        else {
          if (!cells.length && !cell.trim()) leadingDelimiter = true;
          lastDelimiter = i;
          cells.push(cell.trim());
          cell = "";
        }
      } else cell += ch;
    }
    cells.push(cell.trim());
    if (leadingDelimiter) cells.shift();
    if (lastDelimiter >= 0 && !row.slice(lastDelimiter + 1).trim()) cells.pop();
    if (count !== void 0) {
      cells.length = Math.min(cells.length, count);
      while (cells.length < count) cells.push("");
    }
    return cells;
  }
  function tokenize(source, tokenizer, formula) {
    const cap = tokenizer.rules.block.table.exec(source);
    if (!cap || !tokenizer.rules.other.tableDelimiter.test(cap[2])) return;
    const headers = splitCells(cap[1], void 0, formula);
    const aligns = cap[2].replace(tokenizer.rules.other.tableAlignChars, "").split("|");
    if (headers.length !== aligns.length) return;
    const align = aligns.map((value) => tokenizer.rules.other.tableAlignRight.test(value) ? "right" : tokenizer.rules.other.tableAlignCenter.test(value) ? "center" : tokenizer.rules.other.tableAlignLeft.test(value) ? "left" : null);
    const cells = (values, header) => values.map((text, index) => ({ text, tokens: tokenizer.lexer.inline(text), header, align: align[index] }));
    let raw = cap[0], body = cap[3] ?? "";
    let offset = 0;
    for (const line of body.split("\n")) {
      if (startsFootnoteDefinition(line)) {
        raw = raw.slice(0, raw.length - body.length + offset);
        body = body.slice(0, offset);
        break;
      }
      offset += line.length + 1;
    }
    const rows = body.trim() ? body.replace(tokenizer.rules.other.tableRowBlankLine, "").split("\n") : [];
    return { type: "table", raw, header: cells(headers, true), align, rows: rows.map((row) => cells(splitCells(row, headers.length, formula), false)) };
  }
  var MarkdownTable = Object.freeze({ tokenize });
  return __toCommonJS(markdown_table_exports);
})();
if (typeof module === 'object' && module.exports) module.exports = __QMXStandalone["MarkdownTable"];
else (typeof window !== 'undefined' ? window : globalThis)["NotebookMarkdownTable"] = __QMXStandalone["MarkdownTable"];
})();
