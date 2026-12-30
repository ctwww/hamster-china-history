# 扩展内容目录（随时加入你的新历史事件！）

只需在本目录新建一个 `.js` 文件，并在同目录 `index.js` 中 `import './你的文件名.js'`，**无需修改任何引擎代码**，时间轴编号、15 分钟巡游总时长、BGM 切换与通关长卷海报都会自动重排并生效。

## 方式一：在任意两站之间插队新增一个完整站点

```js
import { registerStation } from '../../core/registry.js';
import { drawSky, drawMountainRange } from '../../engine/painter.js';
import { GROUND_Y } from '../../engine/viewport.js';

registerStation({
  id: 'my-custom-event',
  insertAfter: '13-tang-changan', // 自动插在「盛唐长安」和「安史之乱」之间！
  act: 3,
  title: '诗仙挥毫 · 兴庆宫',
  subtitle: 'LI BAI IN CHANG\'AN',
  yearLabel: '唐天宝初年（约 742）',
  region: '长安 · 兴庆宫沉香亭',
  mood: 'prosperous',
  tourWeight: 1.0,
  tags: ['李白', '盛唐诗歌', '沉香亭'],
  quote: '云想衣裳花想容，春风拂槛露华浓。',
  dwell: '盛唐最浪漫的瞬间，连同满城牡丹与诗句，永远留在长安的记忆里。',
  audio: { main: '13-tang-changan' },
  particles: 'none',
  road: { topColor: '#7d6c5a', bottomColor: '#453b32', style: 'stone' },
  hamster: { outfit: 'tang-robe', wheelStyle: 'classic', mood: 'happy' },
  defaultParam: 0.5,
  controls: [
    { type: 'range', label: '诗兴大发', minLabel: '牡丹初绽', maxLabel: '挥毫成诗', hint: '拉动感受盛唐诗意。' },
  ],
  hotspots: [],
  drawBackground(ctx, kit) {
    drawSky(ctx, [[0, '#5a82a6'], [0.6, '#d6b68c'], [1, '#f4dfc0']]);
    drawMountainRange(ctx, kit.scrollX, { baseY: GROUND_Y - 12 });
  },
});
```

## 方式二：在两站之间插入 12 秒趣味「快闪历史事件」

调用 `registerFlashEvent({ id: 'dongpo-pork', insertAfter: '15-beisong', title: '快闪 · 东坡肉与苏轼', ... })`。

## 方式三：给已有朝代追加一段新子事件与专属 BGM

调用 `registerStationPatch('14-an-lushan', { extraBeats: [{ id: 'mawei', label: '马嵬坡秋叶', start: 0.72, mood: 'turbulent', audioId: '14-an-lushan', particles: 'leaves' }] })`。
