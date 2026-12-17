/* Public platform profiles are independent of the GitHub account and stay on this device. */
type PlatformsUIBridge = import('../../../types/platforms-ui').PlatformsUIBridge;
type PlatformsUIOptions = import('../../../types/platforms-ui').PlatformsUIOptions;
type PlatformsUIApi = import('../../../types/platforms-ui').PlatformsUIApi;
type PlatformMutation = import('../../../types/platforms-ui').PlatformMutation;
type PlatformRawMapping = import('../../../types/platforms-ui').PlatformRawMapping;
type PlatformEntryAccess = import('../../../types/platforms-ui').PlatformEntryAccess;
type PlatformDataAccess = import('../../../types/platforms-ui').PlatformDataAccess;
type PlatformContestAccess = import('../../../types/platforms-ui').PlatformContestAccess;
type PlatformScopedContest = import('../../../types/platforms-ui').PlatformScopedContest;
type PlatformActivityAccess = import('../../../types/platforms-ui').PlatformActivityAccess;
type PlatformErrorAccess = import('../../../types/platforms-ui').PlatformErrorAccess;
type PlatformMetadata = import('../../../types/platforms-ui').PlatformMetadata;
type PlatformTooltipLine = import('../../../types/platforms-ui').PlatformTooltipLine;
type PlatformTooltipTarget = import('../../../types/platforms-ui').PlatformTooltipTarget;
type PlatformsWindowAccess = import('../../../types/platforms-ui').PlatformsWindowAccess;
const platforms: PlatformMetadata[] = [
  { code: 'CF', name: 'Codeforces', example: 'https://codeforces.com/profile/tourist', hosts: ['codeforces.com', 'www.codeforces.com'], profile: /^\/profile\/[^/]+\/?$/ },
  { code: 'AT', name: 'AtCoder', example: 'https://atcoder.jp/users/tourist', hosts: ['atcoder.jp', 'www.atcoder.jp'], profile: /^\/users\/[^/]+\/?$/ },
  { code: 'LG', name: '洛谷', example: 'https://www.luogu.com.cn/user/1', hosts: ['luogu.com.cn', 'www.luogu.com.cn', 'luogu.com', 'www.luogu.com'], profile: /^\/user\/\d+\/?$/ },
  { code: 'NC', name: '牛客', example: 'https://ac.nowcoder.com/acm/contest/profile/1', hosts: ['ac.nowcoder.com', 'www.nowcoder.com', 'nowcoder.com'], profile: /^\/(?:profile|users|acm\/contest\/profile)\/\d+\/?$/ },
  { code: 'LC', name: 'LeetCode', example: 'https://leetcode.cn/u/leetcode/', hosts: ['leetcode.cn', 'www.leetcode.cn', 'leetcode.com', 'www.leetcode.com'], profile: /^\/u\/[^/]+\/?$/ }
];
const pending = new Set<string>();
const localErrors = new Map<string, string>();
let state: PlatformRawMapping = {};
let selected = 'ALL';
let expanded = false;
let activityPeriod = 'recent';
let bridge: PlatformsUIBridge | undefined;
let onSettings: PlatformsUIOptions['onSettings'];
let modalCode: string | null = null;
let dialog: HTMLDialogElement;
let input: HTMLInputElement;
let modalError: HTMLParagraphElement;
let saveButton: HTMLButtonElement;
let unlinkButton: HTMLButtonElement;
let closeButton: HTMLButtonElement;
let cancelButton: HTMLButtonElement;
let floatingTip: HTMLDivElement;
let tipTarget: PlatformTooltipTarget | null;

function dismissTip() {
  if (!floatingTip) return;
  floatingTip.hidden = true;
  if (tipTarget) tipTarget.removeAttribute('aria-describedby');
  tipTarget = null;
}
function ensureTip() {
  if (floatingTip) return;
  floatingTip = element('div', 'platform-floating-tooltip');
  floatingTip.id = 'platform-floating-tooltip';
  floatingTip.setAttribute('role', 'tooltip');
  floatingTip.hidden = true;
  document.body.append(floatingTip);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') dismissTip(); });
  document.addEventListener('scroll', dismissTip, true);
  window.addEventListener('resize', dismissTip);
  window.addEventListener('blur', dismissTip);
  document.addEventListener('pointerdown', event => {
    if (tipTarget && !tipTarget.contains(event.target as Node | null)) dismissTip();
  });
}
function showTip(target: PlatformTooltipTarget, lines: PlatformTooltipLine[]) {
  ensureTip();
  dismissTip();
  tipTarget = target;
  floatingTip.replaceChildren(...lines.map((line, index) => element(line.bold ? 'strong' : 'div', `platform-tooltip-line${index === 0 ? ' platform-tooltip-first' : ''}`, line.text)));
  target.setAttribute('aria-describedby', floatingTip.id);
  floatingTip.hidden = false;
  const viewport = window.visualViewport;
  const leftEdge = viewport?.offsetLeft || 0;
  const topEdge = viewport?.offsetTop || 0;
  const width = viewport?.width || window.innerWidth;
  const height = viewport?.height || window.innerHeight;
  const margin = 8;
  floatingTip.style.maxWidth = `${Math.max(0, width - margin * 2)}px`;
  floatingTip.style.maxHeight = `${Math.max(0, height - margin * 2)}px`;
  const anchor = target.getBoundingClientRect();
  const rect = floatingTip.getBoundingClientRect();
  const left = Math.max(leftEdge + margin, Math.min(anchor.left + anchor.width / 2 - rect.width / 2, leftEdge + width - margin - rect.width));
  const below = anchor.bottom + margin;
  const top = Math.max(topEdge + margin, Math.min(below + rect.height <= topEdge + height - margin ? below : anchor.top - margin - rect.height, topEdge + height - margin - rect.height));
  floatingTip.style.left = `${left}px`;
  floatingTip.style.top = `${top}px`;
}
function attachTip(target: PlatformTooltipTarget, lines: PlatformTooltipLine[]) {
  const reveal = () => showTip(target, lines);
  target.removeAttribute('title');
  target.setAttribute('aria-label', lines.map(line => line.text).join('，'));
  if (!target.matches('a,button,[tabindex]')) target.tabIndex = 0;
  target.addEventListener('mouseenter', reveal);
  target.addEventListener('focus', reveal);
  target.addEventListener('focusin', reveal);
  target.addEventListener('click', reveal);
  target.addEventListener('mouseleave', () => { if (tipTarget === target) dismissTip(); });
  target.addEventListener('blur', () => { if (tipTarget === target) dismissTip(); });
  target.addEventListener('focusout', event => { if (!target.contains((event as FocusEvent).relatedTarget as Node | null) && tipTarget === target) dismissTip(); });
}

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className?: string, text?: unknown): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}
function button(text: unknown, className: string, action: (event: MouseEvent) => void): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function metadata(code: string) { return platforms.find(platform => platform.code === code); }
function entry(code: string): PlatformEntryAccess { return (state[code] || {}) as PlatformEntryAccess; }
function bound(code: string) { return Boolean(entry(code).binding); }
function username(code: string) {
  const value = entry(code);
  return String(value.binding?.username || value.data?.username || value.binding?.id || '未知用户');
}
function number(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('zh-CN') : '暂无数据'; }
function time(value: unknown) {
  if (!value) return '尚未刷新';
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? '时间未知' : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function errorText(error: unknown) {
  const text = typeof error === 'string' ? error : (error as PlatformErrorAccess | null | undefined)?.message;
  return String(text || '操作失败，请稍后重试。');
}
function safeURL(value: unknown, code: string, profileOnly = false) {
  try {
    const url = new URL(value as string);
    const platform = metadata(code);
    if (!platform || url.protocol !== 'https:' || url.username || url.password || url.port || !platform.hosts.includes(url.hostname)) return null;
    if (profileOnly && !platform.profile.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}
function external(text: unknown, url: unknown, code: string, className: string) {
  const safe = safeURL(url, code);
  if (!safe || typeof bridge?.openExternal !== 'function') return element('span', className, text);
  const link = element('a', className, text);
  link.href = safe;
  link.addEventListener('click', async event => {
    event.preventDefault();
    try { await bridge!.openExternal!(safe); }
    catch (error) { localErrors.set(code, errorText(error)); draw(); }
  });
  return link;
}
function metric(label: string, value: unknown, key: string) {
  const node = element('div', 'platform-metric');
  const strong = element('strong', '', number(value));
  strong.dataset.metric = key;
  if (typeof value !== 'number' || !Number.isFinite(value)) strong.className = 'platform-unknown';
  node.append(strong, element('span', '', label));
  return node;
}
function known(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function scope() { return selected === 'ALL' ? platforms : platforms.filter(platform => platform.code === selected); }
function coverage(count: number, total: number) { return `${count}/${total} 平台有数据`; }
function dateLabel(value: unknown) {
  const date = new Date(value as string);
  return value && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '日期未知';
}
function ratingChange(contest: PlatformContestAccess) {
  const delta = known(contest.delta) ? `${contest.delta > 0 ? '+' : ''}${contest.delta}` : null;
  if (known(contest.rating) && delta !== null) return `Rating ${contest.rating - (contest.delta as number)} → ${contest.rating}（${delta}）`;
  if (known(contest.rating)) return `Rating ${contest.rating}`;
  return delta !== null ? `Rating 变化 ${delta}` : null;
}
function contestScore(contest: PlatformContestAccess) {
  const solved = contest.solvedCount;
  const total = contest.problemCount;
  return Number.isSafeInteger(solved) && Number.isSafeInteger(total) && (solved as number) >= 0 && (total as number) >= 0 && (solved as number) <= (total as number) ? `${solved}/${total}` : null;
}
function contestLines(contest: PlatformContestAccess) {
  const lines: PlatformTooltipLine[] = [{ text: String(contest.name || '未命名比赛'), bold: true }];
  const change = ratingChange(contest);
  const score = contestScore(contest);
  if (change) lines.push({ text: change });
  if (score) lines.push({ text: score });
  return lines;
}
function contestDetails(contest: PlatformContestAccess) {
  const parts = [dateLabel(contest.date)];
  if (contest.rank !== null && contest.rank !== undefined && contest.rank !== '') parts.push(`排名 ${contest.rank}`);
  const change = ratingChange(contest);
  const score = contestScore(contest);
  if (change) parts.push(change);
  if (score) parts.push(score);
  return parts.join(' · ');
}
function recentContests(targets = platforms): PlatformScopedContest[] {
  return targets.filter(({ code }) => bound(code)).flatMap(({ code }) => {
    const contests = entry(code).data?.contests;
    return (Array.isArray(contests) ? contests as PlatformContestAccess[] : []).map(contest => ({ ...contest, code }));
  }).sort((a, b) => (Date.parse(b.date as string) || 0) - (Date.parse(a.date as string) || 0));
}
function drawSummary(panel: HTMLElement, contests: PlatformScopedContest[]) {
  const metrics = element('div', 'platform-metrics');
  for (const [field, label, key] of [['solvedCount', '总解题', 'solved'], ['submissionCount', '总提交', 'submissions']]) {
    const values = scope().filter(({ code }) => bound(code) && known(entry(code).data?.[field]));
    const total = values.length ? values.reduce((sum, { code }) => sum + (entry(code).data![field] as number), 0) : null;
    const node = metric(selected === 'ALL' ? `${label} · 已知合计` : label, total, key);
    node.append(element('small', 'platform-coverage', coverage(values.length, scope().length)));
    metrics.append(node);
  }
  const latest = element('div', 'platform-metric platform-latest');
  latest.append(element('span', '', '最近比赛'));
  if (contests.length) {
    const contest = contests[0];
    latest.append(external(contest.name || '未命名比赛', contest.url, contest.code, 'platform-latest-name'));
    latest.append(element('small', 'platform-coverage', `${contest.code} · ${dateLabel(contest.date)}`));
    const supplement = [ratingChange(contest), contestScore(contest)].filter(Boolean);
    if (supplement.length) latest.append(element('small', 'platform-latest-result', supplement.join(' · ')));
    attachTip(latest, contestLines(contest));
  } else latest.append(element('strong', 'platform-unknown', '暂无数据'));
  const covered = scope().filter(({ code }) => bound(code) && Array.isArray(entry(code).data?.contests)).length;
  latest.append(element('small', 'platform-coverage', coverage(covered, scope().length)));
  metrics.append(latest);
  panel.append(metrics);
  panel.append(element('p', 'platform-sum-note', '解题数为各平台已解题数相加，同一道题跨平台不去重；未知数据不计为 0。'));
}
function svgElement<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attributes: Record<string, unknown> = {}, text?: unknown): SVGElementTagNameMap[Tag] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text !== undefined) node.textContent = String(text);
  return node;
}
const ratingScales = {
  CF: { name: 'Codeforces', thresholds: [1200, 1400, 1600, 1900, 2100, 2300, 2400] },
  AT: { name: 'AtCoder', thresholds: [400, 800, 1200, 1600, 2000, 2400, 2800] }
};
type RatingPlatform = keyof typeof ratingScales;

function validRating(value: unknown): value is number {
  return known(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}
function ratingTier(thresholds: number[], rating: number) {
  return thresholds.filter(threshold => rating >= threshold).length;
}
function ratingHistory(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const contest = value as PlatformContestAccess;
    const date = typeof contest.date === 'string' ? Date.parse(contest.date) : NaN;
    if (!validRating(contest.rating) || !Number.isFinite(date)) return [];
    return [{ contest, rating: contest.rating, date }];
  }).sort((a, b) => a.date - b.date);
}
function ratingReading(label: string, value: number | null, className: string, thresholds: number[]) {
  const reading = element('span', `platform-rating-reading ${className}`);
  const score = element('strong', 'platform-rating-value', number(value));
  if (value !== null) score.dataset.ratingTier = String(ratingTier(thresholds, value));
  reading.append(element('span', '', label), score);
  return reading;
}
function drawRatingChart(code: RatingPlatform) {
  const { name, thresholds } = ratingScales[code];
  const data = bound(code) ? entry(code).data : undefined;
  const points = ratingHistory(data?.ratingHistory);
  const latest = points.at(-1);
  const current = validRating(data?.rating) ? data.rating : latest?.rating ?? null;
  const profilePeak = data?.maxRating;
  let peak = validRating(profilePeak) ? profilePeak : null;
  let low = Math.min(current ?? Infinity, peak ?? Infinity);
  let high = Math.max(current ?? 0, peak ?? 0);
  for (const { rating } of points) {
    peak = Math.max(peak ?? rating, rating);
    low = Math.min(low, rating);
    high = Math.max(high, rating);
  }
  const figure = element('figure', 'platform-rating-chart');
  figure.dataset.platform = code;
  const caption = element('figcaption');
  caption.append(element('strong', '', `${name} Rating`), element('span', 'platform-coverage', '独立刻度'));
  figure.append(caption);
  if (data) {
    const readings = element('div', 'platform-rating-readings');
    readings.append(ratingReading('当前', current, 'platform-rating-current', thresholds), ratingReading('历史最高', peak, 'platform-rating-peak', thresholds));
    figure.append(readings);
  }
  if (!latest) {
    figure.append(element('p', 'platform-chart-empty', '暂无 Rating 历史数据'));
    return figure;
  }
  const padding = Math.max(50, Math.ceil((high - low) * .12));
  const min = Math.max(0, low - padding);
  const max = Math.max(min + 100, high + padding);
  const start = points[0].date;
  const left = 45;
  const right = 548;
  const bottom = 177;
  const x = (date: number) => start === latest.date ? (left + right) / 2 : left + (date - start) / (latest.date - start) * (right - left);
  const y = (rating: number) => bottom - (rating - min) / (max - min) * 160;
  const svg = svgElement('svg', { viewBox: '0 0 560 215', role: 'group', 'aria-label': `${name} Rating 历史，独立刻度 ${Math.round(min)} 至 ${Math.round(max)}` });
  const boundaries = [min, ...thresholds.filter(threshold => threshold > min && threshold < max), max];
  boundaries.slice(0, -1).forEach((lower, index) => {
    const upper = boundaries[index + 1];
    svg.append(svgElement('rect', { x: left, y: y(upper), width: right - left, height: y(lower) - y(upper), class: 'platform-chart-band', 'data-rating-tier': ratingTier(thresholds, lower), 'aria-hidden': 'true' }));
  });
  // Boundaries can fall close together (notably 2300/2400 on Codeforces).
  // Draw all grid lines and leave space between the displayed axis labels.
  let lastLabelY = -Infinity;
  for (const value of boundaries.slice().reverse()) {
    const pos = y(value);
    const grid = svgElement('line', { x1: left, y1: pos, x2: right, y2: pos, class: 'platform-chart-grid', 'aria-hidden': 'true' });
    if (thresholds.includes(value)) grid.dataset.ratingThreshold = String(value);
    svg.append(grid);
    if (pos - lastLabelY < 15 || (value !== min && y(min) - pos < 15)) continue;
    svg.append(svgElement('text', { x: left - 6, y: pos + 5, 'text-anchor': 'end', class: 'platform-chart-axis' }, Math.round(value)));
    lastLabelY = pos;
  }
  if (start === latest.date) {
    svg.append(svgElement('text', { x: x(start), y: 205, 'text-anchor': 'middle', class: 'platform-chart-axis platform-chart-date' }, dateLabel(latest.contest.date)));
  } else {
    svg.append(svgElement('text', { x: left, y: 205, class: 'platform-chart-axis platform-chart-date' }, dateLabel(points[0].contest.date)));
    svg.append(svgElement('text', { x: right, y: 205, 'text-anchor': 'end', class: 'platform-chart-axis platform-chart-date' }, dateLabel(latest.contest.date)));
  }
  // A profile reading without a corresponding last contest has a level, not a date.
  if (current !== null && current !== latest.rating && current !== peak) {
    svg.append(svgElement('line', { x1: left, y1: y(current), x2: right, y2: y(current), class: 'platform-chart-current-guide', 'data-rating-tier': ratingTier(thresholds, current), 'aria-hidden': 'true' }));
  }
  if (peak !== null) {
    svg.append(svgElement('line', { x1: left, y1: y(peak), x2: right, y2: y(peak), class: 'platform-chart-peak-guide', 'aria-hidden': 'true' }));
  }
  svg.append(svgElement('polyline', { points: points.map(point => `${x(point.date)},${y(point.rating)}`).join(' '), class: 'platform-chart-line', fill: 'none' }));
  // One halo marks the first dated contest at the overall peak, when that value appears in history.
  const peakPoint = points.find(point => point.rating === peak);
  if (peakPoint) {
    svg.append(svgElement('circle', { cx: x(peakPoint.date), cy: y(peakPoint.rating), r: 9, class: 'platform-chart-peak-marker', 'aria-hidden': 'true' }));
  }
  points.forEach((point, index) => {
    const dot = svgElement('circle', { cx: x(point.date), cy: y(point.rating), r: point === latest && current === point.rating ? 6 : 4.5, tabindex: '0', class: 'platform-chart-point', 'data-index': index, 'data-rating-tier': ratingTier(thresholds, point.rating) });
    attachTip(dot, contestLines(point.contest));
    svg.append(dot);
  });
  figure.append(svg);
  return figure;
}
function dayKey(date: Date) { return date.toISOString().slice(0, 10); }
function activityRange() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  if (activityPeriod === 'recent') { start.setUTCFullYear(start.getUTCFullYear() - 1); start.setUTCDate(start.getUTCDate() + 1); }
  else { start.setUTCFullYear(Number(activityPeriod), 0, 1); end.setUTCFullYear(Number(activityPeriod), 11, 31); }
  return { start, end, year: Number(today.slice(0, 4)) };
}
function activityData(code: string) {
  const activity = (bound(code) ? entry(code).data?.activity : null) as PlatformActivityAccess | null | undefined;
  return activity && activity.days && typeof activity.days === 'object' && !Array.isArray(activity.days) ? activity : null;
}
function activityCount(activity: PlatformActivityAccess | null | undefined, key: string): number | null {
  if (!activity) return null;
  if (Object.prototype.hasOwnProperty.call(activity.days, key) && known(activity.days[key]) && (activity.days[key] as number) >= 0) return activity.days[key] as number;
  if (activity.complete === true) return 0;
  if (activity.rangeComplete === true && /^\d{4}-\d{2}-\d{2}$/.test(activity.startDate as string) && /^\d{4}-\d{2}-\d{2}$/.test(activity.endDate as string) && key >= (activity.startDate as string) && key <= (activity.endDate as string)) return 0;
  return null;
}
function drawActivity(panel: HTMLElement) {
  const section = element('section', 'platform-activity');
  const heading = element('div', 'platform-subheading');
  heading.append(element('h3', '', '每日解题'));
  const range = activityRange();
  const label = element('label', 'platform-period-label', '时间范围');
  const select = element('select', 'platform-select');
  select.id = 'platform-activity-period';
  select.setAttribute('aria-label', '每日解题时间范围');
  for (const [value, title] of [['recent', '最近一年'], [String(range.year - 1), `${range.year - 1} 年`]]) {
    const option = element('option', '', title); option.value = value; select.append(option);
  }
  select.value = activityPeriod;
  select.addEventListener('change', () => { activityPeriod = select.value; updateScope(); });
  label.append(select); heading.append(label); section.append(heading);
  const available = scope().filter(({ code }) => {
    const activity = activityData(code);
    return activity && (activity.complete === true || activity.rangeComplete === true || Object.values(activity.days).some(value => known(value) && value >= 0));
  });
  const complete = available.filter(({ code }) => activityData(code)!.complete === true);
  const coverageText = `日历覆盖 ${available.length}/${scope().length} 平台 · 完整历史 ${complete.length}/${scope().length} 平台`;
  section.append(element('p', 'platform-activity-note', `${coverageText} · Asia/Shanghai`));
  section.append(element('p', 'platform-activity-note', 'CF / AT / 牛客按每题首次 AC 计数；洛谷采用官方每日通过题数。各平台统计口径见数据说明。'));
  const incomplete = scope().filter(({ code }) => !activityData(code) || activityData(code)!.complete !== true);
  if (incomplete.length) section.append(element('p', 'platform-activity-note', `覆盖不完整：${incomplete.map(({ code }) => code).join('、')}；仅汇总已提供日期与已确认完整区间，缺失数据不视为 0。`));
  for (const { code } of available) {
    const activity = activityData(code)!;
    if (activity.rangeComplete === true && activity.startDate && activity.endDate) section.append(element('p', 'platform-activity-note', `${code} 完整区间：${activity.startDate} 至 ${activity.endDate}`));
  }
  if (!available.length) {
    section.append(element('p', 'platform-chart-empty', '暂无每日解题数据，旧缓存或平台未提供日历。刷新后仍不可用时请查看数据说明。'));
    panel.append(section); return;
  }
  const scroll = element('div', 'platform-heatmap-scroll');
  const months = element('div', 'platform-heatmap-months');
  const grid = element('div', 'platform-heatmap-grid');
  grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', '每日解题数日历，方向键移动，悬停或聚焦查看详情');
  const day = new Date(range.start);
  const offset = (day.getUTCDay() + 6) % 7;
  for (let index = 0; index < offset; index++) { const spacer = element('span', 'platform-heatmap-spacer'); spacer.setAttribute('aria-hidden', 'true'); grid.append(spacer); }
  let index = offset;
  let lastMonth = -1;
  let total = 0;
  while (day <= range.end) {
    const key = dayKey(day);
    const counts = scope().map(({ code }) => ({ code, count: activityCount(activityData(code), key) }));
    const knownCounts = counts.filter(item => item.count !== null);
    const count = knownCounts.reduce((sum, item) => sum + item.count!, 0);
    total += count;
    const partial = knownCounts.length < scope().length;
    const lines = [{ text: key }, { text: knownCounts.length ? `总通过：${number(count)}道${partial ? '（已知）' : ''}` : '暂无数据' }];
    const cell = button('', 'platform-heatmap-day', () => {});
    const level = !knownCounts.length || (partial && count === 0) ? 'unknown' : String(count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4);
    cell.dataset.date = key; cell.dataset.level = level; cell.dataset.count = knownCounts.length ? String(count) : ''; cell.dataset.partial = String(partial);
    cell.tabIndex = key === dayKey(range.end) ? 0 : -1;
    attachTip(cell, lines);
    cell.addEventListener('keydown', event => {
      const move = ({ ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[event.key];
      const cells = [...grid.querySelectorAll<HTMLButtonElement>('.platform-heatmap-day')];
      let target = cells.indexOf(cell) + move;
      if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = cells.length - 1;
      else if (move === undefined) return;
      event.preventDefault(); target = Math.max(0, Math.min(cells.length - 1, target));
      cells.forEach(node => { node.tabIndex = -1; }); cells[target].tabIndex = 0; cells[target].focus();
    });
    grid.append(cell);
    if (day.getUTCMonth() !== lastMonth) {
      const month = element('span', '', `${day.getUTCMonth() + 1}月`);
      month.dataset.week = String(Math.floor(index / 7));
      months.append(month); lastMonth = day.getUTCMonth();
    }
    index++; day.setUTCDate(day.getUTCDate() + 1);
  }
  const weeks = Math.ceil(index / 7);
  const monthLabels = new Map([...months.children].map(node => [Number((node as HTMLElement).dataset.week), node.textContent]));
  months.replaceChildren(...Array.from({ length: weeks }, (_, week) => element('span', '', monthLabels.get(week) || '')));
  // Grid column counts use classes, keeping this module compatible with the page CSP.
  scroll.classList.add(`platform-heatmap-weeks-${weeks}`);
  const weekdays = element('div', 'platform-heatmap-weekdays');
  for (const text of ['一', '', '三', '', '五', '', '日']) weekdays.append(element('span', '', text));
  const calendar = element('div', 'platform-heatmap-calendar'); calendar.append(weekdays, grid);
  scroll.append(months, calendar);
  const legend = element('div', 'platform-heatmap-legend');
  legend.append(element('span', '', `本范围已知合计 ${number(total)} 题`), element('span', '', '少'));
  for (const level of ['0', '1', '2', '3', '4', 'unknown']) {
    const swatch = element('span', 'platform-heatmap-swatch'); swatch.dataset.level = level;
    swatch.title = level === 'unknown' ? '数据缺失或覆盖不完整' : `强度 ${level}`; legend.append(swatch);
  }
  legend.append(element('span', '', '多 / 未知'));
  section.append(scroll, legend); panel.append(section);
}
function syncRefresh() {
  const refresh = document.getElementById('platform-refresh-all') as HTMLButtonElement | null;
  if (!refresh) return;
  const targets = scope().filter(({ code }) => bound(code));
  const busy = targets.some(({ code }) => pending.has(code));
  refresh.textContent = busy ? '刷新中…' : selected === 'ALL' ? '刷新全部' : '刷新平台';
  refresh.disabled = busy || !targets.length || typeof bridge?.refreshPlatform !== 'function';
}
function updateScope() {
  dismissTip();
  const panel = document.querySelector<HTMLElement>('#platform-overview .platform-dashboard');
  if (!panel) return;
  panel.dataset.platform = selected;
  const summary = panel.querySelector<HTMLElement>('.platform-summary');
  if (summary) { summary.replaceChildren(); drawSummary(summary, recentContests(scope())); }
  const activity = panel.querySelector('.platform-activity');
  if (activity) {
    const holder = element('div'); drawActivity(holder); activity.replaceWith(...holder.childNodes);
  }
  syncRefresh();
}
function drawOverview() {
  dismissTip();
  const root = document.getElementById('platform-overview');
  if (!root) return;
  const panel = element('article', `platform-dashboard${expanded ? ' is-expanded' : ''}`);
  panel.dataset.platform = selected;
  const heading = element('div', 'platform-section-heading');
  const copy = element('div');
  const title = element('h2', '', '做题与比赛总览'); title.id = 'platform-overview-title';
  copy.append(title, element('p', '', '公开主页数据 · 仅保存在本机 · 独立于 GitHub 账户'));
  const actions = element('div', 'platform-dashboard-actions');
  const select = element('select', 'platform-select'); select.id = 'platform-select'; select.setAttribute('aria-label', '选择统计平台');
  for (const platform of [{ code: 'ALL', name: '全部平台 · 汇总' }, ...platforms]) {
    const option = element('option', '', platform.code === 'ALL' ? platform.name : `${platform.code} · ${platform.name}`); option.value = platform.code; select.append(option);
  }
  select.value = selected;
  select.addEventListener('change', () => { selected = select.value; updateScope(); });
  const targets = platforms.filter(({ code }) => bound(code));
  const refreshTargets = scope().filter(({ code }) => bound(code));
  const busy = refreshTargets.some(({ code }) => pending.has(code));
  const refresh = button(busy ? '刷新中…' : selected === 'ALL' ? '刷新全部' : '刷新平台', 'platform-button', () => selected === 'ALL' ? refreshAll() : refreshPlatform(selected));
  refresh.id = 'platform-refresh-all'; refresh.disabled = busy || !refreshTargets.length || typeof bridge?.refreshPlatform !== 'function';
  const settings = button('账号设置', 'platform-button', () => { if (typeof onSettings === 'function') onSettings(); });
  settings.id = 'platform-settings'; settings.disabled = typeof onSettings !== 'function';
  const toggle = button(expanded ? '收起统计' : '展开统计', 'platform-button', () => { expanded = !expanded; drawOverview(); document.getElementById('platform-expand')?.focus(); });
  toggle.id = 'platform-expand'; toggle.setAttribute('aria-expanded', String(expanded));
  actions.append(select, refresh, settings, toggle); heading.append(copy, actions); panel.append(heading);
  if (!targets.length) {
    const empty = element('div', 'platform-dashboard-empty');
    empty.append(element('strong', '', selected === 'ALL' ? '尚未绑定平台账号' : `${metadata(selected)!.name} 尚未绑定账号`), element('p', '', '在账号设置中添加公开主页，查看真实的解题、比赛和每日进展。'));
    const go = button('去设置绑定', 'platform-button', () => { if (typeof onSettings === 'function') onSettings(); }); go.disabled = typeof onSettings !== 'function';
    empty.append(go); panel.append(empty);
  } else {
    const accounts = element('div', 'platform-account-strip');
    for (const { code } of targets) accounts.append(external(`${code} · ${username(code)}`, entry(code).data?.profileUrl || entry(code).binding!.url, code, 'platform-username'));
    panel.append(accounts);
    const contests = recentContests();
    const summary = element('div', 'platform-summary'); drawSummary(summary, recentContests(scope())); panel.append(summary);
    const charts = element('div', 'platform-rating-charts');
    for (const code of ['CF', 'AT'] as const) charts.append(drawRatingChart(code));
    if (charts.childElementCount) panel.append(charts);
    drawActivity(panel);
    const recent = element('section', 'platform-recent'); recent.append(element('h3', '', '最近比赛记录'));
    if (!contests.length) recent.append(element('p', 'platform-chart-empty', '暂无比赛数据'));
    for (const contest of contests.slice(0, expanded ? 8 : 3)) {
      const row = element('div', 'platform-contest');
      row.append(element('span', 'platform-contest-platform', contest.code), external(String(contest.name || '未命名比赛'), contest.url, contest.code, 'platform-contest-name'), element('span', 'platform-contest-details', contestDetails(contest)));
      attachTip(row, contestLines(contest)); recent.append(row);
    }
    panel.append(recent);
    const notes = element('details', 'platform-source-details'); notes.append(element('summary', '', '数据来源与覆盖说明'));
    for (const { code } of targets) {
      const value = entry(code); const data: PlatformDataAccess = value.data || {};
      notes.append(element('p', 'platform-source-note', `${metadata(code)!.name}：${data.sourceNote || '数据来自平台公开页面；不可获取的字段显示暂无数据。'}`));
      if ((data.activity as PlatformActivityAccess | null | undefined)?.note) notes.append(element('p', 'platform-source-note', `${code} 每日解题：${(data.activity as PlatformActivityAccess).note}`));
      notes.append(element('p', 'platform-updated', `${code} 上次成功刷新：${time(value.updatedAt)}`));
      const error = localErrors.get(code) || value.error;
      if (error) {
        const failure = element('p', 'platform-error', `${code}：${value.data ? '保留上次数据。' : ''}${errorText(error)}`); failure.dataset.platform = code; failure.setAttribute('role', 'status'); panel.append(failure);
        if (value.attemptedAt) notes.append(element('p', 'platform-updated', `${code} 最近尝试：${time(value.attemptedAt)}`));
      }
    }
    panel.append(notes);
  }
  root.classList.add('notebook-platforms'); root.setAttribute('aria-labelledby', 'platform-overview-title'); root.replaceChildren(panel);
}
function drawBindings() {
  const root = document.getElementById('platform-bindings');
  if (!root) return;
  const title = element('h3', '', '竞赛平台账号');
  title.id = 'platform-bindings-title';
  const help = element('p', 'platform-settings-note', '粘贴公开个人主页即可绑定，无需密码或 Token。绑定与缓存仅保存在本机，不受 GitHub 登录、退出或切换影响。');
  const rows = element('div', 'platform-binding-rows');
  for (const platform of platforms) {
    const row = element('div', 'platform-binding-row');
    row.dataset.platform = platform.code;
    const label = element('span', 'platform-binding-name', platform.name);
    const action = button(bound(platform.code) ? username(platform.code) : '绑定账号', 'platform-button platform-bind-account', () => openDialog(platform.code));
    action.disabled = pending.has(platform.code);
    row.append(label, action);
    rows.append(row);
  }
  root.classList.add('notebook-platforms', 'platform-settings');
  root.setAttribute('aria-labelledby', 'platform-bindings-title');
  root.replaceChildren(title, help, rows);
}
function draw() {
  drawOverview();
  drawBindings();
  if (modalCode) syncDialog();
}
function showError(message: string) {
  modalError.textContent = message || '';
  modalError.hidden = !message;
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
}
function syncDialog() {
  const busy = pending.has(modalCode!);
  input.disabled = busy;
  saveButton.disabled = busy || typeof bridge?.bindPlatform !== 'function';
  unlinkButton.disabled = busy || typeof bridge?.unbindPlatform !== 'function';
  unlinkButton.hidden = !bound(modalCode!);
  closeButton.disabled = busy;
  cancelButton.disabled = busy;
  saveButton.textContent = busy ? '处理中…' : '绑定账号';
  dialog.setAttribute('aria-busy', String(busy));
}
function closeDialog() {
  if (modalCode && pending.has(modalCode!)) return;
  dialog.close();
  modalCode = null;
}
function ensureDialog() {
  if (dialog) return;
  dialog = element('dialog', 'platform-bind-dialog');
  dialog.id = 'platform-bind-dialog';
  dialog.setAttribute('aria-labelledby', 'platform-bind-title');
  dialog.setAttribute('aria-describedby', 'platform-bind-description');
  const form = element('form');
  form.noValidate = true;
  const heading = element('div', 'platform-dialog-heading');
  const title = element('h2');
  title.id = 'platform-bind-title';
  closeButton = button('✕', 'platform-dialog-close', closeDialog);
  closeButton.setAttribute('aria-label', '关闭绑定窗口');
  heading.append(title, closeButton);
  const description = element('p', 'platform-dialog-description', '粘贴你的 HTTPS 公开个人主页链接。无需登录平台、密码或 Token。');
  description.id = 'platform-bind-description';
  const label = element('label', 'platform-url-label', '个人主页 URL');
  input = element('input');
  input.id = 'platform-bind-url';
  input.type = 'url';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 2048;
  input.setAttribute('aria-describedby', 'platform-bind-example platform-bind-error');
  input.addEventListener('input', () => showError(''));
  label.append(input);
  const example = element('p', 'platform-url-example');
  example.id = 'platform-bind-example';
  modalError = element('p', 'platform-error platform-modal-error');
  modalError.id = 'platform-bind-error';
  modalError.setAttribute('role', 'alert');
  modalError.hidden = true;
  const actions = element('div', 'platform-dialog-actions');
  unlinkButton = button('解除绑定', 'platform-button platform-unlink', () => mutate(modalCode!, 'unbindPlatform'));
  unlinkButton.id = 'platform-unbind';
  cancelButton = button('取消', 'platform-button', closeDialog);
  saveButton = element('button', 'platform-button platform-primary', '绑定账号');
  saveButton.id = 'platform-bind-submit';
  saveButton.type = 'submit';
  actions.append(unlinkButton, cancelButton, saveButton);
  form.append(heading, description, label, example, modalError, actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending.has(modalCode!)) return;
    const url = input.value.trim();
    if (!url) { showError('请粘贴个人主页链接。'); input.focus(); return; }
    if (!safeURL(url, modalCode!, true)) { showError(`请使用 ${metadata(modalCode!)!.name} 官方个人主页的 HTTPS 链接。`); input.focus(); return; }
    mutate(modalCode!, 'bindPlatform', url);
  });
  dialog.addEventListener('cancel', event => {
    if (modalCode && pending.has(modalCode!)) event.preventDefault();
    else modalCode = null;
  });
  dialog.append(form);
  document.body.append(dialog);
}
function openDialog(code: string) {
  if (!metadata(code) || pending.has(code)) return;
  ensureDialog();
  modalCode = code;
  const platform = metadata(code)!;
  document.getElementById('platform-bind-title')!.textContent = `绑定 ${platform.name}`;
  document.getElementById('platform-bind-example')!.textContent = `例如：${platform.example}`;
  input.placeholder = platform.example;
  input.value = entry(code).binding?.url as string || '';
  showError('');
  syncDialog();
  if (!dialog.open) dialog.showModal();
  input.focus();
}
async function mutate(code: string, method: PlatformMutation, url?: string) {
  if (!metadata(code) || pending.has(code) || typeof bridge?.[method] !== 'function') return;
  pending.add(code);
  localErrors.delete(code);
  if (modalCode === code) showError('');
  draw();
  let success = false;
  try {
    const result = await bridge![method]!(code, ...(url === undefined ? [] : [url]));
    if (!result || typeof result !== 'object') throw new Error('平台没有返回有效数据，请重试。');
    const next = (result as PlatformRawMapping)[code];
    if (method !== 'unbindPlatform' && !next) throw new Error('平台没有返回该账号的数据，请重试。');
    // Responses are full mappings. Other codes may be older than their own in-flight results.
    if (next) state = { ...state, [code]: next };
    else { state = { ...state }; delete state[code]; }
    if ((next as PlatformEntryAccess | null | undefined)?.error && method === 'bindPlatform') {
      if (modalCode === code) showError(errorText((next as PlatformEntryAccess).error));
    } else success = true;
  } catch (error) {
    localErrors.set(code, errorText(error));
    if (modalCode === code) showError(errorText(error));
  } finally {
    pending.delete(code);
    draw();
    if (success && modalCode === code && method !== 'refreshPlatform') closeDialog();
  }
}
function refreshPlatform(code: string) {
  if (!bound(code)) return Promise.resolve();
  return mutate(code, 'refreshPlatform');
}
async function refreshAll() {
  await Promise.all(platforms.filter(platform => bound(platform.code) && !pending.has(platform.code)).map(platform => refreshPlatform(platform.code)));
}
function init(options: PlatformsUIOptions = {}): PlatformsUIApi {
  bridge = options.bridge || (window as unknown as PlatformsWindowAccess).notebook;
  onSettings = options.onSettings;
  ensureDialog();
  draw();
  return Platforms;
}
function render(mapping: unknown = {}) {
  const next = (mapping && typeof mapping === 'object' ? mapping : {}) as PlatformRawMapping;
  const merged: PlatformRawMapping = {};
  for (const { code } of platforms) {
    if (pending.has(code)) { if (state[code]) merged[code] = state[code]; }
    else if (next[code]) merged[code] = next[code];
  }
  state = merged;
  if (!bridge) bridge = (window as unknown as PlatformsWindowAccess).notebook;
  draw();
}
export const Platforms = Object.freeze({ init, render, refreshAll, refreshPlatform, openDialog });
