const STOP = new Set([
  "的",
  "了",
  "和",
  "与",
  "或",
  "在",
  "是",
  "我",
  "你",
  "们",
  "这",
  "那",
  "一个",
  "什么",
  "怎么",
  "为什么",
  "全集",
  "合集",
  "第",
  "期",
  "话",
  "集",
  "测评",
  "评测",
  "视频",
  "记录",
  "vlog",
]);

function tokenizeForKeywords(text: string): string[] {
  const lowered = text.toLowerCase();
  const raw = lowered
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}\s/_.-]/gu, " ")
    .split(/[\s/|_,，。！？!?]+/u)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const t of raw) {
    if (t.length < 2 && !/^\d+$/.test(t)) continue;
    if (STOP.has(t)) continue;
    out.push(t);
  }
  return out;
}

export function extractKeywords(normalizedTitle: string): string[] {
  const tokens = tokenizeForKeywords(normalizedTitle);
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([k]) => k)
    .slice(0, 12);
}

/** 聚合若干条目的高频关键词（用于 LLM 与 cluster 辅助） */
export function aggregateKeywords(
  keywordLists: string[][],
  limit = 8,
): string[] {
  const freq = new Map<string, number>();
  for (const list of keywordLists) {
    for (const kw of list) {
      freq.set(kw, (freq.get(kw) ?? 0) + 1);
    }
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([k]) => k)
    .slice(0, limit);
}
