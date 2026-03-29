import type { PluginConfig } from "../config";
import type { Cluster } from "../types/cluster";
import type { NormalizedHistoryItem } from "../types/history";
import { aggregateKeywords } from "./keyword";

function l2Normalize(v: number[]): number[] {
  let s = 0;
  for (const x of v) s += x * x;
  const n = Math.sqrt(s) || 1;
  return v.map((x) => x / n);
}

function add(a: number[], b: number[]): number[] {
  return a.map((x, i) => x + b[i]);
}

function scale(a: number[], k: number): number[] {
  return a.map((x) => x * k);
}

function dist2(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

function pickK(
  n: number,
  targetClusterSize: number | undefined,
  maxK: number | undefined,
): number {
  if (n <= 1) return 1;
  const target = Math.max(2, targetClusterSize ?? 4);
  const heuristic = Math.max(n >= 8 ? 3 : 2, Math.ceil(n / target));
  const cap = maxK ?? 10;
  return Math.min(heuristic, cap, n);
}

function kmeansPlusPlusInit(points: number[][], k: number, rng: () => number): number[][] {
  const centroids: number[][] = [];
  centroids.push(points[Math.floor(rng() * points.length)]);

  while (centroids.length < k) {
    const weights = points.map((p) => {
      let minD = Infinity;
      for (const c of centroids) {
        minD = Math.min(minD, dist2(p, c));
      }
      return minD;
    });
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let r = rng() * sum;
    let idx = 0;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    centroids.push(points[idx]);
  }
  return centroids;
}

function kmeans(points: number[][], k: number, maxIter = 100): number[] {
  const n = points.length;
  if (n === 0) return [];
  if (k >= n) return points.map((_, i) => i);

  const rng = Math.random;
  let centroids = kmeansPlusPlusInit(points, k, rng);
  const assignment = new Array<number>(n).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = dist2(points[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assignment[i] !== best) {
        assignment[i] = best;
        changed = true;
      }
    }

    const sums = Array.from({ length: k }, () =>
      new Array(points[0].length).fill(0),
    );
    const counts = new Array(k).fill(0);
    for (let i = 0; i < n; i++) {
      const c = assignment[i];
      sums[c] = add(sums[c], points[i]);
      counts[c] += 1;
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        centroids[c] = points[Math.floor(rng() * n)];
      } else {
        centroids[c] = scale(sums[c], 1 / counts[c]);
        centroids[c] = l2Normalize(centroids[c]);
      }
    }

    if (!changed) break;
  }

  return assignment;
}

function newClusterId(prefix: string, i: number): string {
  return `${prefix}_${i}_${Date.now().toString(36)}`;
}

function splitGroupIfNeeded(
  group: NormalizedHistoryItem[],
  cfg: PluginConfig,
  depth = 0,
): NormalizedHistoryItem[][] {
  const minSize = cfg.clustering.minClusterSize;
  const targetSize = Math.max(2, cfg.clustering.targetClusterSize ?? 4);
  const splitThreshold = Math.max(targetSize * 2, minSize * 3);

  if (
    depth >= 2 ||
    group.length < splitThreshold ||
    group.length < minSize * 2
  ) {
    return [group];
  }

  const vectors = group
    .map((item) => item.embedding)
    .filter((embedding): embedding is number[] => Boolean(embedding?.length))
    .map((embedding) => l2Normalize(embedding));

  if (vectors.length !== group.length) {
    return [group];
  }

  const splitK = Math.min(
    group.length - 1,
    Math.max(2, Math.ceil(group.length / targetSize)),
  );

  if (splitK <= 1) {
    return [group];
  }

  const assignment = kmeans(vectors, splitK);
  const nested = new Map<number, NormalizedHistoryItem[]>();
  for (let i = 0; i < group.length; i++) {
    const bucket = assignment[i] ?? 0;
    const arr = nested.get(bucket) ?? [];
    arr.push(group[i]);
    nested.set(bucket, arr);
  }

  const subGroups = [...nested.values()].filter((items) => items.length > 0);
  if (subGroups.length <= 1) {
    return [group];
  }

  const allSingleton = subGroups.every((items) => items.length < minSize);
  if (allSingleton) {
    return [group];
  }

  return subGroups.flatMap((items) => splitGroupIfNeeded(items, cfg, depth + 1));
}

/**
 * 对已有 embedding 的条目做 KMeans，合并过小簇到「未分类」。
 */
export function clusterNormalizedItems(
  items: NormalizedHistoryItem[],
  cfg: PluginConfig,
): Cluster[] {
  const withVec = items.filter((x) => x.embedding && x.embedding.length > 0);
  if (withVec.length === 0) {
    return [];
  }

  const points = withVec.map((x) => l2Normalize(x.embedding!));
  const k = pickK(
    withVec.length,
    cfg.clustering.targetClusterSize,
    cfg.clustering.maxClusterCount,
  );
  const assign =
    k <= 1
      ? withVec.map(() => 0)
      : kmeans(points, k);

  const roughGroups = new Map<number, NormalizedHistoryItem[]>();
  for (let i = 0; i < withVec.length; i++) {
    const c = assign[i] ?? 0;
    const arr = roughGroups.get(c) ?? [];
    arr.push(withVec[i]);
    roughGroups.set(c, arr);
  }

  const groups = [...roughGroups.values()].flatMap((group) =>
    splitGroupIfNeeded(group, cfg),
  );

  const minSize = cfg.clustering.minClusterSize;
  const main: Cluster[] = [];
  const miscIds: string[] = [];

  for (const group of groups) {
    const itemIds = group.map((x) => x.id);
    const kws = aggregateKeywords(
      group.map((g) => g.keywords),
      12,
    );
    if (group.length < minSize) {
      miscIds.push(...itemIds);
      continue;
    }
    main.push({
      id: newClusterId("c", main.length),
      itemIds,
      keywords: kws,
    });
  }

  if (miscIds.length > 0) {
    const miscItems = items.filter((x) => miscIds.includes(x.id));
    main.push({
      id: newClusterId("misc", 999),
      itemIds: miscIds,
      keywords: aggregateKeywords(
        miscItems.map((m) => m.keywords),
        12,
      ),
      label: "未分类",
    });
  }

  return main;
}
