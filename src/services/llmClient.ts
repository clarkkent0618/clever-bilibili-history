import type { LLMConfig } from "../config";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

function normalizeBaseUrl(baseURL: string): string {
  const trimmed = baseURL.trim().replace(/\/+$/, "");
  return trimmed;
}

export async function chat(
  messages: ChatMessage[],
  cfg: LLMConfig,
): Promise<string> {
  const base = normalizeBaseUrl(cfg.baseURL);
  if (!base) throw new Error("LLM baseURL 为空");

  const url = `${base}/chat/completions`;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: 0.3,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`chat 请求失败 ${res.status}: ${text.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("chat 响应无有效 content");
    }
    return content.trim();
  } finally {
    clearTimeout(t);
  }
}

/** 批量获取 embeddings，按输入顺序返回二维数组 */
export async function embed(
  texts: string[],
  cfg: LLMConfig,
): Promise<number[][]> {
  const base = normalizeBaseUrl(cfg.baseURL);
  if (!base) throw new Error("LLM baseURL 为空");
  if (texts.length === 0) return [];

  const url = `${base}/embeddings`;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.embeddingModel,
        input: texts,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`embed 请求失败 ${res.status}: ${text.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      data?: { index?: number; embedding?: number[] }[];
    };
    const rows = data.data ?? [];
    const sorted = [...rows].sort(
      (a, b) => (a.index ?? 0) - (b.index ?? 0),
    );
    return sorted.map((r) => {
      const emb = r.embedding;
      if (!Array.isArray(emb) || emb.length === 0) {
        throw new Error("embedding 向量无效");
      }
      return emb;
    });
  } finally {
    clearTimeout(t);
  }
}
