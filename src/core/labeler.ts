import type { PluginConfig } from "../config";
import { chat } from "../services/llmClient";
import type { Cluster, LlmLabelResult } from "../types/cluster";
import type { NormalizedHistoryItem } from "../types/history";
import {
  applyFallbackLabel,
  buildFallbackDescription,
  isLabelBlocked,
  pickFallbackEmoji,
} from "./fallbackLabel";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";

function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) return fence[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

export function parseLlmLabelJson(raw: string): LlmLabelResult | null {
  try {
    const payload = extractJsonObject(raw);
    const obj = JSON.parse(payload) as Record<string, unknown>;
    const emoji = typeof obj.emoji === "string" ? obj.emoji.trim() : "";
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    const description =
      typeof obj.description === "string" ? obj.description.trim() : "";
    let confidence = Number(obj.confidence);
    if (!Number.isFinite(confidence)) confidence = 0.5;
    confidence = Math.min(1, Math.max(0, confidence));

    if (!label) return null;
    return { emoji, label, description, confidence };
  } catch {
    return null;
  }
}

function scoreTitle(t: string): number {
  const s = t.trim();
  if (s.length < 4) return -100;
  if (s.length > 80) return -10;
  let score = 0;
  score += Math.min(40, s.length);
  const uniq = new Set(s.split("")).size;
  score += uniq;
  return score;
}

export function pickRepresentativeTitles(
  cluster: Cluster,
  idToItem: Map<string, NormalizedHistoryItem>,
  maxTitles: number,
): string[] {
  const titles = cluster.itemIds
    .map((id) => idToItem.get(id)?.normalizedTitle)
    .filter((x): x is string => Boolean(x && x.trim()));

  const uniq = [...new Set(titles.map((t) => t.trim()))];
  uniq.sort((a, b) => scoreTitle(b) - scoreTitle(a));
  const cap = Math.min(10, Math.max(1, maxTitles));
  return uniq.slice(0, cap);
}

export async function labelClusterWithLlm(
  cluster: Cluster,
  idToItem: Map<string, NormalizedHistoryItem>,
  cfg: PluginConfig,
): Promise<Cluster> {
  if (cluster.label === "未分类") {
    return cluster;
  }

  const titles = pickRepresentativeTitles(
    cluster,
    idToItem,
    cfg.labeling.maxTitlesPerCluster,
  );
  if (titles.length === 0) {
    return applyFallbackLabel(cluster, idToItem);
  }

  const keywords = cluster.keywords ?? [];
  const user = buildUserPrompt(titles, keywords.slice(0, 8));

  try {
    const raw = await chat(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: user },
      ],
      cfg.llm,
    );

    const parsed = parseLlmLabelJson(raw);
    if (!parsed) {
      return applyFallbackLabel(cluster, idToItem);
    }

    const minC = cfg.labeling.minConfidence ?? 0;
    if (parsed.confidence < minC) {
      return applyFallbackLabel(cluster, idToItem);
    }

    if (isLabelBlocked(parsed.label)) {
      return applyFallbackLabel(cluster, idToItem);
    }

    return {
      ...cluster,
      emoji: parsed.emoji || pickFallbackEmoji(parsed.label, cluster.keywords),
      label: parsed.label,
      description: parsed.description || buildFallbackDescription({
        ...cluster,
        label: parsed.label,
      }),
      confidence: parsed.confidence,
    };
  } catch (e) {
    console.warn("[bhc/labeler] LLM 失败，使用兜底", e);
    return applyFallbackLabel(cluster, idToItem);
  }
}
