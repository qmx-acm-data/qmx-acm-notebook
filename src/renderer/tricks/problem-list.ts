import { validateTrickProblems, type TrickProblem } from '../../shared/models/trick.js';

type Scope = 'public' | 'local';

export interface TrickProblemListOptions {
  publicProblems: readonly TrickProblem[];
  localProblems: readonly TrickProblem[];
  canManagePublic: boolean;
  savePublic(problems: TrickProblem[]): Promise<void>;
  saveLocal(problems: TrickProblem[]): Promise<void>;
  renderProblem(problem: TrickProblem, scope: Scope): HTMLElement;
  errorMessage(error: unknown): string;
  preferredScope?: Scope;
  onScopeChange?(scope: Scope): void;
}

const scopes: readonly Scope[] = ['public', 'local'];
const scopeLabels: Record<Scope, string> = { public: '公开题单', local: '本地题单' };
const columns = ['平台', '题号', '算法标签', '题目', '难度', '作者', '更新'];
let nextListId = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(label: string, style: string, run: () => void): HTMLButtonElement {
  const button = el('button', `button ${style}`, label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

function problemFields(problem: TrickProblem, labelPrefix = '') {
  const url = el('input');
  url.type = 'url';
  url.value = problem.url;
  url.placeholder = 'https://…';
  url.autocomplete = 'off';
  url.spellcheck = false;
  const title = el('input');
  title.value = problem.title;
  title.placeholder = '留空则从链接生成';
  const urlLabel = el('label', '', `${labelPrefix}题目链接`);
  const titleLabel = el('label', '', `${labelPrefix}题目名称（可选）`);
  urlLabel.append(url);
  titleLabel.append(title);
  return { url, title, urlLabel, titleLabel };
}

function renderScope(options: TrickProblemListOptions, scope: Scope): HTMLElement {
  const isPublic = scope === 'public';
  const label = scopeLabels[scope];
  let problems = isPublic ? options.publicProblems : options.localProblems;
  const panel = el('div', 'trick-problem-panel');
  panel.setAttribute('role', 'tabpanel');
  const scroll = el('div', 'trick-problem-scroll public-problem-list');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', `${label}列表`);
  const table = el('div');
  table.setAttribute('role', 'table');
  table.setAttribute('aria-label', label);
  const heading = el('div', 'problem-list-columns');
  heading.setAttribute('role', 'row');
  for (const column of columns) {
    const cell = el('span', '', column);
    cell.setAttribute('role', 'columnheader');
    heading.append(cell);
  }
  const rows = el('div');
  rows.setAttribute('role', 'rowgroup');
  table.append(heading, rows);
  scroll.append(table);
  const empty = el('p', 'trick-problem-empty', `暂无${label}`);
  panel.append(scroll, empty);

  function renderRows(): void {
    rows.replaceChildren(...problems.map(problem => {
      const row = options.renderProblem(problem, scope);
      row.setAttribute('role', 'row');
      for (const cell of row.children) cell.setAttribute('role', 'cell');
      return row;
    }));
    empty.hidden = problems.length > 0;
  }
  renderRows();
  if (isPublic && !options.canManagePublic) return panel;

  let draft: TrickProblem[] = [];
  let adding = false;
  let saving = false;
  const actions = el('div', 'trick-problem-actions');
  const startAdd = action('添加题目', 'secondary', () => openEditor(true));
  const startEdit = action('编辑题单', 'secondary', () => openEditor(false));
  actions.append(startAdd, startEdit);
  startEdit.hidden = problems.length === 0;

  const editor = el('fieldset', 'trick-problem-editor');
  editor.hidden = true;
  const legend = el('legend');
  const editRows = el('ol', 'trick-problem-edit-rows');
  const addForm = el('form', 'trick-problem-fields');
  addForm.noValidate = true;
  addForm.setAttribute('aria-label', '添加练习题目');
  const added = problemFields({ url: '', title: '' }, '新');
  added.url.placeholder = '粘贴 HTTP(S) 链接';
  const stageAdd = el('button', 'button secondary', '加入题单');
  stageAdd.type = 'submit';
  addForm.append(added.urlLabel, added.titleLabel, stageAdd);

  const footer = el('div', 'trick-problem-actions');
  const cancel = action('取消', 'secondary', closeEditor);
  const save = action('保存题单', 'primary', () => { void saveDraft(); });
  footer.append(cancel, save);
  editor.append(legend, editRows, addForm, footer);

  const status = el('p', 'trick-problem-status');
  status.setAttribute('role', 'status');
  panel.append(actions, editor, status);

  function showStatus(message = '', kind = ''): void {
    status.dataset.kind = kind;
    status.textContent = message;
  }

  function updateSave(): void {
    const changed = draft.length !== problems.length || draft.some((problem, index) =>
      problem.url.trim() !== problems[index].url || problem.title.trim() !== problems[index].title);
    save.disabled = saving || (!changed && !added.url.value.trim() && !added.title.value.trim());
  }

  function renderDraft(): void {
    editRows.replaceChildren();
    // Adding to an existing list only exposes the new entries in this draft.
    const start = adding ? problems.length : 0;
    for (let index = start; index < draft.length; index += 1) {
      const problem = draft[index];
      const row = el('li', 'trick-problem-fields');
      const fields = problemFields(problem, `第 ${index + 1} 题的`);
      fields.url.addEventListener('input', () => { problem.url = fields.url.value; updateSave(); });
      fields.title.addEventListener('input', () => { problem.title = fields.title.value; updateSave(); });
      const remove = action('移除', 'danger', () => {
        draft.splice(index, 1);
        renderDraft();
        const nextRow = editRows.children[Math.min(index, draft.length - 1) - start];
        (nextRow?.querySelector('button') ?? added.url).focus();
      });
      remove.setAttribute('aria-label', `移除第 ${index + 1} 题`);
      row.append(fields.urlLabel, fields.titleLabel, remove);
      editRows.append(row);
    }
    updateSave();
  }

  function openEditor(addOnly: boolean): void {
    adding = addOnly;
    draft = problems.map(problem => ({ ...problem }));
    legend.textContent = addOnly ? `添加到${label}` : `编辑${label}`;
    addForm.reset();
    showStatus();
    renderDraft();
    actions.hidden = true;
    editor.hidden = false;
    (editRows.querySelector('input') ?? added.url).focus();
  }

  function closeEditor(): void {
    if (saving) return;
    const active = document.activeElement;
    editor.hidden = true;
    actions.hidden = false;
    startEdit.hidden = problems.length === 0;
    showStatus();
    if (panel.isConnected && !panel.hidden && (active === document.body || editor.contains(active))) {
      (adding || startEdit.hidden ? startAdd : startEdit).focus({ preventScroll: true });
    }
  }

  function withNewProblem(): TrickProblem[] {
    return [...draft, { url: added.url.value, title: added.title.value }];
  }

  addForm.addEventListener('input', updateSave);
  addForm.addEventListener('submit', event => {
    event.preventDefault();
    if (saving) return;
    try {
      const validated = validateTrickProblems(withNewProblem());
      const newProblem = validated[draft.length];
      draft.push(newProblem);
      addForm.reset();
      renderDraft();
      showStatus('已加入待保存题单。');
      added.url.focus();
    } catch (error) {
      showStatus(options.errorMessage(error), 'error');
    }
  });

  async function saveDraft(): Promise<void> {
    if (saving || save.disabled) return;
    let next: TrickProblem[];
    try {
      next = validateTrickProblems(added.url.value.trim() || added.title.value.trim() ? withNewProblem() : draft);
    } catch (error) {
      showStatus(options.errorMessage(error), 'error');
      return;
    }
    saving = true;
    editor.disabled = true;
    editor.setAttribute('aria-busy', 'true');
    showStatus('正在保存题单…');
    try {
      if (isPublic) await options.savePublic(next);
      else await options.saveLocal(next);
    } catch (error) {
      showStatus(`保存失败：${options.errorMessage(error)}`, 'error');
      return;
    } finally {
      saving = false;
      editor.disabled = false;
      editor.removeAttribute('aria-busy');
    }
    problems = next;
    renderRows();
    closeEditor();
    showStatus('题单已保存。');
  }

  return panel;
}

export function renderTrickProblemList(options: TrickProblemListOptions): HTMLElement {
  const id = `trick-problem-list-${++nextListId}`;
  const section = el('section', 'trick-problem-list');
  const title = el('h2', '', '练习题单');
  title.id = `${id}-heading`;
  section.setAttribute('aria-labelledby', title.id);
  const tablist = el('div', 'tricks-view-controls trick-problem-tabs');
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', '练习题单范围');
  const panels = { public: renderScope(options, 'public'), local: renderScope(options, 'local') };
  const tabs = {
    public: action(scopeLabels.public, 'trick-problem-tab', () => select('public')),
    local: action(scopeLabels.local, 'trick-problem-tab', () => select('local'))
  };
  let activeScope = options.preferredScope ?? 'public';

  function updateTabs(): void {
    for (const scope of scopes) {
      const selected = scope === activeScope;
      tabs[scope].setAttribute('aria-selected', String(selected));
      tabs[scope].tabIndex = selected ? 0 : -1;
      panels[scope].hidden = !selected;
    }
  }

  function select(scope: Scope): void {
    if (activeScope === scope) return;
    activeScope = scope;
    updateTabs();
    options.onScopeChange?.(scope);
  }

  for (const scope of scopes) {
    const tab = tabs[scope];
    const panel = panels[scope];
    tab.id = `${id}-${scope}-tab`;
    panel.id = `${id}-${scope}-panel`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('keydown', event => {
      let target: Scope;
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight': target = scope === 'public' ? 'local' : 'public'; break;
        case 'Home': target = 'public'; break;
        case 'End': target = 'local'; break;
        default: return;
      }
      event.preventDefault();
      select(target);
      tabs[target].focus();
    });
    tablist.append(tab);
  }
  updateTabs();
  section.append(title, tablist, panels.public, panels.local);
  return section;
}
