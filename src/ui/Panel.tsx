import { useCallback, useEffect, useRef, useState, type WheelEvent } from "react";
import {
  STORAGE_KEY,
  defaultConfig,
  type PluginConfig,
} from "../config";
import { runClassification, type PipelineProgress } from "../core/pipeline";
import type { ClusterViewModel } from "../types/cluster";
import { ClusterList } from "./ClusterList";

function loadConfig(): Promise<PluginConfig> {
  return new Promise((resolve) => {
    if (typeof chrome === "undefined" || !chrome.storage?.sync) {
      resolve(structuredClone(defaultConfig));
      return;
    }
    chrome.storage.sync.get([STORAGE_KEY], (res) => {
      const raw = res[STORAGE_KEY] as Partial<PluginConfig> | undefined;
      if (!raw) {
        resolve(structuredClone(defaultConfig));
        return;
      }
      resolve({
        ...defaultConfig,
        ...raw,
        llm: { ...defaultConfig.llm, ...raw.llm },
        loading: { ...defaultConfig.loading, ...raw.loading },
        clustering: { ...defaultConfig.clustering, ...raw.clustering },
        labeling: { ...defaultConfig.labeling, ...raw.labeling },
      });
    });
  });
}

function saveConfig(cfg: PluginConfig): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === "undefined" || !chrome.storage?.sync) {
      resolve();
      return;
    }
    chrome.storage.sync.set({ [STORAGE_KEY]: cfg }, () => {
      const err = chrome.runtime?.lastError;
      if (err) reject(err);
      else resolve();
    });
  });
}

export function Panel() {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [cfg, setCfg] = useState<PluginConfig>(structuredClone(defaultConfig));
  const [cfgLoaded, setCfgLoaded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [numberDrafts, setNumberDrafts] = useState({
    timeoutMs: String(defaultConfig.llm.timeoutMs),
    maxItems: String(defaultConfig.loading.maxItems),
    targetClusterSize: String(defaultConfig.clustering.targetClusterSize ?? 4),
    maxClusterCount: String(defaultConfig.clustering.maxClusterCount ?? 24),
  });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<PipelineProgress | null>(null);
  const [clusters, setClusters] = useState<ClusterViewModel[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void loadConfig().then((c) => {
      setCfg(c);
      setNumberDrafts({
        timeoutMs: String(c.llm.timeoutMs),
        maxItems: String(c.loading.maxItems),
        targetClusterSize: String(c.clustering.targetClusterSize ?? 4),
        maxClusterCount: String(c.clustering.maxClusterCount ?? 24),
      });
      setCfgLoaded(true);
    });
  }, []);

  const updateNumberDraft = (
    key: keyof typeof numberDrafts,
    value: string,
  ) => {
    if (!/^\d*$/.test(value)) return;
    setNumberDrafts((prev) => ({ ...prev, [key]: value }));
  };

  const applyNumberDrafts = useCallback((source: PluginConfig): PluginConfig => {
    const timeoutMs = Math.max(
      3000,
      Number(numberDrafts.timeoutMs) || defaultConfig.llm.timeoutMs,
    );
    const maxItems = Math.max(
      10,
      Number(numberDrafts.maxItems) || defaultConfig.loading.maxItems,
    );
    const targetClusterSize = Math.max(
      2,
      Number(numberDrafts.targetClusterSize) ||
        defaultConfig.clustering.targetClusterSize ||
        4,
    );
    const maxClusterCount = Math.max(
      3,
      Number(numberDrafts.maxClusterCount) ||
        defaultConfig.clustering.maxClusterCount ||
        24,
    );

    return {
      ...source,
      llm: {
        ...source.llm,
        timeoutMs,
      },
      loading: {
        ...source.loading,
        maxItems,
      },
      clustering: {
        ...source.clustering,
        targetClusterSize,
        maxClusterCount,
      },
    };
  }, [numberDrafts]);

  const commitNumberDrafts = useCallback(() => {
    setCfg((prev) => applyNumberDrafts(prev));
  }, [applyNumberDrafts]);

  const onRun = useCallback(async () => {
    setErr(null);
    setBusy(true);
    setProgress({ stage: "idle", message: "准备中…" });
    setClusters([]);
    try {
      const effectiveCfg = applyNumberDrafts(cfg);
      setCfg(effectiveCfg);
      const list = await runClassification(effectiveCfg, setProgress);
      setClusters(list);
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "未知错误";
      setErr(msg);
      console.warn("[bhc/panel]", e);
    } finally {
      setBusy(false);
    }
  }, [applyNumberDrafts, cfg]);

  const updateLlm = (patch: Partial<PluginConfig["llm"]>) => {
    setCfg((prev) => ({
      ...prev,
      llm: { ...prev.llm, ...patch },
    }));
  };

  const persist = async () => {
    try {
      const effectiveCfg = applyNumberDrafts(cfg);
      setCfg(effectiveCfg);
      await saveConfig(effectiveCfg);
      setProgress({ stage: "idle", message: "配置已保存" });
    } catch (e) {
      console.warn("[bhc/panel] save failed", e);
      setErr("保存配置失败");
    }
  };

  const handleBodyWheel = useCallback(
    (event: WheelEvent<HTMLDivElement>) => {
      const body = bodyRef.current;
      if (!body) return;

      const { deltaY } = event;
      const maxScrollTop = body.scrollHeight - body.clientHeight;

      if (maxScrollTop <= 0) {
        window.scrollBy({ top: deltaY, behavior: "auto" });
        return;
      }

      const atTop = body.scrollTop <= 0;
      const atBottom = body.scrollTop >= maxScrollTop - 1;

      if ((deltaY < 0 && atTop) || (deltaY > 0 && atBottom)) {
        event.preventDefault();
        window.scrollBy({ top: deltaY, behavior: "auto" });
      }
    },
    [],
  );

  if (!cfgLoaded) {
    return (
      <div id="bhc-panel">
        <div id="bhc-body">
          <p className="bhc-status">加载配置…</p>
        </div>
      </div>
    );
  }

  if (collapsed) {
    return (
      <button
        type="button"
        className="bhc-fab"
        onClick={() => setCollapsed(false)}
      >
        打开整理面板
      </button>
    );
  }

  return (
    <div id="bhc-panel">
      <div id="bhc-header">
        <div className="bhc-header-row">
          <div>
            <h1 id="bhc-title">历史记录整理</h1>
            <p id="bhc-sub">基于当前页已加载条目 · Embedding + KMeans · LLM 命名</p>
          </div>
          <button
            type="button"
            className="bhc-icon-btn"
            onClick={() => setCollapsed(true)}
            aria-label="收起面板"
            title="收起面板"
          >
            收起
          </button>
        </div>
      </div>
      <div id="bhc-body" ref={bodyRef} onWheel={handleBodyWheel}>
        <details
          className="bhc-details"
          open={settingsOpen}
          onToggle={(e) =>
            setSettingsOpen((e.target as HTMLDetailsElement).open)
          }
        >
          <summary>LLM 与分类配置</summary>
          <div style={{ padding: 10 }}>
            <div className="bhc-field">
              <label htmlFor="bhc-base">API Base URL（OpenAI 兼容）</label>
              <input
                id="bhc-base"
                value={cfg.llm.baseURL}
                placeholder="https://api.openai.com/v1"
                onChange={(e) => updateLlm({ baseURL: e.target.value })}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-key">API Key</label>
              <input
                id="bhc-key"
                type="password"
                autoComplete="off"
                value={cfg.llm.apiKey}
                placeholder="sk-..."
                onChange={(e) => updateLlm({ apiKey: e.target.value })}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-model">Chat 模型</label>
              <input
                id="bhc-model"
                value={cfg.llm.model}
                onChange={(e) => updateLlm({ model: e.target.value })}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-emb">Embedding 模型</label>
              <input
                id="bhc-emb"
                value={cfg.llm.embeddingModel}
                onChange={(e) =>
                  updateLlm({ embeddingModel: e.target.value })
                }
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-to">超时（毫秒）</label>
              <input
                id="bhc-to"
                type="number"
                min={3000}
                step={1000}
                inputMode="numeric"
                value={numberDrafts.timeoutMs}
                onChange={(e) => updateNumberDraft("timeoutMs", e.target.value)}
                onBlur={commitNumberDrafts}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-max-items">最多读取视频数</label>
              <input
                id="bhc-max-items"
                type="number"
                min={10}
                step={10}
                inputMode="numeric"
                value={numberDrafts.maxItems}
                onChange={(e) => updateNumberDraft("maxItems", e.target.value)}
                onBlur={commitNumberDrafts}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-target-size">目标簇大小（越小越细）</label>
              <input
                id="bhc-target-size"
                type="number"
                min={2}
                step={1}
                inputMode="numeric"
                value={numberDrafts.targetClusterSize}
                onChange={(e) =>
                  updateNumberDraft("targetClusterSize", e.target.value)
                }
                onBlur={commitNumberDrafts}
              />
            </div>
            <div className="bhc-field">
              <label htmlFor="bhc-max-k">最大分类数</label>
              <input
                id="bhc-max-k"
                type="number"
                min={3}
                step={1}
                inputMode="numeric"
                value={numberDrafts.maxClusterCount}
                onChange={(e) =>
                  updateNumberDraft("maxClusterCount", e.target.value)
                }
                onBlur={commitNumberDrafts}
              />
            </div>
            <button type="button" className="bhc-btn bhc-btn-secondary" onClick={() => void persist()}>
              保存配置
            </button>
          </div>
        </details>

        <button
          type="button"
          className="bhc-btn"
          disabled={busy}
          onClick={() => void onRun()}
        >
          {busy ? "处理中…" : "开始整理"}
        </button>

        {progress && (
          <p
            className={
              progress.stage === "error" ? "bhc-status bhc-error" : "bhc-status"
            }
          >
            {progress.message}
            {progress.stage === "label" && busy ? "（可能需几十秒）" : ""}
          </p>
        )}
        {err && <p className="bhc-status bhc-error">{err}</p>}

        <ClusterList clusters={clusters} />
      </div>
    </div>
  );
}
