// 虚拟画布与自适应视口（兼容浏览器、手机横竖屏与平板）
export const STAGE_W = 1280;
export const STAGE_H = 720;
export const GROUND_Y = 548; // 仓鼠骑行的基准地平线

// 高分屏画布像素总面积上限（2560×1440），防止 3x 宽屏或超大视口压垮移动端 GPU 填充率
const MAX_CANVAS_PIXELS = 3686400;

function computeOptimalDpr(rawDpr, cssW, cssH) {
  const clamped = Math.min(Math.max(rawDpr || 1, 1), 2);
  const area = Math.max(1, cssW * cssH);
  const targetPixels = Math.round(cssW * clamped) * Math.round(cssH * clamped);
  if (targetPixels <= MAX_CANVAS_PIXELS) {
    return clamped;
  }
  const areaCapped = Math.sqrt(MAX_CANVAS_PIXELS / area);
  // 极端 3x 宽屏/大屏平滑收敛，常规宽屏保持 1.75~2.0、超大 4K 屏最低 1.25，严格守住 2560×1440 像素预算
  const minFloor = Math.min(clamped, area > 1800000 ? 1.25 : 1.5);
  const safeDpr = Math.max(minFloor, Math.min(clamped, areaCapped));
  let rounded = Math.floor(safeDpr * 100) / 100;
  while (rounded > minFloor && Math.round(cssW * rounded) * Math.round(cssH * rounded) > MAX_CANVAS_PIXELS) {
    rounded = Math.max(minFloor, Math.round((rounded - 0.01) * 100) / 100);
  }
  return rounded;
}

export class Viewport {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cssW = Math.max(320, window.innerWidth);
    this.cssH = Math.max(320, window.innerHeight);
    this.dpr = computeOptimalDpr(window.devicePixelRatio, this.cssW, this.cssH);
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.resize();
  }

  resize() {
    this.cssW = Math.max(320, window.innerWidth);
    this.cssH = Math.max(320, window.innerHeight);
    this.dpr = computeOptimalDpr(window.devicePixelRatio, this.cssW, this.cssH);
    const nextW = Math.round(this.cssW * this.dpr);
    const nextH = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== nextW) this.canvas.width = nextW;
    if (this.canvas.height !== nextH) this.canvas.height = nextH;

    // 使用 cover 思路带安全内边距，横屏看全卷、手机竖屏居中聚焦主角与中景建筑
    const scaleX = this.cssW / STAGE_W;
    const scaleY = this.cssH / STAGE_H;
    const isPortrait = this.cssH > this.cssW * 1.05;
    this.isPortrait = isPortrait;

    if (isPortrait) {
      // 手机竖屏智能取景：锚定仓鼠(430)与中景地标(600~900)，保证仓鼠居中偏左完整可见、右侧建筑不被裁空
      this.scale = Math.max(scaleX * 1.12, Math.min(scaleY * 0.62, 0.72));
      this.focusStageX = 500;
      this.offsetX = this.cssW * 0.44 - this.focusStageX * this.scale;
      this.offsetY = (this.cssH - STAGE_H * this.scale) * 0.52;
    } else {
      this.scale = Math.max(scaleX, scaleY);
      this.focusStageX = STAGE_W * 0.5;
      this.offsetX = (this.cssW - STAGE_W * this.scale) * 0.5;
      // 手机横屏超宽矮屏（如 844x390 / 932x430）略微上提舞台重心，确保仓鼠车轮与路面完整舒展于底部细时间轴之上
      const verticalBias = this.cssH <= 540 ? 0.64 : 0.5;
      this.offsetY = (this.cssH - STAGE_H * this.scale) * verticalBias;
    }
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
  }

  // 将舞台逻辑坐标 (0..1280, 0..720) 转换为屏幕 CSS 坐标，供热点浮标精准定位
  stageToScreen(sx, sy) {
    return {
      x: this.offsetX + sx * this.scale,
      y: this.offsetY + sy * this.scale,
    };
  }
}
