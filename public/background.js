/** MV3 service worker：点击工具栏图标时跳转到历史记录页（内容脚本仅在历史页挂载面板） */
const HISTORY_URL = "https://www.bilibili.com/account/history";

chrome.action.onClicked.addListener((tab) => {
  if (!tab?.id || !tab.url) return;
  try {
    const u = new URL(tab.url);
    if (!u.hostname.endsWith("bilibili.com")) {
      chrome.tabs.update(tab.id, { url: HISTORY_URL });
      return;
    }
    const p = u.pathname;
    const onHistory =
      p === "/history" ||
      p.startsWith("/history/") ||
      p.startsWith("/account/history");
    if (onHistory) {
      return;
    }
    chrome.tabs.update(tab.id, { url: HISTORY_URL });
  } catch {
    chrome.tabs.update(tab.id, { url: HISTORY_URL });
  }
});
