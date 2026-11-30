import type { Token, TokenizerAndRendererExtension } from 'marked';

export const markdownHighlight: TokenizerAndRendererExtension = {
  name: 'notebookHighlight',
  level: 'inline',
  start(source) { return /(?<![=\\])==(?=[^=\s])/.exec(source)?.index; },
  tokenizer(source) {
    const match = /^==(?=[^=\s])((?:\\[^\r\n]|[^\\=\r\n]|=(?!=))*?)(?<![\s=])==(?!=)/.exec(source);
    if (!match || !match[1]) return;
    return { type: 'notebookHighlight', raw: match[0], tokens: this.lexer.inlineTokens(match[1]) };
  },
  renderer(token) { return `<mark>${this.parser.parseInline(token.tokens as Token[])}</mark>`; },
};
