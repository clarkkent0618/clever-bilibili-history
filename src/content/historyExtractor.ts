import type { HistoryItem } from "../types/history";

const BV_RE = /BV[\w]+/i;
const PROGRESS_RE = /^\d{1,2}:\d{2}(?:\/\d{1,2}:\d{2})?$/;
const PURE_NUMBER_RE = /^\d+$/;
const RELATIVE_TIME_RE =
  /(今天|昨天|前天)\s*\d{1,2}:\d{2}|(?:\d{2}-\d{2}|\d{4}-\d{2}-\d{2})\s+\d{1,2}:\d{2}/;
const ACCOUNT_ACTIVITY_RE =
  /^[\p{L}\p{N}_-]{1,24}(?:今天|昨天|前天|\d{2}-\d{2}|\d{4}-\d{2}-\d{2})/u;
const TITLE_SELECTORS = [
  ".title",
  "[class*='title']",
  "[class*='Title']",
  ".bili-video-card__info--tit",
  ".bili-video-card__info--title",
  ".history-record-card__title",
  ".video-name",
  "img[alt]",
];

function simpleHash(input: string): string {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
  }
  return "x" + Math.abs(h).toString(16);
}

function extractBv(href: string | undefined): string | null {
  if (!href) return null;
  const m = href.match(BV_RE);
  return m ? m[0].toUpperCase() : null;
}

function cleanTitleText(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function isLikelyNoiseTitle(text: string): boolean {
  const value = cleanTitleText(text);
  if (!value) return true;
  if (value.length < 2) return true;
  if (PROGRESS_RE.test(value)) return true;
  if (PURE_NUMBER_RE.test(value)) return true;
  if (/^[\d:/\-. ]+$/.test(value)) return true;
  if (ACCOUNT_ACTIVITY_RE.test(value)) return true;
  if (RELATIVE_TIME_RE.test(value) && value.length < 30) return true;
  return false;
}

function scoreTitleCandidate(candidate: string): number {
  let score = 0;
  score += Math.min(candidate.length, 80);
  if (RELATIVE_TIME_RE.test(candidate)) score -= 30;
  if (ACCOUNT_ACTIVITY_RE.test(candidate)) score -= 40;
  if (/[。！？!?]/.test(candidate)) score += 4;
  if (/[\u4e00-\u9fff]/.test(candidate)) score += 8;
  return score;
}

function pickBestTitleCandidate(
  candidates: Array<string | null | undefined>,
): string | undefined {
  const cleaned = candidates
    .map((candidate) => cleanTitleText(candidate ?? ""))
    .filter((candidate) => candidate && !isLikelyNoiseTitle(candidate));

  if (cleaned.length === 0) return undefined;

  cleaned.sort((a, b) => scoreTitleCandidate(b) - scoreTitleCandidate(a));
  return cleaned[0];
}

function extractTitleFromRow(
  row: Element,
  anchor?: HTMLAnchorElement | null,
): string | undefined {
  const candidates: Array<string | null | undefined> = [];

  if (anchor) {
    candidates.push(anchor.getAttribute("title"));
    candidates.push(anchor.getAttribute("aria-label"));
    candidates.push(anchor.getAttribute("data-title"));
  }

  for (const selector of TITLE_SELECTORS) {
    const elements = row.querySelectorAll<HTMLElement>(selector);
    for (const element of elements) {
      candidates.push(element.getAttribute("title"));
      candidates.push(element.getAttribute("aria-label"));
      candidates.push(element.getAttribute("data-title"));
      if (element instanceof HTMLImageElement) {
        candidates.push(element.alt);
      }
      candidates.push(element.textContent);
    }
  }

  if (anchor) {
    candidates.push(anchor.textContent);
  }

  return pickBestTitleCandidate(candidates);
}

function findAuthorNear(anchor: Element): string | undefined {
  const root = anchor.closest(
    ".history-item, .history-card, li, .video-card, .bili-video-card, [class*='history']",
  );
  const scope = root ?? anchor.parentElement ?? anchor;

  const selectors = [
    ".up-name",
    ".bili-video-card__info--author",
    ".bili-video-card__info--right .bili-video-card__info--author",
    "[class*='author']",
    ".name",
  ];
  for (const sel of selectors) {
    const el = scope.querySelector(sel);
    if (el?.textContent) {
      const t = cleanTitleText(el.textContent);
      if (t.length > 0 && t.length < 80) return t;
    }
  }
  return undefined;
}

function extractFromRows(): HistoryItem[] {
  const rowSelectors = [
    ".history-list .history-item",
    ".history-list li",
    "#history-app .history-list > *",
    "[class*='history-list'] [class*='history-item']",
    ".history-card",
  ];

  const seen = new Set<string>();
  const out: HistoryItem[] = [];

  for (const sel of rowSelectors) {
    const rows = document.querySelectorAll<HTMLElement>(sel);
    if (rows.length === 0) continue;

    for (const row of rows) {
      const a = row.querySelector<HTMLAnchorElement>('a[href*="/video/BV"]');
      if (!a) continue;
      const href = a.href;
      const bv = extractBv(href);
      const id = bv ?? simpleHash(`${a.textContent ?? ""}|${href}`);

      if (seen.has(id)) continue;
      seen.add(id);

      const title = extractTitleFromRow(row, a);

      if (!title) continue;

      const author = findAuthorNear(a);
      const rawText = cleanTitleText(row.innerText || "");

      out.push({
        id,
        title,
        href,
        author,
        rawText: rawText.length > 0 ? rawText : undefined,
      });
    }

    if (out.length > 0) return out;
  }

  return out;
}

function extractFromAnchors(): HistoryItem[] {
  const anchors = document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/video/BV"]',
  );
  const byHref = new Map<string, HistoryItem>();

  for (const a of anchors) {
    const href = a.href;
    const bv = extractBv(href);
    const key = bv ?? href;
    if (byHref.has(key)) continue;

    const title = extractTitleFromRow(
      a.closest(
        ".history-item, .history-card, li, .video-card, .bili-video-card, [class*='history']",
      ) ?? a,
      a,
    );
    if (!title) continue;

    byHref.set(key, {
      id: bv ?? simpleHash(`${title}|${href}`),
      title,
      href,
      author: findAuthorNear(a),
      rawText: undefined,
    });
  }

  return [...byHref.values()];
}

/**
 * 从当前 B 站历史记录页 DOM 提取已加载条目。
 */
export function extractHistoryItems(): HistoryItem[] {
  const fromRows = extractFromRows();
  if (fromRows.length > 0) return fromRows;
  return extractFromAnchors();
}
