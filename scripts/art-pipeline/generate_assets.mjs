#!/usr/bin/env node
/**
 * 《仓鼠骑游中国史》工业级 2D 美术资产受控生图管线脚手架
 *
 * 特性：
 * - 零第三方依赖，基于 Node.js v23 原生 fetch / FormData / Blob
 * - API Key 仅通过环境变量 GLM_IMAGE_API_KEY 注入（可选自动读取本地 .env.local / .env），严禁硬编码与日志回显
 * - 严格并发池：默认 MAX_CONCURRENCY = 2，硬上限不超过 2
 * - 请求前强制执行 32 像素对齐全量预检，杜绝接口 40010 尺寸报错
 * - 支持 t2i（/images/generations）与 edit（/images/edits）两种模式
 * - 自动通过文件头魔数识别真实图片格式（PNG / JPEG / WebP）并原子落盘
 * - 支持断点续跑（已存在自动跳过，--force 才覆盖）与失败指数退避重试（最多 3 次）
 *
 * 用法：
 *   node scripts/art-pipeline/generate_assets.mjs <jobs.json> [选项]
 *
 * 选项：
 *   --force                强制覆盖已存在的输出文件（默认断点续跑自动跳过）
 *   --concurrency=<1|2>    并发数（默认 2，硬上限 2）
 *   --only=<id1,id2>       仅执行指定任务 ID（逗号分隔）
 *   --retries=<0..3>       最大重试次数（默认 3）
 *   --timeout=<ms>         单次请求超时毫秒数（默认 120000）
 *   --dry-run              仅做配置与 32 像素对齐预检，不调用远端生图 API
 *   --help, -h             显示帮助信息
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const DEFAULT_BASE_URL = 'https://api.zhipuai-infra.cn/v1';
const DEFAULT_MODEL = 'tob-glm-image';
const DEFAULT_MAX_CONCURRENCY = 2;
const HARD_MAX_CONCURRENCY = 2;
const DEFAULT_MAX_RETRIES = 3;
const HARD_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 120_000;
const SIZE_ALIGNMENT = 32;
const PLACEHOLDER_KEYS = new Set(['', 'your_api_key_here', 'replace_me', 'changeme']);

class PipelineError extends Error {
  constructor(message, { status = null, code = null, retryable = false, detail = '' } = {}) {
    super(message);
    this.name = 'PipelineError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.detail = detail;
  }
}

/**
 * 打印命令行帮助信息
 */
function printHelp() {
  console.log(`
《仓鼠骑游中国史》工业级 2D 美术资产受控生图脚手架

用法：
  node scripts/art-pipeline/generate_assets.mjs <jobs.json> [选项]

选项：
  --force                覆盖已存在的输出文件（默认开启断点续跑，已存在则跳过）
  --concurrency=<1|2>    并发数，默认 2（硬上限 2，防止触发限流）
  --only=<id1,id2>       仅运行指定 ID 的任务，多个 ID 用逗号分隔
  --retries=<0..3>       失败重试次数，默认 3（指数退避）
  --timeout=<ms>         单次 HTTP 请求超时时间（毫秒），默认 120000
  --dry-run              仅做清单与 32 像素对齐预检，不发起 API 请求（无需 API Key）
  --help, -h             显示本帮助

环境变量（可写入本地 .env，切勿提交 .env 到版本库）：
  GLM_IMAGE_API_KEY      必填，生图 API 密钥
  GLM_IMAGE_BASE_URL     可选，默认 ${DEFAULT_BASE_URL}
  GLM_IMAGE_MODEL        可选，默认 ${DEFAULT_MODEL}

示例：
  cp .env.example .env
  # 编辑 .env 填入真实密钥后执行：
  node scripts/art-pipeline/generate_assets.mjs scripts/art-pipeline/jobs/13-tang-changan.json --dry-run
  node scripts/art-pipeline/generate_assets.mjs scripts/art-pipeline/jobs/13-tang-changan.json
`.trim());
}

/**
 * 轻量零依赖 .env 加载器：不覆盖外部已设置的 process.env
 */
function loadLocalEnvFiles() {
  const candidates = [
    path.join(PROJECT_ROOT, '.env.local'),
    path.join(PROJECT_ROOT, '.env'),
  ];

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
      const eqIndex = normalized.indexOf('=');
      if (eqIndex <= 0) continue;

      const key = normalized.slice(0, eqIndex).trim();
      let value = normalized.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      // 仅在当前进程未注入该变量时才回填，保证命令行环境变量优先
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

/**
 * 解析命令行参数（支持选项与路径任意顺序）
 */
function parseCliArgs(argv) {
  const options = {
    manifestPath: '',
    force: false,
    dryRun: false,
    help: false,
    concurrency: null,
    only: null,
    retries: null,
    timeoutMs: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg.startsWith('--concurrency=')) {
      options.concurrency = Number.parseInt(arg.slice('--concurrency='.length), 10);
    } else if (arg === '--concurrency' && argv[i + 1]) {
      options.concurrency = Number.parseInt(argv[++i], 10);
    } else if (arg.startsWith('--only=')) {
      options.only = new Set(
        arg
          .slice('--only='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
    } else if (arg.startsWith('--retries=')) {
      options.retries = Number.parseInt(arg.slice('--retries='.length), 10);
    } else if (arg.startsWith('--timeout=')) {
      options.timeoutMs = Number.parseInt(arg.slice('--timeout='.length), 10);
    } else if (arg.startsWith('-')) {
      throw new PipelineError(`未知选项：${arg}（使用 --help 查看用法）`);
    } else if (!options.manifestPath) {
      options.manifestPath = arg;
    } else {
      throw new PipelineError(`多余的位置参数：${arg}（仅支持传入 1 份任务清单 JSON）`);
    }
  }

  return options;
}

/**
 * 读取并校验 API Key 与基础配置（绝不输出密钥本身）
 */
function resolveRuntimeConfig(cli) {
  loadLocalEnvFiles();

  const apiKey = (process.env.GLM_IMAGE_API_KEY || '').trim();
  const baseUrl = (process.env.GLM_IMAGE_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const model = (process.env.GLM_IMAGE_MODEL || DEFAULT_MODEL).trim();

  if (!cli.dryRun) {
    if (!apiKey || PLACEHOLDER_KEYS.has(apiKey.toLowerCase())) {
      throw new PipelineError(
        [
          '未检测到有效的环境变量 GLM_IMAGE_API_KEY。',
          '请先复制 .env.example 为 .env 并填入真实密钥，或在终端中执行：',
          '  export GLM_IMAGE_API_KEY="你的真实密钥"',
          '  node scripts/art-pipeline/generate_assets.mjs scripts/art-pipeline/jobs/13-tang-changan.json',
          '若仅验证任务清单与 32 像素对齐，请追加 --dry-run。',
        ].join('\n'),
      );
    }
  }

  let concurrency = Number.isFinite(cli.concurrency) ? cli.concurrency : DEFAULT_MAX_CONCURRENCY;
  if (cli.concurrency === null && process.env.GLM_IMAGE_MAX_CONCURRENCY) {
    const parsedEnvConcurrency = Number.parseInt(process.env.GLM_IMAGE_MAX_CONCURRENCY, 10);
    if (Number.isFinite(parsedEnvConcurrency)) concurrency = parsedEnvConcurrency;
  }

  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new PipelineError(`并发数 --concurrency 必须为正整数（当前值无效）。`);
  }
  if (concurrency > HARD_MAX_CONCURRENCY) {
    console.warn(
      `[WARN] 请求并发数 ${concurrency} 超过硬上限，已强制钳制为 MAX_CONCURRENCY=${HARD_MAX_CONCURRENCY}。`,
    );
    concurrency = HARD_MAX_CONCURRENCY;
  }

  let maxRetries = cli.retries ?? DEFAULT_MAX_RETRIES;
  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new PipelineError(`重试次数 --retries 必须为非负整数。`);
  }
  if (maxRetries > HARD_MAX_RETRIES) {
    console.warn(`[WARN] 重试次数 ${maxRetries} 超过上限，已钳制为 ${HARD_MAX_RETRIES}。`);
    maxRetries = HARD_MAX_RETRIES;
  }

  const timeoutMs = cli.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5000) {
    throw new PipelineError(`超时时间 --timeout 必须为不小于 5000 的整数毫秒。`);
  }

  return { apiKey, baseUrl, model, concurrency, maxRetries, timeoutMs };
}

/**
 * 计算 32 像素对齐建议值
 */
function suggestAligned32(value) {
  const floor = Math.max(SIZE_ALIGNMENT, Math.floor(value / SIZE_ALIGNMENT) * SIZE_ALIGNMENT);
  const ceil = Math.max(SIZE_ALIGNMENT, Math.ceil(value / SIZE_ALIGNMENT) * SIZE_ALIGNMENT);
  return floor === ceil ? `${floor}` : `${floor} 或 ${ceil}`;
}

/**
 * 强制校验尺寸字符串必须为 32 的整数倍，避免接口返回 40010 报错
 */
function validateSize(sizeStr, jobId) {
  if (typeof sizeStr !== 'string') {
    throw new PipelineError(`任务 [${jobId}] 缺少合法的 size 字段（如 "1280x704" 或 "1024x1024"）。`);
  }
  const match = sizeStr.trim().match(/^(\d+)\s*[xX×*]\s*(\d+)$/);
  if (!match) {
    throw new PipelineError(
      `任务 [${jobId}] 的 size="${sizeStr}" 格式非法，必须为 "<宽>x<高>"（如 "1280x704"、"1024x1024"）。`,
    );
  }

  const width = Number.parseInt(match[1], 10);
  const height = Number.parseInt(match[2], 10);

  if (width <= 0 || height <= 0) {
    throw new PipelineError(`任务 [${jobId}] 的 size="${sizeStr}" 宽高必须大于 0。`);
  }

  if (width % SIZE_ALIGNMENT !== 0 || height % SIZE_ALIGNMENT !== 0) {
    const hints = [];
    if (width % SIZE_ALIGNMENT !== 0) {
      hints.push(`宽度 ${width} 非 32 倍数（建议改为 ${suggestAligned32(width)}）`);
    }
    if (height % SIZE_ALIGNMENT !== 0) {
      hints.push(`高度 ${height} 非 32 倍数（建议改为 ${suggestAligned32(height)}）`);
    }
    throw new PipelineError(
      `任务 [${jobId}] 尺寸校验失败（避免接口 40010 报错）：${sizeStr} -> ${hints.join('；')}。推荐横卷 1280x704、单体资产 1024x1024。`,
    );
  }

  return `${width}x${height}`;
}

/**
 * 通过文件头魔数识别真实图片格式（PNG / JPEG / WebP）
 */
function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { format: 'PNG', ext: '.png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'JPEG', ext: '.jpg', mime: 'image/jpeg' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'WEBP', ext: '.webp', mime: 'image/webp' };
  }

  return null;
}

/**
 * 按真实二进制图片格式修正输出路径后缀，避免 JPEG 被误存为 .png
 */
function alignOutputExtension(targetPath, detected) {
  const parsed = path.parse(targetPath);
  const currentExt = parsed.ext.toLowerCase();

  if (!currentExt) {
    return { finalPath: path.join(parsed.dir, `${parsed.name}${detected.ext}`), renamed: true };
  }

  const isMatch =
    currentExt === detected.ext ||
    (detected.format === 'JPEG' && currentExt === '.jpeg');

  if (isMatch) {
    return { finalPath: targetPath, renamed: false };
  }

  return {
    finalPath: path.join(parsed.dir, `${parsed.name}${detected.ext}`),
    renamed: true,
  };
}

/**
 * 根据输入图片路径推断 MIME 类型（优先魔数识别，兜底扩展名）
 */
function inferInputImageMime(filePath, buffer) {
  const detected = detectImageFormat(buffer);
  if (detected) return detected.mime;
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

/**
 * 原子写入二进制文件，避免中断留下损坏产物
 */
function writeFileAtomic(filePath, buffer) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, filePath);
}

/**
 * 延迟等待工具
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 指数退避重试器（最多重试 maxRetries 次）
 */
async function withRetry(fn, { maxRetries, label }) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const retryable = err instanceof PipelineError ? err.retryable : true;
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }

      const jitter = Math.floor(Math.random() * 400);
      const backoffMs = err.retryAfterMs ?? 1000 * (2 ** attempt) + jitter;
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(
        `[RETRY ${attempt + 1}/${maxRetries}] ${label} 失败：${reason}，${(backoffMs / 1000).toFixed(2)}s 后重试...`,
      );
      await sleep(backoffMs);
    }
  }
  throw lastError;
}

/**
 * 判断 HTTP 状态码与业务错误码是否适合重试
 */
function classifyHttpError(status, bodyText, headers) {
  let parsedCode = null;
  let parsedMessage = '';
  try {
    const json = JSON.parse(bodyText);
    parsedCode = json?.error?.code ?? json?.code ?? null;
    parsedMessage = json?.error?.message ?? json?.message ?? json?.msg ?? '';
  } catch {
    parsedMessage = bodyText.slice(0, 300);
  }

  const codeStr = parsedCode !== null ? String(parsedCode) : '';
  const isAlignmentError =
    codeStr === '40010' || /40010/.test(bodyText) || /32/.test(parsedMessage);

  if (isAlignmentError) {
    return new PipelineError(
      `接口返回尺寸对齐错误（code=${codeStr || '40010'}）：${parsedMessage || '请确认宽高为 32 的整数倍'}`,
      { status, code: codeStr || '40010', retryable: false, detail: bodyText.slice(0, 400) },
    );
  }

  if (status === 401 || status === 403) {
    return new PipelineError(
      `鉴权失败（HTTP ${status}）：请检查环境变量 GLM_IMAGE_API_KEY 是否有效且具备模型调用权限。`,
      { status, code: codeStr || null, retryable: false },
    );
  }

  const retryable = status === 408 || status === 429 || status >= 500;
  let retryAfterMs;
  const retryAfterHeader = headers?.get?.('retry-after');
  if (retryAfterHeader) {
    const seconds = Number.parseFloat(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      retryAfterMs = Math.min(seconds, 30) * 1000;
    }
  }

  return new PipelineError(
    `生图接口请求失败（HTTP ${status}${codeStr ? `, code=${codeStr}` : ''}）：${parsedMessage || '未知错误'}`,
    { status, code: codeStr || null, retryable, retryAfterMs, detail: bodyText.slice(0, 400) },
  );
}

/**
 * 从接口响应中提取并解码/下载真实图片二进制流
 */
async function extractImageBuffer(responseJson, timeoutMs) {
  const item = Array.isArray(responseJson?.data)
    ? responseJson.data[0]
    : Array.isArray(responseJson?.images)
      ? responseJson.images[0]
      : responseJson?.data || responseJson;

  if (!item || typeof item !== 'object') {
    throw new PipelineError(
      `生图接口未返回有效的 data[0] 图像记录：${JSON.stringify(responseJson).slice(0, 300)}`,
      { retryable: false },
    );
  }

  const base64Payload = item.b64_json || item.image_base64 || item.b64 || null;
  if (typeof base64Payload === 'string' && base64Payload.trim()) {
    const stripped = base64Payload.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
    const buffer = Buffer.from(stripped, 'base64');
    if (!detectImageFormat(buffer)) {
      throw new PipelineError('接口返回的 Base64 内容不是合法的 PNG/JPEG/WebP 图片流。', {
        retryable: false,
      });
    }
    return buffer;
  }

  const imageUrl = item.url || item.image_url || item.image || null;
  if (typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl)) {
    const res = await fetch(imageUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new PipelineError(`下载生成图片失败（HTTP ${res.status}）：${imageUrl}`, {
        status: res.status,
        retryable: res.status === 408 || res.status === 429 || res.status >= 500,
      });
    }
    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (!detectImageFormat(buffer)) {
      throw new PipelineError('下载到的二进制流不是合法的 PNG/JPEG/WebP 图片格式。', {
        retryable: false,
      });
    }
    return buffer;
  }

  throw new PipelineError(
    `未能从接口响应中解析出 b64_json 或 url：${JSON.stringify(item).slice(0, 300)}`,
    { retryable: false },
  );
}

/**
 * 组装最终提示词：若任务声明了 styleLock / styleLocks，则自动拼接锁死词
 */
function composePrompt(job, styleLocks) {
  const basePrompt = typeof job.prompt === 'string' ? job.prompt.trim() : '';
  if (!basePrompt) {
    throw new PipelineError(`任务 [${job.id}] 缺少非空 prompt 字段。`);
  }

  const lockKeys = [];
  if (typeof job.styleLock === 'string' && job.styleLock.trim()) {
    lockKeys.push(job.styleLock.trim());
  }
  if (Array.isArray(job.styleLocks)) {
    for (const key of job.styleLocks) {
      if (typeof key === 'string' && key.trim()) lockKeys.push(key.trim());
    }
  }

  if (lockKeys.length === 0) return basePrompt;

  const lockTexts = [];
  for (const key of lockKeys) {
    const lockText = styleLocks[key];
    if (!lockText) {
      throw new PipelineError(`任务 [${job.id}] 引用了未定义的 styleLock="${key}"。`);
    }
    lockTexts.push(String(lockText).trim());
  }

  // 支持通过 promptTemplate 自定义拼接顺序，默认“主体描述 + 风格锁死词”
  if (job.promptIncludesStyle) {
    return basePrompt;
  }
  return `${basePrompt}，${lockTexts.join('，')}`;
}

/**
 * 解析任务最终输出路径（支持相对 outputDir、相对项目根目录或绝对路径）
 */
function resolveJobOutputPath(job, outputDir) {
  if (typeof job.output !== 'string' || !job.output.trim()) {
    throw new PipelineError(`任务 [${job.id}] 缺少合法的 output 输出路径。`);
  }
  const rawOut = job.output.trim();
  if (path.isAbsolute(rawOut)) {
    return path.normalize(rawOut);
  }
  if (outputDir && !job.outputFromRoot) {
    return path.resolve(PROJECT_ROOT, outputDir, rawOut);
  }
  return path.resolve(PROJECT_ROOT, rawOut);
}

/**
 * 解析 edit 模式输入参考图路径列表
 */
function resolveEditInputPaths(job, manifestDir) {
  const candidates = [];
  if (typeof job.inputImage === 'string') candidates.push(job.inputImage);
  if (typeof job.image === 'string') candidates.push(job.image);
  if (Array.isArray(job.images)) {
    for (const p of job.images) {
      if (typeof p === 'string') candidates.push(p);
    }
  }

  const unique = [...new Set(candidates.map((p) => p.trim()).filter(Boolean))];
  if (unique.length === 0) {
    throw new PipelineError(
      `任务 [${job.id}] 为 edit 模式，必须提供 inputImage / image / images 参考图路径。`,
    );
  }

  return unique.map((p) =>
    path.isAbsolute(p)
      ? path.normalize(p)
      : fs.existsSync(path.resolve(manifestDir, p))
        ? path.resolve(manifestDir, p)
        : path.resolve(PROJECT_ROOT, p),
  );
}

/**
 * 加载并预检整份任务清单（在任何 API 请求前暴露全部配置和 32 像素对齐错误）
 */
function loadAndValidateManifest(manifestPath, runtimeConfig, onlyFilter) {
  const absManifestPath = path.resolve(manifestPath);
  if (!fs.existsSync(absManifestPath)) {
    throw new PipelineError(`找不到任务清单文件：${absManifestPath}`);
  }

  const manifestDir = path.dirname(absManifestPath);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(absManifestPath, 'utf8'));
  } catch (err) {
    throw new PipelineError(`任务清单 JSON 解析失败：${err.message}`);
  }

  const isTopArray = Array.isArray(parsed);
  const rawJobs = isTopArray ? parsed : parsed?.jobs;
  if (!Array.isArray(rawJobs) || rawJobs.length === 0) {
    throw new PipelineError('任务清单必须包含非空的 jobs 数组（或顶层直接为任务数组）。');
  }

  const defaults = isTopArray ? {} : parsed.defaults || {};
  const styleLocks = isTopArray ? {} : parsed.styleLocks || {};
  const outputDir = isTopArray ? '' : parsed.outputDir || defaults.outputDir || '';
  const defaultModel = defaults.model || runtimeConfig.model;
  const defaultSize = defaults.size || '';
  const defaultMode = defaults.mode || 't2i';

  const seenIds = new Set();
  const errors = [];
  const validatedJobs = [];

  for (let idx = 0; idx < rawJobs.length; idx += 1) {
    const job = rawJobs[idx];
    const id = typeof job?.id === 'string' && job.id.trim() ? job.id.trim() : `job-${idx + 1}`;
    if (seenIds.has(id)) {
      errors.push(`任务 ID 重复：${id}`);
      continue;
    }
    seenIds.add(id);

    if (job.enabled === false) continue;
    if (onlyFilter && !onlyFilter.has(id)) continue;

    try {
      const mode = (job.mode || defaultMode).trim().toLowerCase();
      if (mode !== 't2i' && mode !== 'edit') {
        throw new PipelineError(`不支持的模式 "${mode}"，仅支持 "t2i" 或 "edit"。`);
      }

      const size = validateSize(job.size || defaultSize, id);
      const prompt = composePrompt(job, styleLocks);
      const outputPath = resolveJobOutputPath(job, outputDir);
      const inputPaths = mode === 'edit' ? resolveEditInputPaths(job, manifestDir) : [];

      if (mode === 'edit' && !runtimeConfig.dryRunCheckOnly) {
        for (const imgPath of inputPaths) {
          if (!fs.existsSync(imgPath) && !validatedJobs.some((j) => j.outputPath === imgPath)) {
            throw new PipelineError(
              `edit 模式参考图不存在（且非前置任务产物）：${imgPath}`,
            );
          }
        }
      }

      validatedJobs.push({
        id,
        mode,
        model: (job.model || defaultModel).trim(),
        size,
        prompt,
        outputPath,
        inputPaths,
        extraParams: {
          n: job.n,
          quality: job.quality,
          seed: job.seed,
          strength: job.strength,
          mask: job.mask,
        },
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (errors.length > 0) {
    throw new PipelineError(`任务清单预检失败（共 ${errors.length} 处错误）：\n- ${errors.join('\n- ')}`);
  }

  return {
    stationId: isTopArray ? 'custom' : parsed.stationId || path.basename(absManifestPath, '.json'),
    absManifestPath,
    outputDir,
    jobs: validatedJobs,
    totalRawCount: rawJobs.length,
  };
}

/**
 * 调用文生图接口：POST /images/generations
 */
async function invokeT2I(job, runtimeConfig) {
  const url = `${runtimeConfig.baseUrl}/images/generations`;
  const payload = {
    model: job.model,
    prompt: job.prompt,
    size: job.size,
  };
  if (job.extraParams.n !== undefined) payload.n = job.extraParams.n;
  if (job.extraParams.quality !== undefined) payload.quality = job.extraParams.quality;
  if (job.extraParams.seed !== undefined) payload.seed = job.extraParams.seed;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${runtimeConfig.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(runtimeConfig.timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw classifyHttpError(res.status, text, res.headers);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new PipelineError(`生图接口返回了非 JSON 内容：${text.slice(0, 200)}`, {
      retryable: false,
    });
  }

  return extractImageBuffer(json, runtimeConfig.timeoutMs);
}

/**
 * 调用图生图/编辑接口：POST /images/edits（multipart/form-data）
 */
async function invokeEdit(job, runtimeConfig) {
  const url = `${runtimeConfig.baseUrl}/images/edits`;
  const form = new FormData();
  form.append('model', job.model);
  form.append('prompt', job.prompt);
  form.append('size', job.size);

  const fieldName = job.inputPaths.length > 1 ? 'image[]' : 'image';
  for (const imgPath of job.inputPaths) {
    if (!fs.existsSync(imgPath)) {
      throw new PipelineError(`参考图文件不存在：${imgPath}`, { retryable: false });
    }
    const buf = fs.readFileSync(imgPath);
    const mime = inferInputImageMime(imgPath, buf);
    form.append(fieldName, new Blob([buf], { type: mime }), path.basename(imgPath));
  }

  if (job.extraParams.mask) {
    const maskPath = path.resolve(PROJECT_ROOT, job.extraParams.mask);
    if (!fs.existsSync(maskPath)) {
      throw new PipelineError(`蒙版文件不存在：${maskPath}`, { retryable: false });
    }
    const maskBuf = fs.readFileSync(maskPath);
    form.append('mask', new Blob([maskBuf], { type: 'image/png' }), path.basename(maskPath));
  }
  if (job.extraParams.n !== undefined) form.append('n', String(job.extraParams.n));
  if (job.extraParams.quality !== undefined) form.append('quality', String(job.extraParams.quality));
  if (job.extraParams.seed !== undefined) form.append('seed', String(job.extraParams.seed));
  if (job.extraParams.strength !== undefined) form.append('strength', String(job.extraParams.strength));

  // 不手动设置 Content-Type，由 fetch 自动附带 multipart boundary
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${runtimeConfig.apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(runtimeConfig.timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw classifyHttpError(res.status, text, res.headers);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new PipelineError(`图像编辑接口返回了非 JSON 内容：${text.slice(0, 200)}`, {
      retryable: false,
    });
  }

  return extractImageBuffer(json, runtimeConfig.timeoutMs);
}

/**
 * 固定并发池执行器：严格保证同一时刻在途任务数 <= concurrency（硬上限 2）
 */
async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function runner() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) break;
      results[index] = await worker(items[index], index);
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runner()));
  return results;
}

/**
 * 主流程入口
 */
async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help || (!cli.manifestPath && process.argv.length <= 2)) {
    printHelp();
    process.exit(cli.help ? 0 : 1);
  }

  if (!cli.manifestPath) {
    printHelp();
    throw new PipelineError('请指定任务清单 JSON 文件路径。');
  }

  const runtimeConfig = resolveRuntimeConfig(cli);
  const manifest = loadAndValidateManifest(cli.manifestPath, { ...runtimeConfig, dryRunCheckOnly: cli.dryRun }, cli.only);

  console.log('============================================================');
  console.log(`《仓鼠骑游中国史》美术资产受控生图管线`);
  console.log(`站点清单：${manifest.stationId} (${path.relative(PROJECT_ROOT, manifest.absManifestPath)})`);
  console.log(`接口地址：${runtimeConfig.baseUrl}`);
  console.log(`默认模型：${runtimeConfig.model}`);
  console.log(`并发上限：MAX_CONCURRENCY = ${runtimeConfig.concurrency}（硬上限 ${HARD_MAX_CONCURRENCY}）`);
  console.log(`重试策略：指数退避，最多 ${runtimeConfig.maxRetries} 次`);
  console.log(`续跑模式：${cli.force ? '强制覆盖 (--force)' : '断点续跑（跳过已存在文件）'}`);
  console.log(`预检通过：共 ${manifest.jobs.length} 个待处理任务（全部满足 32px 对齐）`);
  console.log('============================================================');

  if (manifest.jobs.length === 0) {
    console.log('[DONE] 没有匹配到需要执行的任务（请检查 enabled 或 --only 过滤条件）。');
    return;
  }

  if (cli.dryRun) {
    for (const job of manifest.jobs) {
      const relOut = path.relative(PROJECT_ROOT, job.outputPath);
      const exists = fs.existsSync(job.outputPath) && fs.statSync(job.outputPath).size > 0;
      const action = exists && !cli.force ? 'SKIP' : job.mode.toUpperCase();
      console.log(`  [DRY-RUN][${action}] ${job.id} | ${job.size} | -> ${relOut}`);
    }
    console.log('\n[DONE] --dry-run 预检全部通过，未发起任何网络请求。');
    return;
  }

  const startedAt = Date.now();
  const summary = {
    total: manifest.jobs.length,
    succeeded: 0,
    skipped: 0,
    failed: 0,
    failures: [],
  };

  await runPool(manifest.jobs, runtimeConfig.concurrency, async (job) => {
    const relOut = path.relative(PROJECT_ROOT, job.outputPath);
    const exists = fs.existsSync(job.outputPath) && fs.statSync(job.outputPath).size > 0;

    if (exists && !cli.force) {
      summary.skipped += 1;
      console.log(`[SKIP] ${job.id} -> ${relOut}（已存在，传 --force 可覆盖）`);
      return;
    }

    const t0 = Date.now();
    try {
      const imageBuffer = await withRetry(
        async () => {
          if (job.mode === 'edit') {
            return invokeEdit(job, runtimeConfig);
          }
          return invokeT2I(job, runtimeConfig);
        },
        { maxRetries: runtimeConfig.maxRetries, label: job.id },
      );

      const detected = detectImageFormat(imageBuffer);
      if (!detected) {
        throw new PipelineError(`任务 [${job.id}] 返回流无法识别为 PNG/JPEG/WebP。`, {
          retryable: false,
        });
      }

      const { finalPath, renamed } = alignOutputExtension(job.outputPath, detected);
      // 更新内存中的 outputPath，方便同清单中后续 edit 任务引用
      job.outputPath = finalPath;

      writeFileAtomic(finalPath, imageBuffer);
      const kb = (imageBuffer.length / 1024).toFixed(1);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      const relFinal = path.relative(PROJECT_ROOT, finalPath);
      const formatNote = renamed
        ? `（检测为真实 ${detected.format}，后缀已自动校正为 ${detected.ext}）`
        : `（${detected.format}）`;

      summary.succeeded += 1;
      console.log(`[OK]   ${job.id} | ${job.size} | ${kb} KB | ${sec}s -> ${relFinal} ${formatNote}`);
    } catch (err) {
      summary.failed += 1;
      const message = err instanceof Error ? err.message : String(err);
      summary.failures.push({ id: job.id, message });
      console.error(`[FAIL] ${job.id} -> ${message}`);
    }
  });

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log('============================================================');
  console.log(
    `执行完成（耗时 ${totalSec}s）：总计 ${summary.total} | 成功 ${summary.succeeded} | 跳过 ${summary.skipped} | 失败 ${summary.failed}`,
  );
  if (summary.failures.length > 0) {
    console.error('失败明细：');
    for (const f of summary.failures) {
      console.error(`  - ${f.id}: ${f.message}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
