SPEC: B站历史记录页面语义聚类与 LLM 分类命名插件
1. 文档信息

项目名称
Bilibili History Semantic Clustering

版本
v0.1 MVP

目标读者
前端工程师 / 插件工程师 / AI 工程师

项目目标
在 B 站历史记录页面中，读取当前页面已加载的历史记录条目，对这些记录进行主题聚类，并使用 LLM 为每个聚类生成简洁、可读、稳定的分类标签名称，提供类似 Atlas 浏览器“自动分类命名”的体验。

2. 背景与目标
2.1 背景

B 站历史记录页中包含大量已观看内容，用户很难从线性列表中快速理解自己近期关注的主题。
本项目希望在 不依赖浏览器底层 history 权限 的前提下，仅基于 B 站历史记录页面当前已展示的记录，完成内容的自动整理。

2.2 核心目标

插件在 B 站历史记录页面完成以下能力：

读取页面中当前已加载的历史记录条目
提取每条记录的基础文本信息
对记录做主题聚类
使用 LLM 为每个聚类生成分类名
在页面右侧或浮层中展示聚类结果
2.3 非目标

以下内容不属于本期 MVP：

不读取 Chrome 原生 browsing history API
不处理 B 站全站页面，仅处理历史记录页
不做推荐系统
不做评论区、弹幕、字幕的深度语义分析
不做用户长期画像
不做多站点支持
不要求云端持久化历史数据
3. MVP 范围
3.1 输入范围

仅处理 B站历史记录页面中当前 DOM 已加载出来的历史记录项。

支持页面形态：

B 站历史记录页面中的视频历史条目
仅处理页面上已可见或已加载到 DOM 的记录
不强依赖滚动加载更多
3.2 输出范围

输出为若干个聚类组，每个聚类组包含：

LLM 生成的分类标签名
聚类中的历史记录数量
聚类中的历史记录列表
可选：该聚类的关键词摘要
3.3 示例输出
AI 编程工具（12）
日本旅行攻略（8）
羽毛球训练（6）
财经热点（5）
未分类（19）
4. 用户故事
4.1 用户故事 1

作为用户，我打开 B 站历史记录页面后，希望点击一个按钮，就能看到页面中的记录被自动整理成几个主题分类。

4.2 用户故事 2

作为用户，我希望每个分类名是可读、简洁、像人类整理出来的目录名，而不是简单关键词堆砌。

4.3 用户故事 3

作为用户，我希望点击某个分类后，可以展开看到该分类包含了哪些视频。

5. 功能需求
5.1 页面内容采集
5.1.1 要求

插件需要从 B 站历史记录页 DOM 中提取当前已加载的历史记录条目。

5.1.2 每条记录至少提取以下字段
type HistoryItem = {
  id: string
  title: string
  author?: string
  href?: string
  rawText?: string
}
5.1.3 字段说明
id: 尽量使用视频链接中的 BV 号；若无法提取，则使用 title + href hash
title: 视频标题
author: UP 主名称，可选
href: 视频链接，可选
rawText: 当前条目可提取到的原始文本，用于兜底
5.1.4 失败策略

如果无法识别特定字段：

标题缺失则跳过该条
author/href 缺失允许为空
5.2 文本预处理
5.2.1 要求

对采集到的标题做基础清洗和归一化，以提升聚类质量。

5.2.2 处理内容
去除首尾空格
去除多余空白字符
去除平台噪声后缀，如“_哔哩哔哩_bilibili”
去除明显低信息噪声符号
统一常见同义词（可配置）
5.2.3 输出结构
type NormalizedHistoryItem = HistoryItem & {
  normalizedTitle: string
  keywords: string[]
}
5.2.4 注意事项
保留原始标题 title
normalizedTitle 仅用于聚类与分析
不要过度清洗，避免丢失主题实体
5.3 聚类
5.3.1 要求

对当前页面记录进行无监督主题聚类，将语义相近的条目归为同一组。

5.3.2 MVP 推荐实现

MVP 可以采用以下任一方案：

方案 A：关键词重叠聚类
从标题中提取关键词
计算记录之间的关键词交集或相似度
构图后取连通分量或社区发现结果作为 cluster
方案 B：Embedding 聚类
用 embedding 模型对 normalizedTitle 生成向量
使用 KMeans / HDBSCAN / 层次聚类进行分组
5.3.3 推荐策略

优先推荐 本地 embedding + 简单聚类，因为最终分类名由 LLM 生成，聚类本身不必过于复杂，但需要尽量稳定。

5.3.4 聚类结果结构
type Cluster = {
  id: string
  itemIds: string[]
  centroidText?: string
  keywords?: string[]
  label?: string
}
5.3.5 聚类质量要求
同一 cluster 内的记录应尽量主题相近
少于 2 条的孤立记录可合并到 未分类
避免出现大量仅包含 1 条记录的小 cluster
5.4 LLM 分类命名
5.4.1 目标

为每个 cluster 生成一个：

简洁
可读
稳定
非标题拼接式
类似“目录名”的标签名称
5.4.2 命名原则

分类名应满足：

长度适中，建议 4~12 个中文字符
能概括该聚类的共同主题
优先使用“主题类名”而非句子
避免使用“关于…的视频”“最近看的…”等弱表达
避免简单罗列多个标题关键词
输出尽量像：
AI 编程工具
日本旅行攻略
羽毛球训练
财经热点
显卡与本地部署
5.4.3 禁止输出风格
一些 AI 视频
Cursor 和 Claude 之类
最近看的内容
其它
杂项 1
未命名分类
5.4.4 LLM 输入

每个 cluster 提供给 LLM 的上下文建议包含：

cluster 内 5~10 条代表性标题
高频关键词
可选：UP 主信息
可选：原始条目数
5.4.5 LLM 输出格式

必须要求 LLM 返回结构化 JSON：

{
  "label": "AI 编程工具",
  "description": "该类内容主要围绕 AI 辅助编程、Agent 化开发工具与工作流。",
  "confidence": 0.91
}
5.4.6 字段说明
label: 聚类标签名
description: 一句话描述该聚类主题
confidence: 0~1 置信度
5.4.7 失败兜底

如果 LLM 返回不合法 JSON 或 label 为空：

回退到规则命名
规则命名可取高频关键词生成，例如：
关键词1 / 关键词2
或 主题相关内容
5.5 UI 展示
5.5.1 目标

在 B 站历史记录页面中展示聚类结果。

5.5.2 MVP UI 形式

推荐页面右侧悬浮面板或固定侧边面板。

5.5.3 UI 最低要求
提供“开始整理”按钮
展示聚类列表
每个聚类显示：
标签名
条目数量
点击聚类可展开内部条目标题列表
5.5.4 示例结构
type ClusterViewModel = {
  id: string
  label: string
  description?: string
  count: number
  items: HistoryItem[]
}
6. 非功能需求
6.1 性能
对 50~200 条页面记录的处理应在可接受范围内完成
聚类与命名总耗时不应阻塞页面交互
UI 需要有处理中状态
6.2 可维护性
DOM 抽取、聚类、命名、渲染需要模块化
LLM provider 需可替换
Prompt 需要独立管理
6.3 鲁棒性
DOM 结构变化时，应尽量做到局部容错
提取失败的条目不影响整体流程
LLM 失败时使用 fallback 命名
6.4 隐私
MVP 中只处理当前页面已加载内容
不要求上传整段历史到服务端
若调用远程 LLM，应仅发送必要文本字段，避免多余上下文
7. 系统架构
7.1 模块划分
src/
  content/
    historyExtractor.ts
    pageObserver.ts
    injector.tsx
  core/
    normalize.ts
    keyword.ts
    embedding.ts
    cluster.ts
    labeler.ts
    fallbackLabel.ts
    prompt.ts
  services/
    llmClient.ts
  ui/
    Panel.tsx
    ClusterList.tsx
  types/
    history.ts
    cluster.ts
7.2 模块职责
historyExtractor.ts
从 B 站历史记录页 DOM 提取 HistoryItem[]
normalize.ts
标题清洗
标准化处理
keyword.ts
关键词提取
embedding.ts
对文本生成向量
可选，本地模型或远程接口
cluster.ts
根据关键词或 embedding 执行聚类
labeler.ts
调用 LLM 为 cluster 生成 label
fallbackLabel.ts
LLM 失败时生成兜底标签
llmClient.ts
屏蔽具体 LLM provider 差异
支持 OpenAI-compatible API
Panel.tsx
展示聚类结果 UI
8. 数据结构
8.1 原始条目
export type HistoryItem = {
  id: string
  title: string
  author?: string
  href?: string
  rawText?: string
}
8.2 归一化条目
export type NormalizedHistoryItem = HistoryItem & {
  normalizedTitle: string
  keywords: string[]
  embedding?: number[]
}
8.3 聚类结果
export type Cluster = {
  id: string
  itemIds: string[]
  keywords: string[]
  label?: string
  description?: string
  confidence?: number
}
8.4 最终展示模型
export type ClusterViewModel = {
  id: string
  label: string
  description?: string
  confidence?: number
  count: number
  items: HistoryItem[]
}
9. 处理流程
9.1 主流程
读取当前页面历史记录
-> 提取 HistoryItem
-> 文本清洗 normalize
-> 关键词提取 / embedding
-> 聚类
-> 对每个 cluster 调用 LLM 生成 label
-> LLM 失败则 fallback
-> 组装 ClusterViewModel
-> 渲染 UI
9.2 伪代码
async function runClassification() {
  const items = extractHistoryItems()
  const normalizedItems = normalizeItems(items)
  const clusters = await clusterItems(normalizedItems)

  const labeledClusters = await Promise.all(
    clusters.map(cluster => labelClusterWithLLM(cluster, normalizedItems))
  )

  const finalClusters = labeledClusters.map(cluster =>
    cluster.label ? cluster : applyFallbackLabel(cluster, normalizedItems)
  )

  renderPanel(finalClusters, items)
}
10. LLM 设计
10.1 LLM provider 要求

实现层应支持 OpenAI-compatible API，至少支持：

baseURL 配置
apiKey 配置
model 配置
推荐接口形态
type LLMConfig = {
  baseURL: string
  apiKey: string
  model: string
}
10.2 Prompt 设计
System Prompt
你是一个内容分类助手。你的任务是根据一组B站历史记录标题，为该组内容生成一个简洁、稳定、可读的中文分类标签名。

要求：
1. 标签名必须像人类整理出来的目录名，而不是一句话。
2. 标签名应简洁，建议4到12个中文字符。
3. 标签名应概括这组内容的共同主题，而不是罗列关键词。
4. 不要输出“最近看的内容”、“一些视频”、“其它”之类无信息量名称。
5. 不要照抄某一条标题。
6. 优先输出类似：
   - AI编程工具
   - 日本旅行攻略
   - 羽毛球训练
   - 财经热点
   - 本地模型部署

你必须返回JSON，格式如下：
{
  "label": "分类名",
  "description": "一句话描述",
  "confidence": 0.0
}
User Prompt 模板
下面是一组来自B站历史记录页面的内容标题，它们已经被聚为一类。请基于这些标题生成该类内容的中文分类标签名。

标题列表：
{{titles}}

高频关键词：
{{keywords}}

要求：
- 输出一个最适合的分类标签名
- 标签名简洁、自然、像目录名
- 不要输出过于宽泛的名称
- 不要简单拼接多个关键词
- 必须返回JSON
10.3 LLM 输入构造策略
输入条目数量限制

每个 cluster 最多取：

代表性标题 5~10 条
高频关键词 3~8 个
代表性标题选择策略

优先选：

cluster 内长度适中且信息量高的标题
去重后的标题
排除极短、极噪声标题
10.4 输出解析

实现中必须：

尝试 JSON parse
校验 label 是否存在且非空
校验 confidence 是否在 0~1 范围
若失败，则触发 fallback
11. Fallback 命名策略

当 LLM 不可用、返回异常、或结果质量差时，使用兜底命名。

11.1 触发条件
HTTP 请求失败
JSON 解析失败
label 为空
label 长度过长或过短
label 命中黑名单
confidence 低于阈值（可选，如 < 0.4）
11.2 fallback 策略
方案一：规则词典
[
  { match: ["cursor", "copilot", "claude", "agent"], label: "AI 编程工具" },
  { match: ["日本", "东京", "大阪", "京都"], label: "日本旅行" },
  { match: ["羽毛球", "发球", "步伐", "杀球"], label: "羽毛球训练" },
  { match: ["显卡", "cuda", "4090", "部署"], label: "本地模型部署" }
]
方案二：关键词拼接

若规则未命中：

取高频关键词前 2 个
输出 关键词1 / 关键词2
12. 配置项
type PluginConfig = {
  llm: {
    baseURL: string
    apiKey: string
    model: string
    timeoutMs: number
  }
  clustering: {
    minClusterSize: number
    maxClusterCount?: number
  }
  labeling: {
    maxTitlesPerCluster: number
    minConfidence?: number
  }
}
默认建议
const defaultConfig = {
  llm: {
    baseURL: "",
    apiKey: "",
    model: "gpt-4.1-mini",
    timeoutMs: 20000
  },
  clustering: {
    minClusterSize: 2
  },
  labeling: {
    maxTitlesPerCluster: 8,
    minConfidence: 0.4
  }
}
13. 错误处理
13.1 DOM 提取失败
提示“未能识别历史记录条目”
不崩溃
允许重试
13.2 聚类失败
记录错误日志
将所有条目放入单一分组或未分类
13.3 LLM 失败
走 fallbackLabel
UI 不应卡住
13.4 渲染失败
保底显示原始标题列表
可在面板显示错误状态
14. 验收标准
14.1 功能验收
在 B 站历史记录页可以成功识别并提取当前已加载条目
点击“开始整理”后可生成至少一个聚类结果
每个聚类都有分类名
分类名优先由 LLM 生成
LLM 失败时系统仍可展示 fallback 标签
用户可展开聚类查看内部条目
14.2 结果质量验收
分类名整体可读，不出现大面积无意义标签
大多数同主题视频能聚在一起
分类名长度合理
同一批输入下，多次执行结果应基本稳定
14.3 工程验收
代码模块边界清晰
LLM 调用封装独立
Prompt 与业务逻辑分离
支持切换模型和 baseURL
所有关键步骤有日志
15. 开发建议
15.1 实现顺序
先实现 DOM 抽取
再实现本地聚类
再接入 LLM 标签命名
最后做 UI
15.2 调试建议
先把抽取结果打印出来
再把聚类结果打印出来
最后再接 LLM
不要一开始就把所有问题混在一起
15.3 推荐优先级

MVP 成败主要取决于三件事：

标题抽取得稳定
聚类不要太碎
LLM 命名要稳定可读
16. 未来扩展方向（非本期）
支持滚动加载更多历史记录
支持时间范围筛选
支持长期兴趣总结
支持用户手动重命名分类
支持分类缓存
支持更多 B 站页面，如收藏夹、稍后再看
支持多站点视频内容整理
17. 给 Cursor 的实现指令

请按照以下原则实现：

使用 TypeScript
代码模块化，按抽取、聚类、LLM、UI 分层
先保证最小可运行版本
LLM 部分使用 OpenAI-compatible API 封装
输出必须包含：
DOM 抽取器
聚类模块
LLM labeler
fallback labeler
右侧面板 UI
所有核心流程都要可单独调试
对 LLM 返回做严格 JSON 校验
保留必要注释，但不要过度堆砌样板代码