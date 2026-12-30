# 《仓鼠骑游中国史》技术架构与开发文档（DEV_DESIGN · v0.3.1）

> 对应需求文档：[docs/v0.3.1/PRD.md](./PRD.md)  
> 文档版本：**v0.3.1（全史 20 朝 · 321 站满贯架构）**  
> 更新日期：2026-12-30

---

## 1. 架构概览

项目采用 **零前端框架、纯原生 ESM + HTML5 Canvas 2D + Web Audio API** 架构，开发期零构建秒开，发布期通过 `esbuild` 打包为紧凑 IIFE 并由 Capacitor 封装为 Android APK。

| 层级 | 核心模块 | 职责说明 |
| :--- | :--- | :--- |
| **内容注册层** | `src/content/stations/`、`src/content/events/`、`src/content/catalog/`、`src/content/quizzes/` | 25 座主站 + 296 幕独立事件长卷 + 4 卷全史总目 + 21 份扩展题库（共 321 站 / 963 题） |
| **核心调度层** | `src/core/registry.js`、`store.js`、`timeline.js`、`storage.js` | 动态拓扑插队注册表、骑行物理与状态机、自适应巡游调度、`HS1_` 存档码编解码与版本迁移 |
| **渲染与骨骼层** | `src/engine/renderer.js`、`art-loader.js`、`hamster-rig.js`、`viewport.js`、`particles.js`、`poster.js` | 6.5 层电影多平面视差 Canvas 2D 渲染、LRU 资产加载、22 皮肤模块化骨骼、海报生成 |
| **交互界面层** | `src/ui/hud.js`、`timeline-nav.js`、`quiz-center.js`、`atlas-modal.js` | 全屏封面、HUD、一级朝代→二级事件两级目录、太史考官与 321 徽章个人中心 |
| **音频与工具链** | `src/audio/`、`scripts/build-single.mjs`、`scripts/art-pipeline/` | Web Audio 时代配乐与音效、WebP 瘦身打包、目录/资产/敏感词三道自动化门禁 |

---

## 2. 面向 321 站大规模的关键工程实现

### 2.1 动态拓扑插队注册表（`src/core/registry.js`）
- 二级独立事件通过 `registerStation({ id, insertAfter, ... })` 挂载到 25 座主站之后，`insertWithAnchors()` 采用动态循环上限 `Math.max(200, extras.length * 4 + 50)` 进行拓扑插队，支持 321+ 站零丢失（`DROPPED = 0`）按真实历史时序自动排布。

### 2.2 6.5 层多平面视差渲染管线（`src/engine/renderer.js`）
- 虚拟基准舞台 `1280×720`（`STAGE_W=1280, STAGE_H=720`，支持 3840px 三屏全景长卷与自适应视口缩放）。
- 自远及近分为：L0 天幕 → L1 远山城垣 → L1.5 地平线雾带 → L2 多速视差中远景（余弦无缝平铺）→ L2a 静态建筑长卷（分块脏版本缓存）→ L3 主题水彩路面 → L2b 人物层 → L4 动态氛围/粒子 → L4.5 前景掠影 → L5 主角仓鼠（绝对最顶层）→ L6 超前景画框 → L8 宣纸柔光与调色。

### 2.3 321 站规模下的三大运行时性能优化
1. **站点贴图 LRU 内存上限（`src/engine/art-loader.js`）**：将站点贴图缓存与常驻元数据/皮肤缓存分离，站点 LRU 缓存上限 **128 张（约 10 个完整站点）**，超出自动淘汰最久未用条目，防止长距离自动巡游导致移动端 WebView 内存溢出或长 GC 卡顿。
2. **静态人物分块免每帧重绘（`src/engine/renderer.js`）**：切站编译时预统计每个分块是否包含 `patrol` 巡游动画（`_frontBlockHasPatrol`），纯静态戏剧切片人物块命中版本号缓存即跳过 60fps 重复清屏重绘，大幅降低每帧画布填充开销。
3. **下一站空闲静默预热（`src/main.js` + `art-loader.js`）**：当骑行进度达到 `param >= 0.45` 时，通过 `requestIdleCallback` 静默预解码下一站 WebP 资产至 LRU 缓存，实现跨站平滑衔接。

### 2.4 仓鼠「阿仓」Modular Live Rig 3.0 骨骼（`src/engine/hamster-rig.js`）
- 22 套时代皮肤（`assets/hamster/skins/`）统一由 `rig.json` 驱动：独立旋转双轮、短腿袍下衔接与鞋底内缘裁切（`_computeLegAnkle` + `soleClipY`）、呼吸前倾躯干、绕颈部下巴点头的大圆头、同头零拼接 8 表情切换、实时眨眼与冬夜白雾气。

### 2.5 构建与资产策略（`scripts/build-single.mjs`）
- 本地开发目录保留全量无损 `.png` 母版与 `.webp` 运行时贴图；Git 仓库仅跟踪 `.webp` 运行时资产与极少数无 WebP 配对图，保持仓库轻快易克隆。
- `npm run build` 与 `npm run android:apk` 自动执行 WebP 运行时瘦身（跳过同名 `.png` 母版，体积缩减约 **88.3%**），保留全部 321 站高清画质。

---

## 3. 自动化质检门禁

每次改动内容、文档或美术配置后，执行以下三道门禁确保 100% 通过：

```bash
# 1. 事件总目四类统一铁律（20朝/321事件/命名/原典）
node scripts/art-pipeline/validate_catalog.mjs

# 2. 全库 321 站资产存在性、热点覆盖、零糊脸/零重叠与敏感词总检
node scripts/art-pipeline/validate_all_events.mjs

# 3. 全仓敏感词铁律门禁（含 docs/v0.3.1/drama-scripts 全部 26 份剧本，要求 hard=0, warn=0）
node scripts/art-pipeline/validate_sensitive_words.mjs

# 4. 同步刷新全史总目文档（输出至 docs/v0.3.1/HISTORY_EVENTS_CATALOG.md）
node scripts/art-pipeline/generate_catalog_doc.mjs
```
