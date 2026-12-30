# 《仓鼠骑游中国史》（v0.3.1 · 全史满贯版）

一款手绘水彩绘本风格的互动式中国历史骑行漫游应用（支持 Web / PWA / Android APK）。跟着骑着迷你单车的小仓鼠「阿仓」，从上古三皇五帝一路骑行至 1949 开国大典，完整穿越 **6 大幕、20 个朝代、321 个历史场景长卷**。

## 核心特色

- **全史 20 朝 · 321 个完整历史场景**：25 座时代主站 + 296 幕独立历史事件长卷，覆盖政治转折、文化科技与寻常百姓的烟火日常，配真实史籍原典出处与两级「一级朝代 → 二级事件」目录。
- **电影级多层视差手绘水彩长卷**：3,665 项水彩绘本美术资产与 2,404 个实景互动热点；全部人物热点均配备第一人称内心独白气泡、多轮交互对话、4 节史实考据与博物馆馆藏链接。
- **动态仓鼠主角「阿仓」**：22 套时代皮肤与 8 种情绪表情动态骨骼（眨眼、微笑、悲伤落泪、惊恐汗珠、冬雪呼气白雾、点击挥手欢呼）。
- **全屏动态封面 + 幕末考官与 321 枚唯一徽章**：每站卷尾由「太史老爷爷」提灯出题（全库 963 道史实选择题），全部答对点亮该幕专属不重名徽章；个人中心支持昵称、称号、筛选搜索与 `HS1_` 学籍存档码换机防丢，支持生成纪念长卷海报。

## 快速运行（零依赖，无需 `npm install`）

只需本机安装 **Node.js（v18+）**，克隆后直接运行即可游玩（修改 `src/` 代码后刷新页面实时生效）：

```bash
git clone git@github.com:ctwww/hamster-china-history.git
cd hamster-china-history
node scripts/dev-server.mjs
```

随后浏览器打开 `http://127.0.0.1:4173/`。

> 也可使用 `npm run dev` 启动。仓库已包含全库 321 站与 22 套仓鼠皮肤的完整 WebP 运行时资产，克隆完成即可直接体验、换皮与二次开发。

## 继续开发与打包（Web / Android APK）

首次打包或构建前安装开发依赖：

```bash
npm install
```

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 启动本地开发服务（`http://127.0.0.1:4173/`） |
| `npm run build` | 构建标准静态 Web 站点到 `dist/` |
| `npm run build:single` | 构建单文件版 `dist/single.html` |
| `npm run android:apk` | 构建并同步 Capacitor，打包 Android APK 至 `dist/hamster-china-history.apk`（需配置 JDK 21、Android SDK 及 `android/local.properties`） |

## 内置质量校验门禁

```bash
# 校验 20 朝 321 条历史事件总目规范
node scripts/art-pipeline/validate_catalog.mjs

# 校验全库 321 站资产完整性、热点几何防糊脸/防重叠与敏感词
node scripts/art-pipeline/validate_all_events.mjs

# 独立执行全仓敏感词门禁校验
node scripts/art-pipeline/validate_sensitive_words.mjs
```

## 目录结构

```text
├── index.html                  # 应用入口页
├── src/
│   ├── main.js                 # 主入口与 60fps 主循环
│   ├── core/                   # 注册表、状态机、巡游调度、本地存档
│   ├── engine/                 # 多层视差渲染器、仓鼠骨骼、LRU 资产加载器
│   ├── ui/                     # 封面、HUD、两级朝代目录、考官与个人中心、海报生成
│   ├── audio/                  # 配乐与音效引擎
│   └── content/                # 25 主站、296 独立事件、321 事件总目、963 题库与徽章
├── assets/
│   ├── stations/<站id>/        # 各站 scene.json 与 WebP 运行时美术资产
│   ├── hamster/skins/          # 22 套仓鼠皮肤与骨骼配置
│   ├── shared/                 # 公共美术与太史考官立绘
│   └── ui/                     # 全屏封面图
├── scripts/                    # 开发服务器、构建脚本与美术/质检自动化管线
├── docs/                       # 按版本归类的文档中心（docs/README.md）
│   ├── v0.3.1/                 # 【当前版】PRD、技术架构、美术规范、321 站总目与 26 份分镜剧本
│   └── archive/v0.3-25-stations/ # 【历史归档】初版 25 站规划文档
└── android/                    # Capacitor Android 原生工程
```
