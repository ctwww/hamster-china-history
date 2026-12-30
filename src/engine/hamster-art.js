// 真·仓鼠「阿仓」2.0 精修绘本贴图工厂
// 核心升级：
// 1. 超短圆胖小肉手与短圆小肉脚（告别长臂长腿！）
// 2. 身体与当朝服饰一体共生绘制（无腰部双层黑边、零剪纸贴片感！）
// 3. 紧贴仓鼠短肢黄金比例的「超迷你矮身胖胎逍遥车」（短轴距 + 正下方前置踏板 + 贴胸高挑小弯把）

const imgCache = new Map();

export async function svgToBitmap(key, svgString, width, height, scale = 2) {
  if (imgCache.has(key)) return imgCache.get(key);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const c = document.createElement('canvas');
    c.width = Math.round(width * scale);
    c.height = Math.round(height * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    imgCache.set(key, c);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// === 各朝代服饰自然共生配色与衣襟片段（直接融进糯米团下半身轮廓，零贴片感！） ===
const OUTFIT_STYLES = {
  'tang-robe': {
    main: '#b93b2c',
    shade: '#7d2117',
    trim: '#f2cf7b',
    pattern: 'tang',
    hat: 'futou',
  },
  'prc-1949': {
    main: '#41607a',
    shade: '#283d50',
    trim: '#e7d8bc',
    pattern: 'tunic',
    hat: 'liberation',
  },
  'song-lanshan': {
    main: '#5f8a8b',
    shade: '#3a5b5d',
    trim: '#efe6d4',
    pattern: 'cross',
    hat: 'dongpo',
  },
  'qin-han': {
    main: '#2e292b',
    shade: '#1a1719',
    trim: '#c43b2c',
    pattern: 'cross',
    hat: 'qin',
  },
  'shang-zhou': {
    main: '#44686c',
    shade: '#2b4548',
    trim: '#e4c272',
    pattern: 'cross',
    hat: 'none',
  },
  'neolithic': {
    main: '#c59a68',
    shade: '#8d6840',
    trim: '#6c3e26',
    pattern: 'skirt',
    hat: 'none',
  },
  'ming-feiyu': {
    main: '#a43027',
    shade: '#6d1c16',
    trim: '#eab95a',
    pattern: 'tang',
    hat: 'ming',
  },
  'qing-magua': {
    main: '#345068',
    shade: '#1f3346',
    trim: '#e2bc62',
    pattern: 'tunic',
    hat: 'qing',
  },
  'minguo-student': {
    main: '#3a4f66',
    shade: '#233244',
    trim: '#efe6d6',
    pattern: 'scarf',
    hat: 'none',
  },
};

// === 1. 真·仓鼠「阿仓」一体共生绘本立绘（含远侧小耳 + 无颈糯米团 + 自然贴合下半身服饰 + 远侧短萌小肉爪） ===
export function buildIntegratedHamsterSvg(outfitId, mood = 'happy', isTurbulent = false, cheer = false) {
  const ink = '#4a3021';
  const st = OUTFIT_STYLES[outfitId] || OUTFIT_STYLES['shang-zhou'];
  const isHappy = mood === 'happy' || mood === 'cheerful' || mood === 'dawn' || cheer;

  // 眼睛与微表情
  const eyeSvg = isHappy
    ? `
      <path d="M70 50 Q74.5 45 79 50" fill="none" stroke="#362116" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="74" cy="58" rx="6" ry="3.5" fill="#eb8a80" opacity="0.52"/>
    `
    : `
      <ellipse cx="74.5" cy="49.5" rx="4.4" ry="4.9" fill="#23160f"/>
      <circle cx="76.1" cy="47.8" r="1.7" fill="#ffffff"/>
      <circle cx="73.3" cy="51.6" r="0.8" fill="#ffffff" opacity="0.82"/>
      ${isTurbulent ? '<path d="M67 43 Q73.5 43 79 45.2" fill="none" stroke="#7c5338" stroke-width="1.9" stroke-linecap="round"/>' : ''}
      <ellipse cx="74" cy="58.5" rx="6.5" ry="3.8" fill="#ee8d83" opacity="${isTurbulent ? '0.3' : '0.58'}"/>
    `;

  // 三瓣 ω 小嘴
  const mouthSvg = isHappy
    ? `
      <path d="M83 55.5 Q86 58.5 89 55.5" fill="none" stroke="#6b412d" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M89 55.5 Q91 58.2 93 55.2" fill="none" stroke="#6b412d" stroke-width="1.4" stroke-linecap="round"/>
      <ellipse cx="88" cy="58.8" rx="2.3" ry="1.6" fill="#e58680" opacity="0.72"/>
    `
    : `
      <path d="M83.5 56.5 Q86.5 55.6 89.5 57.5 Q91.5 56 93 56.5" fill="none" stroke="#6b412d" stroke-width="1.4" stroke-linecap="round"/>
    `;

  // 远侧短圆小手（从胸口右侧短短探出一小截，紧紧搭住前方车把！）
  const farPawSvg = `
    <ellipse cx="99" cy="70" rx="6.5" ry="5" fill="#e5ae84" stroke="${ink}" stroke-width="1.8" transform="rotate(-14 99 70)"/>
    <circle cx="102.5" cy="71" r="2.2" fill="#f3b2a7"/>
  `;

  // 冠帽 / 头饰
  let hatSvg = '';
  if (st.hat === 'futou') {
    hatSvg = `
      <path d="M48 33 C49 21 69 20 73 30 C68 34 56 36 48 33 Z" fill="#2a2425" stroke="${ink}" stroke-width="1.5"/>
      <path d="M49 31 Q36 33 32 40" fill="none" stroke="#2a2425" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="61" cy="26" r="2.4" fill="#f3cf77"/>
    `;
  } else if (st.hat === 'liberation') {
    hatSvg = `
      <path d="M45 33 C46 21 70 19 75 29 L80 32 L46 35 Z" fill="#5e784e" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
      <polygon points="63,23 64.5,26.4 68.2,26.8 65.4,29.2 66.2,32.8 63,30.9 59.8,32.8 60.6,29.2 57.8,26.8 61.5,26.4" fill="#e23224"/>
    `;
  } else if (st.hat === 'dongpo') {
    hatSvg = `<rect x="51" y="15" width="21" height="14" rx="4" fill="#2d2e33" stroke="${ink}" stroke-width="1.5"/>`;
  } else if (st.hat === 'qin') {
    hatSvg = `<path d="M48 33 C50 23 69 23 73 32 C65 35 55 36 48 33 Z" fill="#2f2a2c" stroke="${ink}" stroke-width="1.5"/>`;
  } else if (st.hat === 'ming') {
    hatSvg = `<path d="M48 34 C50 23 69 22 73 32 C66 35 55 36 48 34 Z" fill="#252224" stroke="#e4bb5a" stroke-width="1.4"/>`;
  } else if (st.hat === 'qing') {
    hatSvg = `<circle cx="62" cy="31" r="11" fill="#252326" stroke="#e2bc62" stroke-width="1.2"/><circle cx="62" cy="19" r="2.8" fill="#cc392a"/>`;
  }

  // 衣服一体共生：领口自然毛绒过渡、高腰束带上移至 y=86，底缘留在 y=106 让短萌小腿从袍摆下缘自然探出！
  const robeOverlaySvg = `
    <!-- 衣服主体：自然包覆圆肚皮下半部，底缘在 y=106 留出下方空间给短腿踩踏 -->
    <path d="M35 72 C48 76 68 76 84 70 C88 83 86 96 76 104 C65 110 44 110 34 103 C24 96 26 83 35 72 Z"
          fill="${st.main}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- 衣服柔和暗部光影，与仓鼠毛色受光方向一致 -->
    <path d="M36 74 C48 78 68 78 82 72 C84 81 83 90 78 97 C66 102 46 101 32 93 C29 86 31 78 36 74 Z"
          fill="${st.shade}" opacity="0.34"/>
    <!-- 毛茸茸领口自然过渡（柔和绒毛边彻底消除贴片图层感） -->
    <path d="M34 72 Q40 76 46 73 Q53 77 60 74 Q68 77 74 73 Q80 75 84 70"
          fill="none" stroke="#f8ead2" stroke-width="2.4" stroke-linecap="round" opacity="0.82"/>
    <!-- 当朝衣襟特色纹饰 -->
    <path d="M43 75 L61 88 L76 73" fill="none" stroke="${st.trim}" stroke-width="2.3" stroke-linecap="round" opacity="0.92"/>
    ${st.pattern === 'tang' ? '<circle cx="61" cy="88" r="5.8" fill="none" stroke="#f3cf77" stroke-width="1.5" opacity="0.88"/><circle cx="61" cy="88" r="2.2" fill="#f3cf77" opacity="0.88"/>' : ''}
    <!-- 高腰束带（y=86，位于小腿起点之上，绝不穿帮！） -->
    <rect x="31" y="86" width="51" height="5" rx="2.4" fill="#4f3222" stroke="${ink}" stroke-width="1.1"/>
    <rect x="54" y="85.5" width="7.6" height="6" rx="1.5" fill="${st.trim}"/>
  `;

  // 唯一统一外轮廓先填满整只无颈糯米团，再把下半身衣服无缝画进同一条轮廓内
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 126" width="116" height="126">
    <defs>
      <linearGradient id="furTop" x1="0.2" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stop-color="#e7a867"/>
        <stop offset="45%" stop-color="#f0be84"/>
        <stop offset="100%" stop-color="#f7d6ab"/>
      </linearGradient>
      <radialGradient id="cheekFluff" cx="0.45" cy="0.45" r="0.62">
        <stop offset="0%" stop-color="#fffbf4"/>
        <stop offset="68%" stop-color="#fae9cf"/>
        <stop offset="100%" stop-color="#efc99d" stop-opacity="0.2"/>
      </radialGradient>
    </defs>

    <!-- 蒲公英白绒球短尾巴 -->
    <path d="M25 83 C15 81 11 89 15 96 C19 102 30 99 33 92 Z" fill="#fff7ea" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>

    <!-- 远侧薄圆大仓鼠耳 -->
    <g transform="translate(71 25) rotate(18)">
      <path d="M-8 4 C-12 -8 -3 -16 6 -13 C13 -10 13 2 6 8 Z" fill="#dfa266" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M-4 2 C-6 -5 0 -10 5 -8 C9 -6 9 1 4 5 Z" fill="#f2a79e" opacity="0.88"/>
    </g>

    <!-- 远侧短圆小手 -->
    ${farPawSvg}

    <!-- 无颈一体胖糯米团上半身与圆脸（下半身与衣服无缝共生！） -->
    <path d="
      M56 27
      C68 25 80 30 86 39
      C94 41 100 48 98 58
      C97 63 93 67 88 69
      C90 79 90 93 83 103
      C74 114 55 117 41 112
      C27 107 20 94 22 79
      C24 65 30 54 34 45
      C37 34 45 28 56 27 Z
    " fill="url(#furTop)" stroke="${ink}" stroke-width="2.3" stroke-linejoin="round"/>

    <!-- 脸颊奶白柔光 -->
    <ellipse cx="74" cy="58" rx="19" ry="13" fill="#fdf2df" opacity="0.86"/>
    <!-- 横宽鼓鼓毛茸茸大圆腮帮 -->
    <path d="
      M58 56
      C66 51 75 52 81 57
      C87 62 85 72 76 74
      C67 76 57 72 55 64
      C54 60 55 58 58 56 Z
    " fill="url(#cheekFluff)"/>
    <path d="M56 62 Q53 65 56 68 M63 72 Q67 75 71 73" fill="none" stroke="#c89262" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
    <path d="M49 41 Q56 46 62 44" fill="none" stroke="#c37f43" stroke-width="2" stroke-linecap="round" opacity="0.48"/>

    <!-- 粉嫩小鼻头 + 三瓣ω嘴 + 胡须 + 眼睛 -->
    <path d="M86 52.5 Q90 51.6 93 53.2 Q90.8 56 86.8 54.8 Z" fill="#e67f78" stroke="#8c4842" stroke-width="0.9"/>
    ${mouthSvg}
    ${eyeSvg}
    <g stroke="#7c5740" stroke-width="1.0" stroke-linecap="round" opacity="0.58">
      <path d="M57 59 Q49 57 43 59" fill="none"/>
      <path d="M57 62 Q49 63 44 66" fill="none"/>
      <path d="M59 65 Q52 68 48 72" fill="none"/>
    </g>

    <!-- 一体共生当朝服饰与头饰（完全融入同一轮廓，零贴片感！） -->
    ${robeOverlaySvg}
    ${hatSvg}
  </svg>`;
}

// 近侧薄圆粉嫩仓鼠耳（独立随速度晃动）
export function buildHamsterEarSvg() {
  const ink = '#4a3021';
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">
    <path d="M14 29 C6 24 4 12 11 6 C18 1 29 6 29 16 C29 23 23 29 14 29 Z" fill="#ebb174" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M15 24 C10 20 9 13 14 9 C18 6 25 9 25 16 C25 21 20 24 15 24 Z" fill="#f5aea5" opacity="0.9"/>
  </svg>`;
}

// === 2. 超短圆胖仓鼠小肉爪（手脚均大幅缩短，超级圆润软萌！） ===
export function buildTinyFootSvg() {
  const ink = '#4a3021';
  // 画布 32x32，腿长仅 ~15px，圆嘟嘟像一颗可爱小肉丸短腿！
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
    <path d="M9 7 C11 15 14 21 20 24 C23 26 21 29 16 28 C11 27 7 22 6 12 Z"
          fill="#f2c394" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>
    <ellipse cx="21.5" cy="26" rx="5.5" ry="3.4" fill="#f5b4aa" stroke="${ink}" stroke-width="1.5"/>
  </svg>`;
}

export function buildTinyHandSvg() {
  const ink = '#4a3021';
  // 画布 30x22，超短圆滚滚小肉手，像两颗杏仁稳稳搭在车把上！
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 22" width="30" height="22">
    <path d="M6 10 C11 8 17 7 22 9 C26 10 26 15 22 16 C17 17 11 17 6 15 Z"
          fill="#f3c595" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>
    <ellipse cx="23" cy="12.5" rx="4.2" ry="3.2" fill="#f5b4aa" stroke="${ink}" stroke-width="1.4"/>
  </svg>`;
}

// === 3. 紧贴仓鼠短手短脚的「超迷你矮身胖胎逍遥车」 ===
export function buildCompactBikeFrameSvg(frameColor = '#b83b2c') {
  const ink = '#3c291e';
  // 紧凑轴距：后轮(-42, -20, R=20)，前轮(+38, -20, R=18)，总轴距仅 80px！
  // 车座(-20, -56)正下方就是五通中轴(+4, -30)，高挑微后掠车把就在仓鼠胸口前方(+16, -74)！
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 108" width="144" height="108">
    <defs>
      <linearGradient id="frameShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${frameColor}"/>
        <stop offset="100%" stop-color="#6c221a"/>
      </linearGradient>
    </defs>
    <!-- 远侧短握把 -->
    <path d="M98 28 L99 20 Q97 17 88 22" fill="none" stroke="#9e8e7a" stroke-width="4" stroke-linecap="round"/>
    <!-- 紧凑后三角 -->
    <path d="M30 88 L76 74 L56 54 L30 88 Z" fill="none" stroke="${ink}" stroke-width="7.5" stroke-linejoin="round"/>
    <path d="M30 88 L76 74 L56 54 L30 88 Z" fill="none" stroke="url(#frameShade)" stroke-width="4.5" stroke-linejoin="round"/>
    <!-- 超低微笑弯梁主梁：彻底贴合仓鼠圆肚皮底部！ -->
    <path d="M56 54 Q82 64 104 38" fill="none" stroke="${ink}" stroke-width="8.5" stroke-linecap="round"/>
    <path d="M56 54 Q82 64 104 38" fill="none" stroke="url(#frameShade)" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M68 58 Q84 62 96 46" fill="none" stroke="#f0cf7b" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>
    <!-- 短前叉与立管（车把就在仓鼠胸口正前方！） -->
    <path d="M110 88 L98 28" fill="none" stroke="${ink}" stroke-width="8" stroke-linecap="round"/>
    <path d="M110 88 L98 28" fill="none" stroke="url(#frameShade)" stroke-width="5.2" stroke-linecap="round"/>
    <!-- 贴心微后掠高挑小弯把（让仓鼠超短前爪稳稳搭住！） -->
    <path d="M98 28 L97 21 Q95 18 85 25" fill="none" stroke="#dfd2be" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M90 22 L84 26" fill="none" stroke="#5c3622" stroke-width="6.2" stroke-linecap="round"/>
    <!-- 小铜铃 -->
    <path d="M91 17 A4.6 4.6 0 0 1 100 17 Z" fill="#e9bd5c" stroke="#63421a" stroke-width="1.2"/>
    <!-- 加宽圆弧软垫车座 + 迷你靠背托住圆屁股 -->
    <path d="M56 54 L53 47" stroke="#6c4731" stroke-width="5" stroke-linecap="round"/>
    <path d="M36 47 C40 52 64 53 68 47 C69 44 63 42 52 42 C41 42 35 44 36 47 Z" fill="#7c4b31" stroke="${ink}" stroke-width="1.8"/>
    <path d="M36 47 C31 44 31 37 36 35" fill="none" stroke="#7c4b31" stroke-width="4.6" stroke-linecap="round"/>
    <!-- 迷你挡泥板 -->
    <path d="M14 80 A19 19 0 0 1 48 80" fill="none" stroke="${ink}" stroke-width="4.8" stroke-linecap="round"/>
    <path d="M14 80 A19 19 0 0 1 48 80" fill="none" stroke="url(#frameShade)" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M93 78 A18 18 0 0 1 127 78" fill="none" stroke="${ink}" stroke-width="4.6" stroke-linecap="round"/>
    <path d="M93 78 A18 18 0 0 1 127 78" fill="none" stroke="url(#frameShade)" stroke-width="2.4" stroke-linecap="round"/>
    <!-- 前置小链盘（紧贴仓鼠臀腿根正下方 y=52，与短腿黄金比例严丝合缝！） -->
    <circle cx="76" cy="52" r="8" fill="#5e534a" stroke="${ink}" stroke-width="1.6"/>
    <circle cx="76" cy="52" r="3.2" fill="#d9cbb4"/>
  </svg>`;
}

export function buildCompactWheelSvg(era = 'classic') {
  const rimColor = era === 'wood' ? '#8c6036' : era === 'bronze' ? '#c4974d' : '#e4dccd';
  const spokeColor = era === 'wood' ? '#7a522e' : era === 'bronze' ? '#b28642' : '#c9c0b1';
  const spokes = era === 'wood' ? 6 : 8;
  let spokeLines = '';
  for (let i = 0; i < spokes; i++) {
    const a = (Math.PI * 2 * i) / spokes;
    const x2 = (26 + Math.cos(a) * 16).toFixed(1);
    const y2 = (26 + Math.sin(a) * 16).toFixed(1);
    spokeLines += `<line x1="26" y1="26" x2="${x2}" y2="${y2}" stroke="${spokeColor}" stroke-width="${era === 'wood' ? '2.1' : '1.2'}"/>`;
  }
  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52" width="52" height="52">
    <circle cx="26" cy="26" r="21" fill="none" stroke="${era === 'rubber' ? '#2c2827' : '#3c2f26'}" stroke-width="7.2"/>
    <circle cx="26" cy="26" r="17.8" fill="none" stroke="${era === 'rubber' ? '#dfd4bf' : '#c9b28d'}" stroke-width="2"/>
    <circle cx="26" cy="26" r="16.2" fill="none" stroke="${rimColor}" stroke-width="2"/>
    ${spokeLines}
    <circle cx="26" cy="26" r="4.6" fill="${era === 'bronze' ? '#d4a34d' : '#8d3024'}" stroke="#3c291e" stroke-width="1.5"/>
    <circle cx="26" cy="26" r="1.8" fill="#f3e6cc"/>
  </svg>`;
}
