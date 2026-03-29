import { StrictMode } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { Panel } from "../ui/Panel";
import "../ui/panel.css";

const ROOT_ID = "bhc-root";
const MOUNTED_ATTR = "data-bhc-mounted";

let reactRoot: Root | null = null;

function isBilibiliHost(): boolean {
  return /\.?bilibili\.com$/i.test(location.hostname);
}

/** 含 /history、/account/history，兼容站内 SPA 路由后的地址 */
export function isHistoryPage(): boolean {
  if (!isBilibiliHost()) return false;
  const p = location.pathname;
  return (
    p === "/history" ||
    p.startsWith("/history/") ||
    p.startsWith("/account/history")
  );
}

function unmount(): void {
  reactRoot?.unmount();
  reactRoot = null;
  document.getElementById(ROOT_ID)?.remove();
  document.body.removeAttribute(MOUNTED_ATTR);
}

function mount(): void {
  if (!isHistoryPage() || document.body.getAttribute(MOUNTED_ATTR)) return;

  const el = document.createElement("div");
  el.id = ROOT_ID;
  document.body.appendChild(el);
  document.body.setAttribute(MOUNTED_ATTR, "1");

  reactRoot = createRoot(el);
  reactRoot.render(
    <StrictMode>
      <Panel />
    </StrictMode>,
  );
}

function syncMountState(): void {
  if (!isBilibiliHost()) {
    unmount();
    return;
  }
  if (isHistoryPage()) {
    mount();
  } else {
    unmount();
  }
}

function hookSpaNavigation(onChange: () => void): void {
  const schedule = () => queueMicrotask(onChange);

  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);

  history.pushState = function (
    data: unknown,
    unused: string,
    url?: string | URL | null,
  ) {
    origPush(data, unused, url);
    schedule();
  };

  history.replaceState = function (
    data: unknown,
    unused: string,
    url?: string | URL | null,
  ) {
    origReplace(data, unused, url);
    schedule();
  };

  window.addEventListener("popstate", schedule);
}

syncMountState();
hookSpaNavigation(syncMountState);

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => syncMountState(), {
    once: true,
  });
}
