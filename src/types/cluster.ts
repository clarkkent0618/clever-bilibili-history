import type { HistoryItem } from "./history";

export type Cluster = {
  id: string;
  itemIds: string[];
  keywords: string[];
  emoji?: string;
  label?: string;
  description?: string;
  confidence?: number;
  centroidText?: string;
};

export type ClusterViewModel = {
  id: string;
  emoji?: string;
  label: string;
  description?: string;
  confidence?: number;
  count: number;
  items: HistoryItem[];
};

export type LlmLabelResult = {
  emoji?: string;
  label: string;
  description: string;
  confidence: number;
};
