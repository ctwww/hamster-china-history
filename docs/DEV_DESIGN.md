# 《仓鼠骑游中国史》技术架构与开发文档（DEV_DESIGN）

> 对应需求文档：[docs/PRD.md](./PRD.md)（v0.3）  
> 文档版本：v0.1  
> 更新日期：2026-12-18

---

## 1. 架构设计目标

本项目的核心工程目标只有三条：
1. **数据与插件驱动，极易扩展**：引擎层与具体朝代/历史事件完全解耦。无论是新增一整个朝代站点、在两个站点之间**插队塞入一个新历史事件**、在已有站点内**追加一段子事件与独立 BGM**，还是替换仓鼠新衣冠/外部 MP3 配乐，都只需新增配置或独立插件文件，**无需修改主引擎代码**。
2. **绘本级视觉与 15 分钟流畅巡游**：纯原生 HTML5 Canvas 2D 分层渲染（静态背景按站离屏缓存 + 动态历史事件/天气粒子层 + 仓鼠与专属矮身弯梁车实时骨骼动画），桌面与移动端均稳定 60fps。
3. **轻量交付、双形态发布**：开发期采用**零构建原生 ES Modules** 秒开预览；发布期支持打包为常规静态站点，也可一键打包为**单文件 `dist/single.html`**（体积 < 900 KB，直接上传知乎 AI Works / CloudBase 或本地双击运行）。

---

## 2. 技术栈与运行环境

| 层级 | 选型 | 理由 |
| :--- | :--- | :--- |
| 运行时与渲染 | 原生 ES Modules + HTML5 Canvas 2D + Web Audio API | 零框架包袱、体积小、单文件友好、控制每一帧像素与音符 |
| 本地开发服务 | 极简 Node 静态服务器（`scripts/dev-server.mjs`，无第三方依赖） | 本机 Node v23 直接运行，改完代码刷新浏览器即见结果 |
| 打包与单文件化 | `esbuild`（单二进制极轻依赖）+ `scripts/build-single.mjs` | < 30ms 将模块化 ESM 打包内联为标准 `dist/` 与单文件 `dist/single.html` |
| 数据存档 | `localStorage`（带 schema 版本号） | 自动保存已访站点、已读热点、印章、音量与巡游偏好 |
| 字体策略 | 优雅中文字体栈（思源宋体/宋体/楷体/系统圆润无衬线回退） | 不强绑定单一外部 CDN，离线双击打开依然美观 |

---

## 3. 目录结构规划

```text
hamster-china-history/
├── docs/
│   ├── PRD.md                        # 产品需求文档（6幕 · 25站 · 15分钟 · 沧桑史诗）
│   └── DEV_DESIGN.md                 # 本文档：架构与开发规范
├── index.html                        # 应用入口壳（Canvas + 轻量国风 UI 层 + PWA/移动端安全区）
├── manifest.webmanifest              # PWA 应用清单（支持 Android/iOS 添加到主屏幕全屏运行）
├── sw.js                             # PWA 离线缓存 Service Worker
├── capacitor.config.json             # Capacitor 原生壳配置（随时一键生成 Android APK / iOS IPA）
├── src/
│   ├── main.js                       # 启动装配：加载内容注册表 → 初始化引擎与 UI
│   ├── core/
│   │   ├── registry.js               # 【扩展核心】站点/快闪事件/服饰/BGM 中央注册表与排序器
│   │   ├── store.js                  # 全局响应式状态机（骑行/停靠/微剧情/巡游/存档）
│   │   ├── timeline.js               # 【15分钟巡游调度器】自动按权重分配时长与触发站内事件节拍
│   │   └── storage.js                # localStorage 存档与版本迁移
│   ├── engine/
│   │   ├── viewport.js               # 虚拟画布 1280x720 自适应坐标与缩放管理
│   │   ├── renderer.js               # Canvas 2D 四层渲染管线（缓存背景/动态事件/角色/风化光效）
│   │   ├── painter.js                # 【通用国风动画画具库】屋檐/城垣/山水/树石/纸纹/灯火/烽烟绘制基元
│   │   ├── particles.js              # 天气与情绪粒子（雪/雨/落叶/沙尘/纸卷/火花/礼花/白鸽）
│   │   ├── hamster-rig.js            # 【仓鼠与专属矮身弯梁车】骨骼动画 + 服饰/披风/车饰插槽系统
│   │   └── poster.js                 # 通关纪念「华夏廿五朝行旅长卷」PNG 海报生成器
│   ├── audio/
│   │   ├── audio-engine.js           # 双层配乐调度：外部音轨优先 + Web Audio 合成回退 + 1.8s Crossfade
│   │   ├── synth.js                  # 民族乐器程序化合成器（陶埙/编钟/古琴/琵琶/竹笛/洞箫/二胡/京胡/战鼓/钢琴/铜管）
│   │   ├── scores.js                 # 内置各朝代与事件 BGM 乐谱定义
│   │   └── audio-manifest.js         # 【外部音轨挂载口】随时给任意站/事件绑定自定义 MP3/OGG
│   ├── ui/
│   │   ├── styles.css                # 宣纸/朱砂/印章风响应式样式（100dvh 适配桌面与移动端）
│   │   ├── hud.js                    # 展签、自动生成的互动参数控件、15 分钟巡游控制条、曲目铭牌
│   │   ├── timeline-bar.js           # 底部六幕时间轴与朱红/风蚀印章显示
│   │   ├── observe-modal.js          # 「观察」热点浮标与四段式史实解读弹窗
│   │   └── codex-drawer.js           # 「史册图鉴」全站与延伸词条索引抽屉
│   └── content/                      # 【纯内容层：按幕组织，插拔不影响引擎】
│       ├── wardrobe.js               # 仓鼠各朝代服饰、披风、车头挂件、腮帮彩蛋绘制插件
│       ├── glossary.js               # 史册延伸词条库
│       ├── stations/
│       │   ├── act1/                 # 01 三皇五帝 ~ 04 春秋战国
│       │   ├── act2/                 # 05 秦 ~ 10 南北朝
│       │   ├── act3/                 # 11 隋 ~ 16 南宋与元
│       │   ├── act4/                 # 17 明初 ~ 20 清前期
│       │   ├── act5/                 # 21 晚清 ~ 24 抗战与胜利
│       │   ├── act6/                 # 25 1949 开国大典
│       │   └── index.js              # 汇总导入所有内置站点
│       └── extensions/               # 【专属扩展目录】你随时新增的历史事件/站点放这里！
│           └── README.md             # 新增事件速查模板
├── assets/
│   └── audio/                        # （可选）放置外部真实 MP3/OGG 配乐，按需懒加载
├── scripts/
│   ├── dev-server.mjs                # 本地零依赖开发预览服务
│   └── build-single.mjs              # 打包为 dist/ 与单文件 dist/single.html
└── package.json
```

---

## 4. 核心架构：四大「加新内容」扩展口子

为了让你后续有任何新想法（新朝代、新战役、新奇趣事件、新服饰、新音乐）都能**几分钟内无侵入接入**，系统预留了四大标准扩展口子：

### 口子 1：声明式站点注册与「自动插队」（`registry.js`）
每个站点是一个独立 JS 对象，通过 `registerStation(def)` 注册。注册表支持 `order` 与 **`insertAfter`（插队锚点）**：
- **自动重排与编号**：如果你在 `src/content/extensions/` 里新建一个文件，写 `insertAfter: '13-tang-changan'`，引擎会自动把它插在「盛唐长安」与「安史之乱」之间，自动分配展示序号（`14 / 26`）、自动归入目标幕次、自动加入底部时间轴、自动计入 15 分钟总巡游权重与通关长卷海报，**零代码侵入**。
- **覆盖模式（`override`）**：若想微调某内置站点的文案或参数，只需注册同 `id` 并设 `override: true`。

```js
// 示例：src/content/extensions/li-bai-changan.js
registerStation({
  id: 'li-bai-changan',
  insertAfter: '13-tang-changan', // 自动插在盛唐长安之后，无需改主流程！
  act: 3,
  title: '诗仙挥毫',
  subtitle: '盛唐余韵 · 兴庆宫',
  yearLabel: '天宝初年（约 742）',
  region: '长安 · 沉香亭',
  mood: 'prosperous',             // 'prosperous' | 'turbulent' | 'dawn'
  tourWeight: 0.9,                // 巡游时长权重（1.0 ≈ 34秒，引擎自动归一化到 15 分钟）
  quote: '云想衣裳花想容，春风拂槛露华浓。',
  audio: {
    main: 'tang-guqin-yun',       // 事件主配乐 ID
  },
  hamster: {
    outfit: 'tang-robe',
    accessory: 'wine-gourd',
    cheek: 'pastry',
    mood: 'happy',
  },
  controls: [ /* 声明的滑块/开关，HUD 会自动渲染，不用手写 DOM */ ],
  hotspots: [ /* 观察热点数组，自动渲染四段式解读弹窗 */ ],
  drawBackground(ctx, kit, state) { /* 画静态底稿（引擎自动离屏缓存） */ },
  drawDynamic(ctx, kit, state) { /* 画动态事件、人物与历史转折演出 */ },
});
```

### 口子 2：站内「事件节拍（Beats）」与「快闪事件（Flash Events）」
为了支撑**“同一站内盛世 → 战乱/战役转折”**以及**“随时追加一段小历史事件”**，设计了两个轻量事件机制：

1. **站内多节拍（`beats[]`）**：
   - 一个站点可以拆成多个连续或可触发的 `beat`（事件段），例如第 14 站「北宋·汴京烟火与靖康风雪」包含：
     - `beat 0`（`range: [0, 0.48]`）：汴京白昼与华灯夜市（BGM：`song-bianjing`）
     - `beat 1`（`range: [0.48, 1.0]`）：靖康漫天风雪与岳家军抗金旌旗（BGM 自动 1.8s Crossfade 切至 `jingkang-snow`，仓鼠自动披上风雪披风并点亮暖黄小灯，天气粒子自动切为大雪）
   - 后续只要往任意站点的 `beats` 数组或扩展钩子 `registerStationPatch(stationId, { extraBeats })` 里追加一个节拍，巡游到对应进度或用户点击触发按钮时就会自动演出该历史事件。

2. **快闪历史事件（`registerFlashEvent`）**：
   - 适合 10–15 秒的突发奇想小彩蛋（如「赤壁借东风瞬间」「张衡候风地动仪」「苏轼黄州做东坡肉」），只需填写 `insertAfter: '<stationId>'`，骑行路过两个主站之间时会自动弹出一段轻快的动画过场与短配乐，不打断主线结构。

### 口子 3：参数化国风动画画具库 + 仓鼠插槽系统
为避免写新场景时从零画瓦片/雪花/战旗导致画风跑偏或代码臃肿，把高频视觉元素沉淀为两大可复用模块：

1. **国风画具库 `src/engine/painter.js`（`kit`）**：
   - **自然与建筑**：`drawMountainLayer`（远山青绿/水墨）、`drawPalaceRoof`（飞檐斗拱庑殿顶）、`drawCityWall`（夯土/青砖长城与城垛）、`drawBridge`（虹桥/赵州石拱）、`drawRiver`（江涛波光）、`drawPineAndWillow`（松柳竹梅）；
   - **战争与沧桑基元**：`drawWarBanner`（猎猎战旗）、`drawBeaconSmoke`（烽火狼烟）、`drawAncientShip`（楼船/福船/宝船）、`drawSteamTrain`（蒸汽机车）、`drawWeatheringOverlay`（古画卷泛黄边、残阳暗角、风化宣纸纹理）；
   - **配色盘**：内置中国传统色板（朱砂、石青、石绿、藤黄、天青、黛蓝、赭石、玄黑），直接按名取色，保证 25+ 站视觉像同一位美术总监画出来的。

2. **仓鼠与专属自行车插槽（`hamster-rig.js` + `wardrobe.js`）**：
   - **固定骨骼层**：精确解算仓鼠圆润梨形身体、呼吸起伏、圆耳摆动、腮帮鼓起、小短腿贴合前置短曲柄的真实圆周蹬踏、圆臀随踏频左右摇摆、矮身微笑弯梁车架 + 小轮胖胎减震。
   - **开放注册插槽**：
     - `registerOutfit(id, drawFn)`：任意朝代新服饰（如秦甲、汉曲裾、宋襕衫、明飞鱼服、民国学生装）；
     - `registerBikeAccessory(id, drawFn)`：车头挂件（花灯、暖黄风灯、小灯笼、酒葫芦、海螺、小五星红旗）；
     - `hamster.mood` 枚举：`'happy' | 'curious' | 'solemn' | 'brave' | 'cheerful'`（盛世欢快 vs 乱世静观沧桑，自动控制耳朵角度、眼神、披风摆动与车灯开关）。

### 口子 4：双层自适应 BGM 引擎（`audio-engine.js` + `audio-manifest.js`）
- 每个站点及每个站内 `beat` 只需声明一个 `audioId`：
  - **外部真实音轨优先**：若在 `audio-manifest.js` 中为该 `audioId` 配置了 `url`（如 `./assets/audio/an-lushan.mp3`），引擎按需懒加载流式播放；
  - **内置 Web Audio 合成器自动兜底**：未配置外部音频、或离线单文件模式时，自动播放 `scores.js` 中为该朝代/事件编排的民族乐器合成乐谱（覆盖陶埙、编钟、古琴、琵琶、竹笛、洞箫、二胡、京胡、战鼓、钢琴、铜管等音色）；
  - **平滑切歌（Crossfade）**：无论跨站还是同站内 `beat` 切换，双增益节点执行 **1.8 秒 Crossfade**，右上角自动浮现半透明「曲目铭牌」。

---

## 5. 核心子系统详细设计

### 5.1 虚拟画布与四层渲染管线（`renderer.js`）
统一采用 **`1280 × 720` 虚拟逻辑画布**（配合 `devicePixelRatio` 高清缩放），地面骑行基准线固定在 `GROUND_Y = 545`（方便所有场景、建筑与观察热点按归一化坐标 `[0..1, 0..1]` 对齐）。

每帧渲染严格分 4 层：
1. **Layer 1 · 离屏缓存背景层（Static BG Cache）**：
   - 每个站点的静态远景山水、城郭轮廓、建筑主体按当前参数量化值缓存到离屏 Canvas，骑行与停靠时仅 `drawImage` 贴图并视差滚动，极大降低 CPU/GPU 开销。
2. **Layer 2 · 历史事件动态层（Scene Dynamic Layer）**：
   - 响应本站互动参数（`param` 0..1）与当前 `beat` 进度：绘制行进的车马/驼队/楼船/蒸汽机车、亮起的夜市灯火、甲骨显字、升起国旗、漫天风雪/落叶/烽烟粒子。
3. **Layer 3 · 仓鼠与专属自行车层（Hamster & Mini-Bike Rig）**：
   - 实时计算车速、上下坡倾角、胖胎弹性形变、短曲柄脚踏坐标 → 反向动力学（IK）解算仓鼠短腿膝盖角度确保小肉爪**严丝合缝踩在踏板上** → 叠加服饰、披风风动、车头挂件、腮帮彩蛋与乱世暖黄车灯光晕。
4. **Layer 4 · 氛围光影与风化层（Atmosphere & Film Layer）**：
   - 盛世暖光晕/灯火柔光 vs 乱世残阳暗角、风雪颗粒、轻微宣纸肌理与画面呼吸感。

### 5.2 仓鼠与专属矮身弯梁车骨骼参数规范（`hamster-rig.js`）
为保证仓鼠“坐得稳、蹬得到、圆得可爱”，在骨骼代码中固化以下黄金比例（以车体局部原点为两轮中轴地面中心）：
- **前后小胖胎轮径**：前轮 `R_front = 24`，后轮 `R_rear = 27`（轴距 `118`），胖胎厚 `7.5`；
- **超低跨步微笑弯梁**：主梁最低点贴近轮轴上方 `y = -26`，彻底避开仓鼠圆肚皮；
- **中轴与短曲柄**：五通位置 `(0, -27)`，短曲柄臂长 `L_crank = 13`，宽面防滑踏板；仓鼠腿长按两段式 IK（大腿 `19` + 小腿 `18`）精确绑定到左右踏板；
- **圆弧软车座与微翘靠托**：中心 `(-32, -62)`，宽大圆润托住仓鼠梨形臀部；
- **高挑微后掠小弯把**：立管抬高至 `(+36, -86)` 向后微弯至 `(+24, -84)`，让仓鼠短前爪自然扶把、直立上身抬头看世界；
- **动态细节**：踩踏相位 `pedalAngle` 驱动车轮旋转 + 链条流动 + 臀部微摆（`±2.5°`）+ 耳朵延迟弹性晃动；乱世 `solemn` 状态下自动降速 15%、点亮车头暖黄光晕。

### 5.3 15 分钟沉浸式巡游调度器（`timeline.js`）
- **自动时长分配**：系统读取注册表中全部已启用站点（默认 25 站），按每站 `tourWeight`（普通站 `1.0`，盛世/大战役双阶段站 `1.25–1.4`）归一化分配，加上开场序幕（20s）与终章庆典（40s），自动将总时长精准锁定在 **900 秒（15 分钟）** 左右。
- **单站微剧情状态机**：
  1. `ARRIVING`（0%–8%）：仓鼠骑入本站停靠点，展签渐显，BGM 平滑淡入；
  2. `ACT_1`（8%–48%）：演前半段历史风貌（如汴京点亮夜市 / 东汉纸卷飞扬），自动展示 1 个观察热点提示；
  3. `TURNING_POINT`（48%–88%，仅双阶段站触发）：自动平滑拨动本站核心参数，天气/色调与第二段事件 BGM（Crossfade）切入（如靖康风雪降临、安史残月升起、1945 破晓）；
  4. `DEPARTING`（88%–100%）：仓鼠轻摇铜铃（乱世站微静音），加速骑向下一站。
- **随时接管**：用户按空格、点互动滑块或切站时，巡游自动平滑暂停并交还控制权；支持 `1x / 1.5x / 2x` 倍速与跳站。

### 5.4 存档与数据 Schema（`storage.js`）
`localStorage` Key：`hamster_china_history_v1`
```json
{
  "schemaVersion": 1,
  "visitedStations": ["13-tang-changan", "14-an-lushan"],
  "readHotspots": { "14-an-lushan": [0, 1] },
  "stamps": ["13-tang-changan"],
  "settings": {
    "bgmEnabled": true,
    "sfxEnabled": true,
    "bgmVolume": 0.65,
    "tourSpeed": 1,
    "quality": "high"
  }
}
```

---

## 6. 构建与发布命令（`package.json`）

```bash
# 1. 本地实时预览（零构建，改完刷新即见）
npm run dev

# 2. 构建标准静态站点（支持挂载 assets/audio 外部音轨）
npm run build

# 3. 打包为单文件 HTML（dist/single.html，可直接上传知乎 AI Works 或双击直开）
npm run build:single

# 4. 打包 Android APK / iOS IPA（首次需本机安装 Android Studio / Xcode）
npx cap add android && npx cap sync android
npx cap add ios && npx cap sync ios
```

---

## 6.5 三端适配规范（浏览器 / 手机 / 平板 Android & iOS）

为确保一套代码在**桌面浏览器、Android 手机/平板、iOS 手机/iPad** 上都具备原生级体验，底座强制遵守以下 5 条规范：
1. **安全区（Safe Area）全覆盖**：`index.html` 设置 `viewport-fit=cover`，所有顶栏展签、右上工具栏、底部时间轴均通过 `env(safe-area-inset-top/bottom/left/right)` 避开刘海屏、灵动岛与底部手势条。
2. **手机竖屏 & 平板/桌面横屏双布局**：
   - 宽屏 / 平板横屏（`aspect >= 1.15`）：全画幅 1280×720 横向长卷，展签在左上、工具在右上、六幕时间轴贴底；
   - 手机竖屏（`aspect < 1.0`）：自动收紧顶栏展签为半透明精简卡，底部踏板按钮放大至拇指热区（≥ 64px），时间轴改为可横向惯性滑动，Canvas 自动按智能裁切居中主角与历史事件视觉焦点，不变形不遮挡。
3. **触屏手势零冲突**：踏板按钮与画布设置 `touch-action: none` 与 `-webkit-user-select: none`，长按踩踏不会误触 iOS 放大镜、文字选中或下拉刷新。
4. **移动端音频手势解锁**：`AudioEngine` 在首次 `pointerdown / touchend / click`（例如点击封面「踩踏出发」或「开启 15 分钟巡游」）时自动 `resume()` `AudioContext`，彻底解决 iOS Safari / Android WebView 首屏无声问题。
5. **离线路径兼容**：全部静态资源采用相对路径，支持 `file://`、`capacitor://localhost`（iOS）与 `https://localhost`（Android WebView）无差异加载。

---

## 7. 给你的「新增历史事件」速查指南

> **开工前必读**：新事件的文案与分镜一律先过两道规范——
> 1. `docs/ART_GUIDE.md` 第 3 节 **规范 0「【铁律中的铁律】全链路严格规避敏感词」**：禁用词表、良性词组、适用范围（生图 Prompt / 剧本 / 题签文案 / 独白对话 / 注释）与机械门禁 `scripts/art-pipeline/validate_sensitive_words.mjs` 见该节；豁免仅限史籍原典 `classicQuote.text` 与顶层 `quote`；
> 2. `docs/ART_GUIDE.md` 第 10 节 **「唐朝样板批确立的五条创作铁律（v3）」**：Style-Anchor 锁画风、L2 全幅连续天际线、纯二维平视正立面 + 人体比例上限、一事件一个经典定格、「先剧本后画图」。
>
> 分镜剧本请先落到 `docs/drama-scripts/<朝代>-n-drama-script.md`，并跑一遍 `node scripts/art-pipeline/validate_sensitive_words.mjs` 自检 0 hard，经导演审定后再进入生图与内容编排。

未来项目跑起来后，你随时想加一个新历史事件或新战役，只需要 3 步（不超过 5 分钟）：
1. 在 `src/content/extensions/` 下新建一个文件（例如 `my-event.js`）；
2. 调用 `registerStation({ id, insertAfter: '某已有站id', ... })` 插入一个完整新站，或调用 `registerFlashEvent({ id, insertAfter: '某已有站id', ... })` 插入一个 12 秒快闪事件，或调用 `registerStationPatch('某已有站id', { extraBeats: [...] })` 往已有朝代里追加一段子事件；
3. 在 `src/content/extensions/index.js` 里导出它——刷新页面，时间轴、站号、15 分钟巡游总时长、BGM 切换与通关长卷海报**全部自动生效**。

---

## 8. 实施计划（与 PRD 里程碑对齐）

### Phase 1：引擎底座 + 仓鼠专属车 + 3 个高反差样板站（MVP，首要落地）
- 完整搭建目录结构、开发服务器、单文件构建脚本、`registry`/`timeline`/`store`/`renderer`/`hamster-rig`/`audio-engine`/`ui`；
- 精细雕琢仓鼠「阿仓」与专属矮身胖胎弯梁车骨骼动画；
- 完整实现 **3 个反差样板站**：
  1. `13 盛唐 · 长安十二时辰`（盛世巅峰 + 燕乐 BGM + 昼夜灯市互动）
  2. `14 安史之乱 · 盛唐折断`（骤然沧桑 + 披风暖灯静观 + 悲壮慢琶 BGM + 霓裳化烽烟互动）
  3. `25 1949 开国大典 · 天安门新纪元`（压轴高潮 + 凯旋进行曲与 28 响礼炮 + 升旗与礼花互动 + 印章海报预览）
- 同时在时间轴上挂出全部 25 站的架构占位与完整史实元数据，确保 6 幕 25 站全局可浏览，且 `extensions/` 扩展机制实测可用。

### Phase 2：按幕分批补全其余 22 站场景、战役微剧情与专属 BGM
- 按第一幕 → 第二幕 → 第三幕 → 第四幕 → 第五幕顺序逐批精绘场景与历史事件动画、补齐双阶段事件 BGM 与仓鼠时代服饰。

### Phase 3：全量考据打磨、15 分钟巡游微调与单文件交付
- 逐站核对正史典籍、文物细节与延伸词条；
- 精调 15 分钟巡游呼吸感、移动端触控体验、通关长卷 PNG 海报与最终单文件打包验收。
