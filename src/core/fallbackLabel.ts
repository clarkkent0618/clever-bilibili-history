import type { Cluster } from "../types/cluster";
import type { NormalizedHistoryItem } from "../types/history";

const LABEL_BLACKLIST = new Set([
  "其它",
  "其他",
  "杂项",
  "未命名分类",
  "一些ai视频",
  "一些ai視頻",
  "最近看的内容",
  "一些视频",
]);

type Rule = { match: string[]; label: string };

const RULES: Rule[] = [
  {
    match: ["cursor", "copilot", "claude", "agent", "vscode", "ide"],
    label: "AI 编程工具",
  },
  {
    match: ["日本", "东京", "大阪", "京都", "北海道"],
    label: "日本旅行",
  },
  {
    match: ["羽毛球", "发球", "步伐", "杀球", "吊球"],
    label: "羽毛球训练",
  },
  {
    match: ["显卡", "cuda", "4090", "5080", "部署", "ollama", "量化"],
    label: "本地模型部署",
  },
];

function norm(s: string): string {
  return s.toLowerCase();
}

function dedupeKeywords(keywords: string[], limit = 3): string[] {
  return [...new Set(keywords.map((keyword) => keyword.trim()).filter(Boolean))].slice(
    0,
    limit,
  );
}

function containsAny(text: string, needles: string[]): boolean {
  return needles.some((needle) => text.includes(needle));
}

export function pickFallbackEmoji(label: string, keywords: string[] = []): string {
  const blob = `${label} ${keywords.join(" ")}`.toLowerCase();

  if (containsAny(blob, ["ai", "大模型", "cursor", "claude", "agent", "copilot"])) return "🤖";
  if (containsAny(blob, ["日本", "东京", "大阪", "京都", "旅行"])) return "🗾";
  if (containsAny(blob, ["羽毛球", "发球", "步伐", "杀球"])) return "🏸";
  if (containsAny(blob, ["电影", "文学", "阅读", "小说", "书"])) return "📚";
  if (containsAny(blob, ["游戏", "悬疑", "恐怖", "解说"])) return "🎮";
  if (containsAny(blob, ["舞台", "直拍", "kpop", "idol", "韩团"])) return "🎤";
  if (containsAny(blob, ["口腔", "牙", "护理", "健康", "医生"])) return "🦷";
  if (containsAny(blob, ["vlog", "生活", "日常", "学习", "读书"])) return "📝";
  if (containsAny(blob, ["显卡", "部署", "cuda", "ollama"])) return "🖥️";
  return "📁";
}

export function buildFallbackDescription(cluster: Cluster): string {
  const keywords = dedupeKeywords(cluster.keywords ?? []);
  if (cluster.label === "未分类") {
    return keywords.length > 0
      ? `这组内容暂未形成稳定主题，关键词偏向 ${keywords.join("、")}。`
      : "这组内容暂未形成稳定主题，先归入未分类。";
  }

  if (keywords.length >= 2) {
    return `这组内容主要围绕 ${keywords.join("、")} 等主题展开。`;
  }

  if (keywords.length === 1) {
    return `这组内容主要围绕 ${keywords[0]} 相关主题展开。`;
  }

  return "这组内容围绕同一主题展开。";
}

function ruleLabelForCluster(
  cluster: Cluster,
  idToItem: Map<string, NormalizedHistoryItem>,
): string | null {
  const texts: string[] = [];
  for (const id of cluster.itemIds) {
    const it = idToItem.get(id);
    if (it) {
      texts.push(norm(it.normalizedTitle), ...it.keywords.map(norm));
    }
  }
  const blob = texts.join(" ");

  for (const rule of RULES) {
    if (rule.match.some((m) => blob.includes(m))) {
      return rule.label;
    }
  }
  return null;
}

export function keywordFallbackLabel(cluster: Cluster): string {
  const kws = cluster.keywords ?? [];
  const a = kws[0];
  const b = kws[1];
  if (a && b) return `${a} / ${b}`;
  if (a) return `${a} 相关内容`;
  return "主题相关内容";
}

export function applyFallbackLabel(
  cluster: Cluster,
  idToItem: Map<string, NormalizedHistoryItem>,
): Cluster {
  if (cluster.label === "未分类") {
    return {
      ...cluster,
      emoji: cluster.emoji ?? pickFallbackEmoji(cluster.label, cluster.keywords),
      description: cluster.description ?? buildFallbackDescription(cluster),
      confidence: cluster.confidence ?? 0.2,
    };
  }
  const ruled = ruleLabelForCluster(cluster, idToItem);
  if (ruled) {
    return {
      ...cluster,
      emoji: cluster.emoji ?? pickFallbackEmoji(ruled, cluster.keywords),
      label: ruled,
      description: cluster.description ?? buildFallbackDescription({ ...cluster, label: ruled }),
      confidence: cluster.confidence ?? 0.35,
    };
  }
  const fb = keywordFallbackLabel(cluster);
  return {
    ...cluster,
    emoji: cluster.emoji ?? pickFallbackEmoji(fb, cluster.keywords),
    label: fb,
    description: cluster.description ?? buildFallbackDescription({ ...cluster, label: fb }),
    confidence: cluster.confidence ?? 0.3,
  };
}

export function isLabelBlocked(label: string): boolean {
  const t = label.trim();
  if (t.length < 2 || t.length > 24) return true;
  if (LABEL_BLACKLIST.has(t)) return true;
  if (/^杂项\s*\d+/i.test(t)) return true;
  if (/未命名/i.test(t)) return true;
  return false;
}
