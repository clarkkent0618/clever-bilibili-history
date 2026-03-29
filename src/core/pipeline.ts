import type { PluginConfig } from "../config";
import { extractHistoryItems } from "../content/historyExtractor";
import { ensureHistoryItemsLoaded } from "../content/pageObserver";
import type { ClusterViewModel } from "../types/cluster";
import type { HistoryItem } from "../types/history";
import { clusterNormalizedItems } from "./cluster";
import { embedNormalizedItems } from "./embedding";
import { labelClusterWithLlm } from "./labeler";
import { normalizeItems } from "./normalize";

function toViewModels(
  clusters: { id: string; emoji?: string; label?: string; description?: string; confidence?: number; itemIds: string[] }[],
  idToHistory: Map<string, HistoryItem>,
): ClusterViewModel[] {
  return clusters.map((c) => {
    const items = c.itemIds
      .map((id) => idToHistory.get(id))
      .filter((x): x is HistoryItem => Boolean(x));
    return {
      id: c.id,
      emoji: c.emoji,
      label: c.label ?? "未命名",
      description: c.description,
      confidence: c.confidence,
      count: items.length,
      items,
    };
  });
}

export type PipelineStage =
  | "idle"
  | "extract"
  | "normalize"
  | "embed"
  | "cluster"
  | "label"
  | "done"
  | "error";

export type PipelineProgress = {
  stage: PipelineStage;
  message: string;
};

/**
 * 端到端：抽取 → 归一化 → embedding → 聚类 → LLM 命名 → 视图模型
 */
export async function runClassification(
  cfg: PluginConfig,
  onProgress?: (p: PipelineProgress) => void,
): Promise<ClusterViewModel[]> {
  const prog = (stage: PipelineStage, message: string) =>
    onProgress?.({ stage, message });
  const maxItems = Math.max(10, cfg.loading.maxItems);

  prog("extract", `正在加载更多历史条目…目标最多 ${maxItems} 条`);
  const loadedCount = await ensureHistoryItemsLoaded({
    targetCount: maxItems,
  });

  prog("extract", `正在读取页面历史条目…已发现 ${loadedCount} 条`);
  const items = extractHistoryItems().slice(0, maxItems);
  if (items.length === 0) {
    prog("error", "未能识别历史记录条目，请确认在历史记录页且列表已加载。");
    throw new Error("未能识别历史记录条目");
  }

  prog("normalize", "正在清洗标题与提取关键词…");
  const normalized = normalizeItems(items);
  if (normalized.length === 0) {
    prog("error", "清洗后无有效条目。");
    throw new Error("清洗后无有效条目");
  }

  const idToHistory = new Map(items.map((x) => [x.id, x]));
  const idToNorm = new Map(normalized.map((x) => [x.id, x]));

  prog("embed", "正在生成语义向量（Embedding）…");
  await embedNormalizedItems(normalized, cfg.llm);

  prog("cluster", "正在聚类…");
  const clusters = clusterNormalizedItems(normalized, cfg);

  if (clusters.length === 0) {
    prog("error", "聚类结果为空。");
    throw new Error("聚类结果为空");
  }

  prog("label", "正在调用 LLM 生成分类名…");
  const labeled = await Promise.all(
    clusters.map((c) => labelClusterWithLlm(c, idToNorm, cfg)),
  );

  prog("done", "完成");
  return toViewModels(labeled, idToHistory);
}
