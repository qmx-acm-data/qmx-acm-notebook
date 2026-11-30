import type { NotebookBridge } from '../../shared/contracts/notebook.js';

type DocumentSource = { title?: unknown; body?: unknown };
export type MarkdownExportButton = (document: DocumentSource) => HTMLButtonElement | null;

function markdownFilename(title: unknown): string {
  const source = typeof title === 'string' ? title : '';
  let stem = source.replace(/[<>:"/\\|?*\p{Cc}\p{Cs}]/gu, '_').trim().replace(/\.md$/i, '').replace(/^[. ]+|[. ]+$/g, '');
  const encoder = new TextEncoder();
  let length = 0, shortened = '';
  for (const character of stem) {
    length += encoder.encode(character).length;
    if (length > 175) break;
    shortened += character;
  }
  stem = shortened.replace(/[. ]+$/g, '') || '拾题文档';
  if (/^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|(?:com|lpt)[1-9¹²³])$/i.test(stem.split('.')[0].trimEnd())) stem = '_' + stem;
  return `${stem}.md`;
}

export function createMarkdownExportButton({ save, toast, errorMessage }: {
  save?: NotebookBridge['exportMarkdown'];
  toast(message: string): void;
  errorMessage(error: unknown): string;
}): MarkdownExportButton {
  let pending = false;
  return ({ title, body }) => {
    if (typeof body !== 'string' || !body.trim()) return null;
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'button secondary markdown-export';
    control.textContent = '导出 Markdown';
    control.addEventListener('click', async () => {
      if (pending) return;
      const filename = markdownFilename(title);
      pending = true;
      control.disabled = true;
      try {
        if (save) {
          if (await save({ filename, body })) toast('Markdown 已导出');
        } else {
          const url = URL.createObjectURL(new Blob([body], { type: 'text/markdown;charset=utf-8' }));
          const link = document.createElement('a');
          link.download = filename;
          link.href = url;
          document.body.append(link);
          try { link.click(); }
          finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
        }
      } catch (error) { toast(`导出失败：${errorMessage(error)}`); }
      finally { pending = false; control.disabled = false; }
    });
    return control;
  };
}
