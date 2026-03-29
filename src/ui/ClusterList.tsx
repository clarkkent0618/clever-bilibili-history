import { useState } from "react";
import type { ClusterViewModel } from "../types/cluster";

type Props = {
  clusters: ClusterViewModel[];
};

export function ClusterList({ clusters }: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (clusters.length === 0) {
    return <p className="bhc-status">暂无聚类结果</p>;
  }

  return (
    <div>
      {clusters.map((c) => {
        const isOpen = open[c.id] ?? false;
        return (
          <div key={c.id} className="bhc-cluster">
            <button
              type="button"
              className="bhc-cluster-head"
              onClick={() => toggle(c.id)}
              aria-expanded={isOpen}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="bhc-cluster-title">
                  <span className="bhc-cluster-emoji">{c.emoji ?? "📁"}</span>
                  <span>{c.label}</span>
                </span>
                {c.description && !isOpen ? (
                  <span className="bhc-cluster-preview">{c.description}</span>
                ) : null}
              </span>
              <span className="bhc-cluster-meta">
                （{c.count}）
                <span className="bhc-chev">{isOpen ? " ▲" : " ▼"}</span>
              </span>
            </button>
            {isOpen && (
              <div className="bhc-cluster-body">
                {c.description && (
                  <p className="bhc-desc">{c.description}</p>
                )}
                {typeof c.confidence === "number" && (
                  <p className="bhc-desc">
                    置信度：{c.confidence.toFixed(2)}
                  </p>
                )}
                {c.items.map((it) => (
                  <div key={it.id} className="bhc-item">
                    {it.href ? (
                      <a href={it.href} target="_blank" rel="noreferrer">
                        {it.title}
                      </a>
                    ) : (
                      <span>{it.title}</span>
                    )}
                    {it.author ? (
                      <span style={{ color: "#94a3b8" }}> · {it.author}</span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
