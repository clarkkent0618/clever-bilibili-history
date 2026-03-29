export type LLMConfig = {
  baseURL: string;
  apiKey: string;
  model: string;
  embeddingModel: string;
  timeoutMs: number;
};

export type PluginConfig = {
  llm: LLMConfig;
  loading: {
    maxItems: number;
  };
  clustering: {
    minClusterSize: number;
    targetClusterSize?: number;
    maxClusterCount?: number;
  };
  labeling: {
    maxTitlesPerCluster: number;
    minConfidence?: number;
  };
};

export const defaultConfig: PluginConfig = {
  llm: {
    baseURL: "",
    apiKey: "",
    model: "gpt-4.1-mini",
    embeddingModel: "text-embedding-3-small",
    timeoutMs: 20_000,
  },
  loading: {
    maxItems: 100,
  },
  clustering: {
    minClusterSize: 2,
    targetClusterSize: 4,
    maxClusterCount: 24,
  },
  labeling: {
    maxTitlesPerCluster: 8,
    minConfidence: 0.4,
  },
};

export const STORAGE_KEY = "bili-history-cluster-config-v1";
