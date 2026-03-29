import { extractHistoryItems } from "./historyExtractor";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * 监听历史列表 DOM 变化，用于等待懒加载内容插入。
 */
export function observeHistoryListRoot(
  callback: () => void,
): { disconnect: () => void } {
  const root =
    document.querySelector(".history-list") ||
    document.querySelector("#history-app") ||
    document.body;

  const observer = new MutationObserver(() => {
    callback();
  });
  observer.observe(root, { childList: true, subtree: true });
  return {
    disconnect: () => observer.disconnect(),
  };
}

async function waitForPotentialLoad(
  previousCount: number,
  settleMs: number,
): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;

    const finish = () => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      if (timer) window.clearTimeout(timer);
      resolve(extractHistoryItems().length);
    };

    const observer = observeHistoryListRoot(() => {
      const nextCount = extractHistoryItems().length;
      if (nextCount > previousCount) {
        finish();
        return;
      }

      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(finish, settleMs);
    });

    timer = window.setTimeout(finish, settleMs);
  });
}

/**
 * 自动向下滚动几轮，尽量触发 B 站历史列表的懒加载，然后恢复原滚动位置。
 */
export async function ensureHistoryItemsLoaded(options?: {
  maxScrollSteps?: number;
  settleMs?: number;
  targetCount?: number;
}): Promise<number> {
  const maxScrollSteps = options?.maxScrollSteps ?? 8;
  const settleMs = options?.settleMs ?? 800;
  const targetCount = options?.targetCount;
  const startY = window.scrollY;

  let bestCount = extractHistoryItems().length;
  let stableRounds = 0;

  try {
    for (let step = 0; step < maxScrollSteps; step++) {
      const before = extractHistoryItems().length;
      bestCount = Math.max(bestCount, before);
      if (targetCount && bestCount >= targetCount) {
        break;
      }

      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "auto",
      });

      const after = await waitForPotentialLoad(before, settleMs);
      bestCount = Math.max(bestCount, after);
      if (targetCount && bestCount >= targetCount) {
        break;
      }

      if (after <= before) {
        stableRounds += 1;
      } else {
        stableRounds = 0;
      }

      if (stableRounds >= 2) {
        break;
      }

      await sleep(120);
    }
  } finally {
    window.scrollTo({
      top: startY,
      behavior: "auto",
    });
  }

  return bestCount;
}
