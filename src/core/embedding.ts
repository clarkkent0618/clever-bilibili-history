import type { LLMConfig } from "../config";
import type { NormalizedHistoryItem } from "../types/history";
import { embed as apiEmbed } from "../services/llmClient";

const BATCH = 50;

/**
 * 为条目生成 embedding 向量，写入 item.embedding 并返回 id -> vector。
 */
export async function embedNormalizedItems(
  items: NormalizedHistoryItem[],
  llm: LLMConfig,
): Promise<Map<string, number[]>> {
  const map = new Map<string, number[]>();

  for (let i = 0; i < items.length; i += BATCH) {
    const slice = items.slice(i, i + BATCH);
    const texts = slice.map((x) => x.normalizedTitle);
    const vectors = await apiEmbed(texts, llm);
    if (vectors.length !== slice.length) {
      throw new Error("embedding 返回数量与请求不一致");
    }
    for (let j = 0; j < slice.length; j++) {
      const it = slice[j];
      const v = vectors[j];
      it.embedding = v;
      map.set(it.id, v);
    }
  }

  return map;
}
