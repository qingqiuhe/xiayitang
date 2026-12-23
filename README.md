# 下一趟 · 单板滑雪自学 Web 应用

> 每次上雪只带走一个练习重点。滑完说清发生了什么，下一趟就知道该观察哪里。

面向成年单板滑雪自学者的移动端优先渐进式 Web 应用（PWA），覆盖 **F01–F06** 核心能力与完整 **5 阶段 24 节课程**（`A1`–`A4`、`B1`–`B4`、`C1`–`C5`、`D1`–`D5`、`E1`–`E6`），现版本 **`v1.0.0`**。

## 主要功能

- **首页与问题检索（F01）**：按固定优先级展示 ① 先暂停安全提示 → ② 继续上次练习 → ③ 我遇到的问题（实时检索，支持同义词命中；未收录描述引导选择阶段，不做动作诊断）→ ④ 按顺序学（支持 `全部 / 准备 / 停板 / 单弯 / 控速 / 进阶` 阶段筛选；`E6` 反脚基础单列独立前置条件）。
- **交互式动作拆解（F02）**：每课配备俯视雪道 SVG 路线对比图（虚线对比 vs 实线参考 + 方向箭头 + 节点标记），支持播放/暂停、三阶段切换、方向键单步、`prefers-reduced-motion` 静态步进与文字替代说明。
- **原创动态拆解与离线语音（F03）**：
  - 公开包仅含原创摘要、自制图解与 CASI 教材页码索引，**不打包任何第三方视频、视频截图或教材 PDF**。
  - 全部 24 节课内置原创动态拆解演示（双轨迹同步动画 + 实时板刃 / 朝向 / 重心 HUD + 分秒字幕 + 进度条 + 重播 / 0.75 倍速 / 循环）。
  - 96 段讲解配音由 Fish Audio（`s3-pro-free` / 官方音色 `Adrian`）预合成并随课程按需离线缓存（`public/audio/`），播放失败时自动降级至浏览器 `speechSynthesis`。
- **离线雪场卡（F04）**：主要正文全端 `>= 18px`，主触控区 `>= 48×48px`，适配 `320px–430px` 手机竖屏无横向滚动。保存前展示大小、包含与不含项，经 CacheStorage 读回校验后才显示“已离线”。
- **确定性复盘推荐与安全优先（F05）**：离线可运行，每课均含“没把握随时停住”与“没看清”。“没把握随时停住”触发全局安全暂停，跨课/刷新/断网均不可绕开，需逐项勾选 3 个条件后恢复。
- **本地记录管理（F06）**：练习记录与偏好仅存本机 `localStorage`（与教材 CacheStorage 分开管理），支持防连点写入、撤销最近一趟、筛选、JSON 导入/导出及两步清除。

## 目录结构

- `src/styles/` — 模块化 CSS（由 `index.css` 按层叠顺序 `@import`）
- `src/hooks/` — `useHashRoute`、`useOfflineState`、`useLessonPack`、`useExplainerAudio`、`useReducedMotion`
- `src/pages/` — `HomePage`、`LessonPage`、`SnowCardPage`、`LogPage`
- `src/components/` — `Header`、`SlopeDiagram`、`ExplainerModal`、`ExplainerHud`、`DataManagementPanel` 及各弹窗
- `src/engine/` — 推荐、检索、存储、离线校验、轨迹几何计算
- `tests/` — Vitest 单元测试与 `jsdom` React UI 测试

## 常用命令

```bash
npm install           # 安装依赖
npm run build:lessons # 校验 24 节课程并生成 public/lessons/*.json
npm run build:audio   # 增量调用 Fish Audio 预合成缺失离线语音 MP3
npm run dev           # 启动本地开发服务器
npm run typecheck     # TypeScript 类型检查（tsc -b --noEmit）
npm run lint          # Oxlint 静态检查
npm run test          # 运行 Vitest 全部测试（含路由与 jsdom UI 测试）
npm run check         # 一键执行 build:lessons + typecheck + lint + test
npm run build         # 生产构建
npm run audit:bundle  # 审计 dist/ 无违规媒体、本机路径或密钥泄漏
npm run preview       # 启动生产预览服务器（端口 4173）
```

## 安全与使用边界

本应用仅面向成人在开放、压过雪的常规雪道上自学练习，不含未成年人教学、野雪、公园或竞速。仅作练习观察记录，不认证滑行水平，不判断雪道此时是否安全，不替代现场教练；阶段与检查点为产品编排，非 CASI 官方考级标准。
