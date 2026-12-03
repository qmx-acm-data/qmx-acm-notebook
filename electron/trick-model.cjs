// Generated from src/shared/models/trick.ts; run pnpm modules:build.
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trickTierGuide = exports.trickTiers = void 0;
exports.isTrickTier = isTrickTier;
exports.trickProblemUrl = trickProblemUrl;
exports.trickProblemKey = trickProblemKey;
exports.validateTrickProblems = validateTrickProblems;
exports.trickTiers = ['S', 'A', 'B', 'C', 'D', 'E'];
exports.trickTierGuide = {
    S: { label: '优先掌握', description: '满足前置后，在多类题中常用，或能显著降低复杂度、代码量与出错风险。' },
    A: { label: '推荐掌握', description: '适用的一类题较明确，遇到时通常值得优先考虑。' },
    B: { label: '按需查阅', description: '有清晰的使用信号，遇到对应题型时再学即可。' },
    C: { label: '专题补充', description: '主要用于某个专题或解法变体，掌握常规做法后再补充。' },
    D: { label: '少见场景', description: '只在少数题型或严格的附加条件下有明显收益。' },
    E: { label: '备查参考', description: '适合作为例题、替代写法或经验记录保留，无需专门练习。' }
};
function isTrickTier(value) {
    return exports.trickTiers.some(tier => tier === value);
}
function trickProblemUrl(value) {
    if (typeof value !== 'string' || value.length > 2048 || !/^https?:\/\//i.test(value.trim()) || /[\s\\\p{Cc}]/u.test(value.trim()))
        throw new Error('请输入完整的 HTTP 或 HTTPS 题目链接');
    const url = new URL(value.trim());
    if (url.username || url.password || url.port || url.href.length > 2048)
        throw new Error('题目链接不能包含凭据或自定义端口');
    url.hash = '';
    return url.href;
}
/** Compare common platform aliases and links with tracking query strings. */
function trickProblemKey(value) {
    const url = new URL(trickProblemUrl(value));
    const path = url.pathname.replace(/\/$/, '');
    let match;
    if (['codeforces.com', 'www.codeforces.com', 'contest.codeforces.com'].includes(url.hostname)) {
        match = /^\/(?:problemset\/problem\/(\d+)\/|contest\/(\d+)\/problem\/|gym\/(\d+)\/problem\/)([a-z][a-z0-9]*)$/i.exec(path);
        if (match)
            return `${match[3] ? 'gym' : 'cf'}:${match[1] ?? match[2] ?? match[3]}${match[4].toUpperCase()}`;
    }
    else if (['luogu.com.cn', 'www.luogu.com.cn', 'luogu.com', 'www.luogu.com'].includes(url.hostname)) {
        match = /^\/problem\/([a-z][a-z0-9_-]*)$/i.exec(path);
        if (match)
            return `lg:${match[1].toUpperCase()}`;
    }
    else if (['atcoder.jp', 'www.atcoder.jp'].includes(url.hostname)) {
        match = /^\/contests\/[^/]+\/tasks\/([\w-]+)$/.exec(path);
        if (match)
            return `at:${match[1]}`;
    }
    return url.href;
}
function validateTrickProblems(value) {
    if (!Array.isArray(value) || value.length > 100)
        throw new Error('每个题单最多保存 100 道题');
    const seen = new Set();
    return Array.from(value, (entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !('url' in entry) || !('title' in entry))
            throw new Error('题单条目格式无效');
        const url = trickProblemUrl(entry.url), key = trickProblemKey(url);
        if (seen.has(key))
            throw new Error('题单中已有这道题');
        seen.add(key);
        if (typeof entry.title !== 'string' || entry.title.length > 180 || /[\p{Cc}]/u.test(entry.title))
            throw new Error('题目名称须为单行文本，最多 180 字');
        const parsed = new URL(url);
        const last = parsed.pathname.split('/').filter(Boolean).at(-1) || parsed.hostname;
        let fallback = last;
        try {
            fallback = decodeURIComponent(last);
        }
        catch { /* Display the original segment when encoding is invalid. */ }
        return { url, title: entry.title.trim() || fallback.replace(/[\p{Cc}]/gu, '').trim().slice(0, 180) || parsed.hostname };
    });
}
