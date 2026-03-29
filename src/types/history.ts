export type HistoryItem = {
  id: string;
  title: string;
  author?: string;
  href?: string;
  rawText?: string;
};

export type NormalizedHistoryItem = HistoryItem & {
  normalizedTitle: string;
  keywords: string[];
  embedding?: number[];
};
