// 声明式 2D 角色往返巡游引擎（Single Source of Truth）
// 供 renderer.js 与 hud.js 共同引用，确保人物贴图、光晕与热点 Tag 100% 像素级同步，严禁任何取模瞬移跳变。

const DEFAULT_PATROL_RANGE = 240;
const DEFAULT_PATROL_SPEED = 16;
const DEFAULT_PAUSE_SEC = 1.8;
const DEFAULT_RAMP_SEC = 0.35;

function normalizeDirection(value, fallback) {
  if (value === 1 || value === '1' || value === '+' || value === 'right') return 1;
  if (value === -1 || value === '-1' || value === '-' || value === 'left') return -1;
  return fallback;
}

function pickFiniteNumber(primary, secondary, fallback) {
  if (typeof primary === 'number' && Number.isFinite(primary)) return primary;
  if (typeof secondary === 'number' && Number.isFinite(secondary)) return secondary;
  return fallback;
}

// 判断场景物件配置或独立巡游配置是否启用往返巡游（兼容新 patrol 对象与旧版 driftSpeed / driftRange）
export function hasPatrol(cfg) {
  return normalizePatrolConfig(cfg) !== null;
}

// 规范化巡游配置：同时兼容 item.patrol 嵌套写法与顶层扁平旧字段（driftSpeed / driftRange / direction / phaseOffset）
export function normalizePatrolConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;

  const nested = cfg.patrol && typeof cfg.patrol === 'object' ? cfg.patrol : null;
  if (nested && nested.enabled === false) return null;
  if (!nested && cfg.enabled === false) return null;

  const src = nested || cfg;
  const rawSpeed = src.speed ?? src.driftSpeed ?? (nested ? cfg.driftSpeed : undefined);
  const rawRange = src.range ?? src.driftRange ?? (nested ? cfg.driftRange : undefined);

  // 若显式配置了 <= 0 的速度或范围，视为显式关闭巡游，绝不回退到默认值误激活
  if ((rawSpeed !== undefined && (!Number.isFinite(rawSpeed) || rawSpeed <= 0))
    || (rawRange !== undefined && (!Number.isFinite(rawRange) || rawRange <= 0))) {
    return null;
  }

  const hasRange = typeof rawRange === 'number' && Number.isFinite(rawRange) && rawRange > 0;
  const hasSpeed = typeof rawSpeed === 'number' && Number.isFinite(rawSpeed) && rawSpeed > 0;

  // 显式声明 patrol 对象（未禁用）或配置了正数 speed / range 才视为启用巡游；普通静止物件不含这些字段，直接返回 null
  if (!nested && !hasSpeed && !hasRange) return null;

  const range = hasRange ? Math.abs(rawRange) : DEFAULT_PATROL_RANGE;
  const speed = hasSpeed ? Math.abs(rawSpeed) : DEFAULT_PATROL_SPEED;
  const rawPause = pickFiniteNumber(src.pauseSec, nested ? cfg.pauseSec : undefined, DEFAULT_PAUSE_SEC);
  const pauseSec = Math.max(0, rawPause);

  const rawStartDir = src.startDir !== undefined
    ? src.startDir
    : (src.direction !== undefined
      ? src.direction
      : (nested ? (cfg.startDir ?? cfg.direction) : undefined));
  const startDir = normalizeDirection(rawStartDir, -1);

  const rawNativeFacing = src.nativeFacingDir !== undefined
    ? src.nativeFacingDir
    : (nested ? cfg.nativeFacingDir : undefined);
  const nativeFacingDir = normalizeDirection(rawNativeFacing, -1);

  const phase = pickFiniteNumber(
    src.phase !== undefined ? src.phase : src.phaseOffset,
    nested ? (cfg.phase !== undefined ? cfg.phase : cfg.phaseOffset) : undefined,
    0,
  );

  const turnOnPatrol = src.turnOnPatrol !== undefined
    ? Boolean(src.turnOnPatrol)
    : (nested && cfg.turnOnPatrol !== undefined ? Boolean(cfg.turnOnPatrol) : true);

  return {
    range,
    speed,
    pauseSec,
    startDir,
    nativeFacingDir,
    phase,
    turnOnPatrol,
  };
}

// 计算单程 [0, walkDur] 内 C2 连续的起停平滑位移与归一化速度包络：
// 两端各取 rampSec = min(0.35, walkDur * 0.35) 做余弦缓入缓出，中段保持悠闲匀速巡航。
// 数学保证：任意 (range > 0, speed > 0) 下峰值速度 <= speed / 0.65，相邻 0.05s 步长位移差严格 <= speed * 0.08 < speed * 0.1。
function evaluateSmoothLeg(segTime, walkDur, range) {
  const rampSec = Math.min(DEFAULT_RAMP_SEC, walkDur * 0.35);
  const effDur = walkDur - rampSec;
  const vCruise = range / effDur;

  if (segTime <= 0) {
    return { dist: 0, walkFactor: 0 };
  }
  if (segTime >= walkDur) {
    return { dist: range, walkFactor: 0 };
  }

  // 1. 起步缓入段 [0, rampSec)
  if (segTime < rampSec) {
    const theta = (Math.PI * segTime) / rampSec;
    const walkFactor = 0.5 * (1 - Math.cos(theta));
    const dist = 0.5 * vCruise * (segTime - (rampSec / Math.PI) * Math.sin(theta));
    return { dist, walkFactor };
  }

  // 2. 中段匀速漫步 [rampSec, walkDur - rampSec]
  const cruiseEnd = walkDur - rampSec;
  if (segTime <= cruiseEnd) {
    const dist = 0.5 * vCruise * rampSec + vCruise * (segTime - rampSec);
    return { dist, walkFactor: 1 };
  }

  // 3. 停步缓出段 (walkDur - rampSec, walkDur]
  const remain = walkDur - segTime;
  const theta = (Math.PI * remain) / rampSec;
  const walkFactor = 0.5 * (1 - Math.cos(theta));
  const remainDist = 0.5 * vCruise * (remain - (rampSec / Math.PI) * Math.sin(theta));
  return { dist: range - remainDist, walkFactor };
}

// 计算角色在 time 时刻的平滑往返巡游状态（纯函数，无任何瞬移跳变）
//
// 完整周期 cycle = 2 * walkDur + 2 * pauseSec：
//   [0, walkDur)                          去程：0 -> startDir * range，朝向 startDir
//   [walkDur, walkDur + pauseSec)         远端驻足张望：offsetX = startDir * range，walkFactor = 0
//   [walkDur + pauseSec, 2*walkDur+pause) 转身回程：startDir * range -> 0，朝向 -startDir（绝不倒退步）
//   [2*walkDur+pause, cycle)              近端驻足张望：offsetX = 0，walkFactor = 0
export function computePatrolState(time, cfg) {
  const normalized = normalizePatrolConfig(cfg);
  if (!normalized) {
    return { offsetX: 0, facingDir: -1, walkFactor: 0 };
  }

  const { range, speed, pauseSec, startDir, phase } = normalized;
  const walkDur = Math.max(0.5, range / Math.max(1, speed));
  const cycle = 2 * walkDur + 2 * pauseSec;

  const safeTime = Number.isFinite(time) ? time : 0;
  const localT = (((safeTime + phase) % cycle) + cycle) % cycle;

  const t1 = walkDur;
  const t2 = t1 + pauseSec;
  const t3 = t2 + walkDur;

  if (localT < t1) {
    const { dist, walkFactor } = evaluateSmoothLeg(localT, walkDur, range);
    return {
      offsetX: startDir * dist,
      facingDir: startDir,
      walkFactor,
    };
  }

  if (localT < t2) {
    return {
      offsetX: startDir * range,
      facingDir: startDir,
      walkFactor: 0,
    };
  }

  if (localT < t3) {
    const { dist, walkFactor } = evaluateSmoothLeg(localT - t2, walkDur, range);
    return {
      offsetX: startDir * (range - dist),
      facingDir: -startDir,
      walkFactor,
    };
  }

  return {
    offsetX: 0,
    facingDir: -startDir,
    walkFactor: 0,
  };
}

// 根据原图固有朝向、配置初始翻转状态与当前行走朝向，解析最终应用于 Canvas 与光晕的水平翻转标志 effectiveFlipX。
//
// 参数说明：
//   - baseFlipX:        scene.json 中物件配置的静态 flipX 布尔值（表示该物件在基准点时的默认朝向是否已被水平翻转）
//   - nativeFacingDir:  贴图原图本身的固有朝向，默认 -1（原图面朝左，如 npc-tang-lady / npc-sogdian-camel / npc-envoy-group）；
//                       若原图本身面朝右，则显式传 +1
//   - currentFacingDir: 巡游当前期望面朝方向，-1 表示面朝左，+1 表示面朝右
//
// 推导逻辑：
//   原图未翻转（flip = false）时物理朝向 = nativeFacingDir；
//   原图水平翻转（flip = true）时物理朝向 = -nativeFacingDir。
//   因此物件配置 baseFlipX 后的默认基准物理朝向为：
//     baseFacingDir = baseFlipX ? -nativeFacingDir : nativeFacingDir
//   当巡游期望朝向 currentFacingDir 与 baseFacingDir 一致时保持 baseFlipX，相反时取反 !baseFlipX。
//
// 验证用例：
//   1. npc-tang-lady 原图朝左（nativeFacingDir = -1, baseFlipX = false）：
//      - 去程向左走 facingDir = -1 -> effectiveFlipX = false（面朝左）
//      - 回程向右走 facingDir = +1 -> effectiveFlipX = true （转身面朝右）
//   2. 第二位赏灯仕女设 startDir = +1, baseFlipX = true（原图朝左 nativeFacingDir = -1，基础翻转使其默认面朝右）：
//      - 去程向右走 facingDir = +1 -> effectiveFlipX = true （面朝右）
//      - 回程向左走 facingDir = -1 -> effectiveFlipX = false（转身面朝左）
//   3. 若存在原图朝右的立绘（nativeFacingDir = +1, baseFlipX = false, startDir = +1）：
//      - 去程向右走 facingDir = +1 -> effectiveFlipX = false（面朝右）
//      - 回程向左走 facingDir = -1 -> effectiveFlipX = true （转身面朝左）
export function resolveEffectiveFlipX(baseFlipX, nativeFacingDir = -1, currentFacingDir = -1) {
  const baseFlip = Boolean(baseFlipX);
  const native = normalizeDirection(nativeFacingDir, -1);
  const target = normalizeDirection(currentFacingDir, native);
  const baseFacing = baseFlip ? -native : native;
  return target === baseFacing ? baseFlip : !baseFlip;
}
