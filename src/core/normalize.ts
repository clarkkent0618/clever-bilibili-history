import type { HistoryItem, NormalizedHistoryItem } from "../types/history";
import { extractKeywords } from "./keyword";

const NOISE_SUFFIX_PATTERNS = [
  /_哔哩哔哩_bilibili$/i,
  /[-_]\s*bilibili$/i,
  /\s*[-|｜]\s*bilibili$/i,
];
const PROGRESS_RE = /^\d{1,2}:\d{2}(?:\/\d{1,2}:\d{2})?$/;
const ACCOUNT_ACTIVITY_RE =
  /^[\p{L}\p{N}_-]{1,24}(?:今天|昨天|前天|\d{2}-\d{2}|\d{4}-\d{2}-\d{2})/u;

/** 可扩展：常见同义词归一（key -> 标准化写法） */
const SYNONYM_MAP: Record<string, string> = {
  gpu: "显卡",
  llm: "大模型",
};

function collapseWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function stripNoiseSuffix(title: string): string {
  let t = title;
  for (const re of NOISE_SUFFIX_PATTERNS) {
    t = t.replace(re, "");
  }
  return collapseWhitespace(t);
}

function normalizeSynonyms(title: string): string {
  const parts = title.split(/(\s+)/);
  return parts
    .map((p) => {
      const key = p.toLowerCase();
      return SYNONYM_MAP[key] ?? p;
    })
    .join("");
}

/**
 * 轻量去除低信息符号（保留中文、英文数字与常用分隔符）
 */
function stripLowInfoSymbols(title: string): string {
  return title.replace(/[#【】\[\]「」《》]/g, " ");
}

export function normalizeTitle(title: string): string {
  let t = collapseWhitespace(title);
  t = stripNoiseSuffix(t);
  t = stripLowInfoSymbols(t);
  t = normalizeSynonyms(t);
  return collapseWhitespace(t);
}

export function normalizeItems(items: HistoryItem[]): NormalizedHistoryItem[] {
  const out: NormalizedHistoryItem[] = [];
  for (const it of items) {
    const nt = normalizeTitle(it.title);
    if (
      !nt ||
      PROGRESS_RE.test(nt) ||
      /^[\d:/\-. ]+$/.test(nt) ||
      ACCOUNT_ACTIVITY_RE.test(nt)
    ) {
      continue;
    }
    const keywords = extractKeywords(nt);
    out.push({
      ...it,
      normalizedTitle: nt,
      keywords,
    });
  }
  return out;
}
