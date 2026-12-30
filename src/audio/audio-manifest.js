// 外部真实 BGM 音频挂载清单（Audio Manifest）
// 使用方式：
// 1. 将真实 MP3/OGG 录音放入 assets/audio/ 目录（例如 assets/audio/an-lushan.mp3）
// 2. 在下方以 scores.js 中的 audioId 为 key 填入 { url, title } 即可
// 3. 引擎将自动优先按需加载外部音频；如果文件不存在或处于单文件离线模式，会自动无缝回退到内置 Web Audio 民族乐器合成器

export const EXTERNAL_AUDIO_MANIFEST = {
  // 示例（取消注释并放入音频文件即可生效）：
  // '13-tang-changan': { url: './assets/audio/tang-changan.mp3', title: '盛唐燕乐（实录版）' },
  // '14-an-lushan': { url: './assets/audio/an-lushan.mp3', title: '安史挽歌（实录版）' },
  // '25-kaiguo': { url: './assets/audio/kaiguo.mp3', title: '新纪元凯旋（实录版）' },
};
