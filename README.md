# Bilibili History Semantic Clustering

B 站历史记录页：读取当前已加载条目 → Embedding 向量化 → KMeans 聚类 → OpenAI 兼容 API 命名 → 右侧面板展示。

## 开发

```bash
npm install
npm run build
```

产物在 `dist/`：`content.js`、`content.css`、`manifest.json`。

## 加载扩展

Chrome：**扩展程序** → **开发者模式** → **加载已解压的扩展程序** → 选择 `dist` 目录。

## 使用

1. 打开历史记录页：`https://www.bilibili.com/account/history` 或 **`https://www.bilibili.com/history`**。从首页点进历史记录（站内 SPA 跳转）也会自动挂上右侧面板。
2. 若只点了浏览器工具栏里的扩展图标：会先跳转到历史记录页；到达页面后看**右侧**整理面板（不是弹窗）。
3. 在面板中填写 LLM 的 **Base URL**（如 `https://api.openai.com/v1`）、**API Key**、**Chat 模型** 与 **Embedding 模型**，保存配置。
4. 点击 **开始整理**。

修改代码或 `manifest` 后请在 `chrome://extensions` 里对扩展点 **重新加载**。

需允许扩展访问 LLM 服务域名；`manifest.json` 已包含 `<all_urls>` 以便自定义网关。

## 脚本

- `npm run build` — 生产构建  
- `npm run dev` — `vite build --watch`  
- `npm run typecheck` — `tsc --noEmit`
