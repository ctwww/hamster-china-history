// 事件卷首导览弹窗、华夏史册总目四标签抽屉（含 IME 安全实时搜索）与观察考据弹窗控制器
import * as Registry from '../core/registry.js';
import {
  resolveSpecificMuseumLink,
  buildSpecificTopicEncyclopediaLink,
} from '../content/museum-deep-links.js';

const CATEGORY_META = Object.freeze({
  person: Object.freeze({ badge: '人', label: '代表人物', full: '人 · 代表人物' }),
  object: Object.freeze({ badge: '物', label: '历史文物', full: '物 · 历史文物' }),
  scene: Object.freeze({ badge: '景', label: '时代景观', full: '景 · 时代景观' }),
});

const MUSEUM_URL_RE = /博物馆|博物院|纪念馆|美术馆|陈列馆|遗址|故宫|数字敦煌|馆藏|museum|dpm\.org|chnmuseum|sxhm|bmy\.com|gansumuseum|chnmus|hubeimuseum|njmuseum|zhejiangmuseum|hnmuseum|shanghaimuseum|sxdpm|bmy|ihp|lxm|ermuseum|sanxingdui|liangzhu/i;
const CLASSICAL_URL_RE = /ctext\.org|wikisource|guoxue|shuge/i;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isMuseumLink(name, url) {
  const text = `${name || ''} ${url || ''}`;
  if (CLASSICAL_URL_RE.test(text) && !/博物馆|博物院|纪念馆|遗址/.test(name || '')) {
    return false;
  }
  return MUSEUM_URL_RE.test(text) || !CLASSICAL_URL_RE.test(text);
}

function normalizeCategory(rawCat, kind = '') {
  const cat = String(rawCat || '').trim().toLowerCase();
  if (cat === 'person' || cat === 'object' || cat === 'scene') return cat;
  if (cat === 'event') return 'scene';
  const k = String(kind || '');
  if (/人物|群星|群像|帝王|名臣|诗人|词人|将领|学者|名家|英雄|先驱|思想家|科学家|医家|僧侣/.test(k)) {
    return 'person';
  }
  if (/器物|文物|青铜|瓷器|书画|典籍|发明|农具|服饰|舟车|货币|玉器|乐器|兵器|纸墨|丝帛|宝船/.test(k)) {
    return 'object';
  }
  return 'scene';
}

function normalizeLookupText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\s·、，。；：“”‘’《》【】（）()—\-·]/g, '');
}

function isNonEmptyStr(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

export class AtlasModalController {
  constructor(ctx) {
    this.ctx = ctx;
    this.$ = ctx.$;
    this._expandedDynasties = new Set();
    this._codexQuery = '';
    this._atlasCategory = 'all';
    this._atlasShowAll = false;
    this._activeBriefEventId = null;
  }

  bindEvents() {
    // 左上展签「事件导览」按钮：随时打开当前事件的卷首四联导览弹窗
    const briefBtn = this.$('btnEventBrief');
    if (briefBtn) {
      briefBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ctx.audio.unlock();
        const st = this.ctx.store.currentStation;
        if (st?.id) this.openEventBriefModal(st.id);
        briefBtn.blur();
      });
    }

    this.$('btnCodex').addEventListener('click', () => {
      this.ctx.audio.unlock();
      const rawTab = this.ctx.store.codexTab || 'dynasties';
      this.openCodex(rawTab === 'stations' ? 'dynasties' : rawTab);
    });

    // 史册抽屉 4 Tab 切换
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        this.openCodex(tab);
      });
    });
  }

  closeModals() {
    this.$('observeModal').hidden = true;
    this.$('codexDrawer').hidden = true;
    if (this.$('eventBriefModal')) this.$('eventBriefModal').hidden = true;
  }

  locateAndObserveItem(stationId, spotIndex, fallbackItem = null) {
    const { store, tour, audio } = this.ctx;
    const targetStation = (store.stations || []).find((s) => s.id === stationId);
    if (!targetStation) return;
    audio.unlock();
    this.$('eventBriefModal').hidden = true;
    this.$('codexDrawer').hidden = true;
    if (store.introVisible) {
      store.dismissIntro();
    }
    if (store.currentStation?.id !== targetStation.id) {
      if (tour.active) tour.jumpToStation(targetStation.index);
      store.selectStation(targetStation.index);
    }
    const spots = targetStation.stageHotspots || targetStation.hotspots || [];
    const spot = (spotIndex >= 0 && spots[spotIndex])
      ? spots[spotIndex]
      : spots.find((s) => s.label === fallbackItem?.label) || null;
    if (spot) {
      // 若具备世界坐标锚点，定位画布进度丝线使该人/物/景落于视野中央
      const anchorX = spot.anchor?.x;
      if (typeof anchorX === 'number' && Number.isFinite(anchorX)) {
        const travel = Math.max(1, store.stageTravel || 6400);
        const ratio = Math.max(0, Math.min(1, (anchorX - 360) / travel));
        this.ctx.seekStageTo(ratio);
      }
      const idx = spots.indexOf(spot);
      if (idx >= 0) store.markHotspotRead(targetStation.id, idx);
      store.markItemDiscovered?.(targetStation.id, spot);
      this.openObserveModal(targetStation, spot);
      this.ctx.renderHotspots();
    } else if (fallbackItem) {
      this.openObserveModal(targetStation, {
        category: normalizeCategory(fallbackItem.category),
        label: fallbackItem.label,
        lead: fallbackItem.brief || fallbackItem.lead || '',
        sections: fallbackItem.sections || [],
        links: fallbackItem.links || (fallbackItem.museum?.url ? [[fallbackItem.museum.name || '博物馆专题', fallbackItem.museum.url]] : []),
      });
    }
  }

  // ==========================================================================
  // 观察考据弹窗（#observeModal）与博物馆跳转卡片渲染
  // ==========================================================================

  openObserveModal(st, spot) {
    const cat = normalizeCategory(spot.category, spot.kind);
    const hasDialogue = Boolean(spot.monologue?.text || spot.dialogue?.greeting || (Array.isArray(spot.dialogue?.choices) && spot.dialogue.choices.length > 0));
    const catLabel = hasDialogue && cat === 'person'
      ? '人 · 可交互历史人物'
      : (CATEGORY_META[cat]?.full || '景 · 时代景观');
    const kicker = this.$('obsKind');
    kicker.textContent = `${st.title} · ${catLabel}`;
    kicker.dataset.category = cat;

    const collectedEl = this.$('obsCollected');
    if (collectedEl) {
      collectedEl.hidden = !this.ctx.isItemDiscovered(st.id, spot);
    }

    this.$('obsTitle').textContent = spot.label || '';
    this.$('obsLead').textContent = spot.lead || '';
    this._renderObserveDialogue(spot);
    this.$('obsSections').innerHTML = (spot.sections || [])
      .map(([title, text]) => `<div class="obs-sec"><h4>${escapeHtml(title)}</h4><p>${escapeHtml(text)}</p></div>`)
      .join('');

    // 底部醒目区：核心目标是「一点击直达该具体文物/人物/史实的详尽官方介绍」，彻底过滤所有裸首页！
    const rawLinks = [];
    const seenLinkUrls = new Set();
    const isBareHomepage = (u) => {
      try {
        const parsed = new URL(u);
        const p = parsed.pathname.replace(/\/+$/, '');
        return !parsed.search && (p === '' || /^\/(?:index|home|default)\.(?:html?|php|jsp|aspx?)$/i.test(p));
      } catch {
        return false;
      }
    };
    const pushResolvedLink = (name, url, isExactOverride = null) => {
      if (!isNonEmptyStr(url)) return;
      const resolved = resolveSpecificMuseumLink(name, spot.label || '', url);
      if (!resolved.url || seenLinkUrls.has(resolved.url)) return;
      if (isBareHomepage(resolved.url)) return; // 绝不展示无具体内容的裸首页链接
      seenLinkUrls.add(resolved.url);
      rawLinks.push([
        resolved.name,
        resolved.url,
        isExactOverride !== null ? isExactOverride : resolved.isExactArtifact,
        resolved.isExactArtifact ? 'official-artifact' : 'museum-collection',
      ]);
    };

    // 1. 若原链接能命中具体官方博物馆文物单页（.shtml 精准详情页），放在最前醒目位置
    if (spot.museum?.url) {
      pushResolvedLink(spot.museum.name || '权威馆藏专题', spot.museum.url);
    }
    if (Array.isArray(spot.links)) {
      for (const pair of spot.links) {
        if (Array.isArray(pair) && pair.length >= 2 && isNonEmptyStr(pair[1])) {
          pushResolvedLink(pair[0] || '官方专题', pair[1]);
        }
      }
    }
    // 2. 始终提供直达该具体文物 / 人物 / 史实词条的权威详尽介绍页（国内直开，100% 精准命中）
    const topicEntry = buildSpecificTopicEncyclopediaLink(
      spot.label || '',
      normalizeCategory(spot.category, spot.kind) === 'person',
    );
    if (topicEntry && !seenLinkUrls.has(topicEntry.url)) {
      // 若前面全是博物馆总目列表页（非单件文物详页），把精准具体词条介绍置顶，让玩家一点即看详尽介绍
      const hasExactOfficialArtifact = rawLinks.some(([, , isEx, k]) => isEx && k === 'official-artifact');
      if (hasExactOfficialArtifact) {
        rawLinks.push([topicEntry.name, topicEntry.url, true, 'topic']);
      } else {
        rawLinks.unshift([topicEntry.name, topicEntry.url, true, 'topic']);
      }
      seenLinkUrls.add(topicEntry.url);
    }

    const linksWrap = this.$('obsLinks');
    if (rawLinks.length > 0) {
      linksWrap.hidden = false;
      linksWrap.innerHTML = `
        <div class="obs-links-head">具体文物与人物详尽介绍</div>
        <div class="obs-links-list">
          ${rawLinks.map(([name, url, isExact, kind]) => {
            const cta = kind === 'topic'
              ? '直达详尽词条介绍 ↗'
              : (kind === 'official-artifact' ? '查看官方文物详介 ↗' : '浏览官方数字典藏 ↗');
            return `
              <a class="obs-museum-card" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
                <span class="museum-card-name">${escapeHtml(name)}</span>
                <span class="museum-card-cta">${cta}</span>
              </a>
            `;
          }).join('')}
        </div>
      `;
    } else {
      linksWrap.hidden = true;
      linksWrap.innerHTML = '';
    }

    this.$('observeModal').hidden = false;
  }

  // 渲染人物第一人称内心独白与多轮点击交互对话区（#obsDialogue）
  _renderObserveDialogue(spot) {
    const wrap = this.$('obsDialogue');
    if (!wrap) return;
    const mono = spot?.monologue;
    const dlg = spot?.dialogue;
    const choices = Array.isArray(dlg?.choices) ? dlg.choices.filter((c) => c?.q && c?.a) : [];
    const opening = dlg?.greeting || mono?.text || '';

    if (!opening && choices.length === 0) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }

    const toneMap = {
      whisper: '喃喃自语',
      solemn: '肃穆心声',
      bold: '豪迈朗声',
      urgent: '激昂直斥',
      wistful: '悠远感怀',
    };
    const toneKey = mono?.tone || 'whisper';
    const toneText = toneMap[toneKey] || '人物心声';

    wrap.hidden = false;
    wrap.dataset.tone = toneKey;
    wrap.innerHTML = `
      <div class="obs-dlg-head">
        <span class="obs-dlg-title">人物心声 · 面对面搭话</span>
        <span class="obs-dlg-tone" data-tone="${escapeHtml(toneKey)}">${escapeHtml(toneText)}</span>
      </div>
      <div class="obs-dlg-speech" id="obsDlgSpeech">
        <p class="obs-dlg-quote">「${escapeHtml(opening)}」</p>
        ${mono?.text && dlg?.greeting && mono.text !== dlg.greeting
          ? `<p class="obs-dlg-submono">内心独白：${escapeHtml(mono.text)}</p>`
          : ''}
      </div>
      ${choices.length > 0 ? `
        <div class="obs-dlg-choices" id="obsDlgChoices">
          ${choices.map((c, idx) => `
            <button type="button" class="obs-dlg-qbtn" data-choice-idx="${idx}">
              <span class="obs-dlg-qtag">问</span>
              <span>${escapeHtml(c.q)}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    `;

    const speechEl = wrap.querySelector('#obsDlgSpeech');
    const btns = [...wrap.querySelectorAll('.obs-dlg-qbtn')];
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.choiceIdx);
        const item = choices[idx];
        if (!item || !speechEl) return;
        const wasActive = btn.classList.contains('is-active');
        btns.forEach((b) => b.classList.remove('is-active'));
        if (wasActive) {
          speechEl.innerHTML = `
            <p class="obs-dlg-quote">「${escapeHtml(opening)}」</p>
            ${mono?.text && dlg?.greeting && mono.text !== dlg.greeting
              ? `<p class="obs-dlg-submono">内心独白：${escapeHtml(mono.text)}</p>`
              : ''}
          `;
        } else {
          btn.classList.add('is-active');
          speechEl.innerHTML = `
            <p class="obs-dlg-asked">你问：「${escapeHtml(item.q)}」</p>
            <p class="obs-dlg-quote">「${escapeHtml(item.a)}」</p>
          `;
        }
        btn.blur();
      });
    });
  }

  // ==========================================================================
  // 事件卷首导览弹窗（#eventBriefModal · 温润宣纸四联卡片）
  // ==========================================================================

  _resolveCausalEntries(rawList, excludeId) {
    const dynasties = this.ctx.getDynastyCatalog();
    const allEvents = dynasties.flatMap((d) => d.events || []);
    const byId = new Map();
    const byTitle = new Map();
    const byNormTitle = new Map();

    for (const ev of allEvents) {
      if (ev.id) byId.set(ev.id, ev);
      if (ev.eventId) byId.set(ev.eventId, ev);
      if (ev.catalogEventId) byId.set(ev.catalogEventId, ev);
      if (ev.stationId) byId.set(ev.stationId, ev);
      if (ev.title) {
        byTitle.set(ev.title.trim(), ev);
        byNormTitle.set(normalizeLookupText(ev.title), ev);
      }
    }

    const list = Array.isArray(rawList) ? rawList : (isNonEmptyStr(rawList) ? [rawList] : []);
    const out = [];
    const seen = new Set();

    for (const raw of list) {
      let matched = null;
      let displayLabel = '';
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        displayLabel = trimmed;
        matched = byId.get(trimmed)
          || byTitle.get(trimmed)
          || byNormTitle.get(normalizeLookupText(trimmed))
          || null;
      } else if (raw && typeof raw === 'object') {
        const refId = raw.id || raw.eventId;
        matched = (refId && byId.get(refId)) || (raw.title && byTitle.get(raw.title.trim())) || null;
        displayLabel = raw.title || matched?.title || '';
      }
      if (!displayLabel) continue;
      const key = matched ? matched.id : displayLabel;
      if (matched && matched.id === excludeId) continue;
      if (seen.has(key)) continue;
      seen.add(key);

      out.push({
        label: matched?.title || displayLabel,
        yearLabel: matched?.yearLabel || '',
        dynastyName: matched?.dynastyName || '',
        eventId: matched?.id || null,
        isLive: Boolean(matched && (matched.status === 'ready' || matched.stationId)),
        clickable: Boolean(matched),
      });
    }
    return out;
  }

  _extractEventHighlightsList(ev, overview) {
    const rawHighlights = (Array.isArray(ev?.eventHighlights) && ev.eventHighlights.length > 0)
      ? ev.eventHighlights
      : (Array.isArray(overview?.highlights) && overview.highlights.length > 0
          ? overview.highlights
          : (Array.isArray(overview?.eventHighlights) ? overview.eventHighlights : []));

    const normalized = [];
    for (const h of rawHighlights) {
      if (typeof h === 'string' && h.trim()) {
        normalized.push({ title: '', lead: h.trim(), sections: [], links: [] });
      } else if (h && typeof h === 'object') {
        const title = h.label || h.title || '';
        const lead = h.lead || '';
        const sections = Array.isArray(h.sections) ? h.sections.filter((s) => Array.isArray(s) && s.length >= 2) : [];
        const links = Array.isArray(h.links) ? h.links.filter((l) => Array.isArray(l) && l.length >= 2 && isNonEmptyStr(l[1])) : [];
        if (title || lead || sections.length > 0) {
          normalized.push({ title, lead, sections, links });
        }
      }
    }

    // 若为规划中或尚未沉淀独立 eventHighlights 的事件，从其考据条目与影响提炼经典要点
    if (normalized.length === 0) {
      if (isNonEmptyStr(ev?.impact)) {
        normalized.push({ title: '核心历史影响', lead: ev.impact, sections: [], links: [] });
      }
      for (const item of (ev?.items || []).slice(0, 4)) {
        if (!item?.label) continue;
        const links = item.museum?.url
          ? [[item.museum.name || '博物馆专题', item.museum.url]]
          : (Array.isArray(item.links) ? item.links : []);
        normalized.push({
          title: item.label,
          lead: item.brief || item.lead || '',
          sections: [],
          links,
        });
      }
    }
    return normalized;
  }

  _collectEventMuseumLinks(ev, overview) {
    const seen = new Set();
    const out = [];
    const add = (name, url) => {
      if (!isNonEmptyStr(url)) return;
      const cleanUrl = url.trim();
      const key = cleanUrl;
      if (seen.has(key)) return;
      seen.add(key);
      out.push([isNonEmptyStr(name) ? name.trim() : '权威博物馆专题', cleanUrl]);
    };
    for (const item of ev?.items || []) {
      if (item?.museum?.url) add(item.museum.name || `${item.label} · 馆藏专题`, item.museum.url);
      for (const pair of item?.links || []) {
        if (Array.isArray(pair) && pair.length >= 2) add(pair[0], pair[1]);
      }
    }
    for (const pair of overview?.links || []) {
      if (Array.isArray(pair) && pair.length >= 2) add(pair[0], pair[1]);
    }
    return out;
  }

  openEventBriefModal(eventId) {
    const ev = this.ctx.getEventRecord(eventId);
    if (!ev) return;
    this._activeBriefEventId = ev.id;

    const dynasties = this.ctx.getDynastyCatalog();
    const dynasty = dynasties.find((d) => d.id === ev.dynastyId) || this.ctx.getCurrentDynasty();
    const overview = ev.eventOverview || this.ctx.store.currentEventOverview || {};
    const isLive = ev.status === 'ready' || Boolean(ev.stationId);
    const isCurrent = isLive && this.ctx.store.currentStation?.id === ev.stationId;

    // 头部：一级朝代徽章 + 状态 + 标题 + 精确纪年与地点
    const badgeEl = this.$('ebDynastyBadge');
    if (badgeEl) {
      badgeEl.textContent = `第 ${dynasty?.num || ev.dynastyNum || 1} 朝 · ${dynasty?.name || ev.dynastyName || ''}`;
    }
    const statusEl = this.$('ebStatusBadge');
    if (statusEl) {
      statusEl.textContent = isLive ? '已上线长卷' : '博物总目 · 规划预告';
      statusEl.className = `eb-status-badge ${isLive ? 'is-live' : 'is-planned'}`;
    }
    this.$('ebTitle').textContent = ev.title || '';
    const metaParts = [ev.yearLabel || dynasty?.range || '', ev.region || ''].filter(Boolean);
    this.$('ebMeta').textContent = metaParts.join(' · ');
    const quoteEl = this.$('ebQuote');
    if (quoteEl) {
      const cq = overview.classicQuote || ev.classicQuote || null;
      if (cq && isNonEmptyStr(cq.text)) {
        quoteEl.hidden = false;
        quoteEl.classList.add('is-classic');
        quoteEl.innerHTML = `<span class="eb-quote-text">「${escapeHtml(cq.text)}」</span>${
          isNonEmptyStr(cq.source) ? `<span class="eb-quote-source">—— ${escapeHtml(cq.source)}</span>` : ''
        }`;
      } else if (isNonEmptyStr(ev.quote)) {
        quoteEl.hidden = false;
        quoteEl.classList.remove('is-classic');
        quoteEl.textContent = ev.quote;
      } else {
        quoteEl.hidden = true;
        quoteEl.classList.remove('is-classic');
        quoteEl.textContent = '';
      }
    }

    // 联卡 1：事件始末（起因、经过与历史意义）
    const summaryBody = this.$('ebSummaryBody');
    const bgText = overview.background || ev.overview || ev.station?.dwell || dynasty?.summary || '暂无详细介绍';
    const impactText = overview.impact || ev.impact || '';
    const tagsHtml = (ev.tags || []).length
      ? `<div class="tags">${ev.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>`
      : '';
    summaryBody.innerHTML = `
      <p class="eb-para">${escapeHtml(bgText)}</p>
      ${impactText ? `<div class="eb-impact-box"><strong>历史意义：</strong>${escapeHtml(impactText)}</div>` : ''}
      ${tagsHtml}
    `;

    // 联卡 2：历史因果脉络（上一事件 ⇄ 当前事件 ⇄ 下一事件）
    const causalBody = this.$('ebCausalBody');
    causalBody.innerHTML = '';
    const allFlatEvents = dynasties.flatMap((d) => (d.events || []).map((e) => ({ ...e, _dynastyName: d.name })));
    const flatIdx = allFlatEvents.findIndex((e) => e.id === ev.id || e.catalogEventId === ev.catalogEventId);

    let causedList = this._resolveCausalEntries(overview.causedBy || ev.causedBy, ev.id);
    if (!causedList.length && flatIdx > 0) {
      const prevEv = allFlatEvents[flatIdx - 1];
      causedList = [{
        label: prevEv.title,
        yearLabel: prevEv.yearLabel || '',
        dynastyName: prevEv._dynastyName || prevEv.dynastyName || '',
        eventId: prevEv.id,
        isLive: prevEv.status === 'ready' || Boolean(prevEv.stationId),
        clickable: true,
      }];
    }

    let ledList = this._resolveCausalEntries(overview.ledTo || ev.ledTo, ev.id);
    if (!ledList.length && flatIdx >= 0 && flatIdx < allFlatEvents.length - 1) {
      const nextEv = allFlatEvents[flatIdx + 1];
      ledList = [{
        label: nextEv.title,
        yearLabel: nextEv.yearLabel || '',
        dynastyName: nextEv._dynastyName || nextEv.dynastyName || '',
        eventId: nextEv.id,
        isLive: nextEv.status === 'ready' || Boolean(nextEv.stationId),
        clickable: true,
      }];
    }

    const buildCausalGroup = (title, entries) => {
      const grp = document.createElement('div');
      grp.className = 'eb-causal-group';
      grp.innerHTML = `<div class="eb-causal-label">${title}</div>`;
      for (const item of entries.slice(0, 3)) {
        if (item.clickable && item.eventId) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `eb-causal-node ${item.isLive ? 'is-live' : 'is-planned'}`;
          btn.innerHTML = `
            <span>${escapeHtml(item.label)}${item.yearLabel ? ` <small style="opacity:.72">(${escapeHtml(item.yearLabel)})</small>` : ''}</span>
            <span style="flex:none;font-size:11px;color:var(--cinnabar-deep);font-weight:600">${item.isLive ? '直达 ↗' : '导览 →'}</span>
          `;
          btn.addEventListener('click', () => {
            if (item.isLive) {
              this.$('eventBriefModal').hidden = true;
              this.ctx.navigateToEvent(item.eventId);
            } else {
              this.openEventBriefModal(item.eventId);
            }
          });
          grp.appendChild(btn);
        } else {
          const note = document.createElement('div');
          note.className = 'eb-para';
          note.style.padding = '4px 8px';
          note.style.borderRadius = '3px';
          note.style.background = 'rgba(255, 252, 245, 0.72)';
          note.textContent = item.label;
          grp.appendChild(note);
        }
      }
      return grp;
    };

    if (causedList.length) {
      causalBody.appendChild(buildCausalGroup('前因 · 上一历史节点', causedList));
      const arrow1 = document.createElement('div');
      arrow1.className = 'eb-causal-arrow';
      arrow1.textContent = '↓';
      causalBody.appendChild(arrow1);
    }

    const curNode = document.createElement('div');
    curNode.className = 'eb-causal-current';
    curNode.textContent = `当前事件：${ev.title}`;
    causalBody.appendChild(curNode);

    if (ledList.length) {
      const arrow2 = document.createElement('div');
      arrow2.className = 'eb-causal-arrow';
      arrow2.textContent = '↓';
      causalBody.appendChild(arrow2);
      causalBody.appendChild(buildCausalGroup('后果 · 承启下一历史节点', ledList));
    }

    // 联卡 3：本事件收录的「人 / 物 / 景」清单
    const itemsBody = this.$('ebItemsBody');
    itemsBody.innerHTML = '';
    const items = ev.items || [];
    if (!items.length) {
      itemsBody.innerHTML = '<p class="eb-para">该事件相关人物、文物与景观考据整理中。</p>';
    } else {
      for (const item of items.slice(0, 8)) {
        const cat = normalizeCategory(item.category);
        const badge = CATEGORY_META[cat]?.badge || '景';
        const discovered = isLive && this.ctx.isItemDiscovered(ev.stationId, item, item.spotIndex ?? -1);
        const brief = item.brief || item.lead || '';
        const museum = item.museum?.url ? item.museum : null;

        if (isLive && item.source === 'station' && ev.stationId) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'eb-item-row eb-item-btn';
          btn.innerHTML = `
            <div class="eb-item-head">
              <span class="eb-item-name"><span class="cat-seal kind-${cat}">${badge}</span>${escapeHtml(item.label)}</span>
              <span style="font-size:10.5px;color:${discovered ? '#2c5b4f' : 'var(--cinnabar-deep)'};flex:none">${discovered ? '✓ 已收录' : '定位考据 →'}</span>
            </div>
            ${brief ? `<p class="eb-item-desc">${escapeHtml(brief)}</p>` : ''}
          `;
          btn.addEventListener('click', () => {
            this.locateAndObserveItem(ev.stationId, item.spotIndex ?? -1, item);
          });
          itemsBody.appendChild(btn);
        } else {
          const row = document.createElement('div');
          row.className = 'eb-item-row';
          const linkUrl = museum?.url || item.links?.[0]?.[1] || '';
          const linkName = museum?.name || item.links?.[0]?.[0] || '博物馆专题';
          row.innerHTML = `
            <div class="eb-item-head">
              <span class="eb-item-name"><span class="cat-seal kind-${cat}">${badge}</span>${escapeHtml(item.label)}</span>
              ${discovered ? '<span style="font-size:10.5px;color:#2c5b4f;flex:none">✓ 已收录</span>' : ''}
            </div>
            ${brief ? `<p class="eb-item-desc">${escapeHtml(brief)}</p>` : ''}
            ${linkUrl ? `<div class="eb-item-links"><a class="mini-museum-link" href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkName)} · 前往专题 ↗</a></div>` : ''}
          `;
          itemsBody.appendChild(row);
        }
      }
    }

    // 联卡 4：事件经典考据要点（完整承接 eventHighlights，一字不丢）
    const hlBody = this.$('ebHighlightsBody');
    const highlights = this._extractEventHighlightsList(ev, overview);
    if (!highlights.length) {
      hlBody.innerHTML = '<p class="eb-para">本事件以博物总目与核心馆藏为主，可点击下方权威博物馆专题深入研读。</p>';
    } else {
      const ul = document.createElement('ul');
      ul.className = 'eb-highlights-list';
      for (const h of highlights) {
        const li = document.createElement('li');
        const parts = [];
        if (h.title) parts.push(`<strong>${escapeHtml(h.title)}</strong>`);
        if (h.lead) parts.push(escapeHtml(h.lead));
        for (const [secTitle, secText] of h.sections) {
          parts.push(`<br><span style="color:var(--cinnabar-deep);font-weight:600">${escapeHtml(secTitle)}：</span>${escapeHtml(secText)}`);
        }
        if (h.links?.length) {
          const linkTags = h.links.map(([n, u]) => (
            `<a class="mini-museum-link" style="margin-top:4px;margin-right:5px" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(n)} ↗</a>`
          )).join('');
          parts.push(`<div>${linkTags}</div>`);
        }
        li.innerHTML = parts.join('');
        ul.appendChild(li);
      }
      hlBody.innerHTML = '';
      hlBody.appendChild(ul);
    }

    // 底部行动栏（已上线事件一键进入；规划事件呈现权威博物馆专题直达）
    const footer = this.$('ebFooter');
    footer.innerHTML = '';
    const museumLinks = this._collectEventMuseumLinks(ev, overview);

    if (isLive) {
      const enterBtn = document.createElement('button');
      enterBtn.type = 'button';
      enterBtn.className = 'btn-primary';
      enterBtn.textContent = isCurrent ? '返回当前画卷继续骑行' : '启程进入本事件长卷 →';
      enterBtn.addEventListener('click', () => {
        this.$('eventBriefModal').hidden = true;
        if (!isCurrent) {
          this.ctx.navigateToEvent(ev.stationId || ev.id);
        }
      });
      const actWrap = document.createElement('div');
      actWrap.className = 'eb-footer-actions';
      if (museumLinks.length > 0) {
        const [mName, mUrl] = museumLinks[0];
        const mA = document.createElement('a');
        mA.className = 'mini-museum-link';
        mA.href = mUrl;
        mA.target = '_blank';
        mA.rel = 'noopener noreferrer';
        mA.textContent = `${mName} · 前往博物馆专题 ↗`;
        actWrap.appendChild(mA);
      }
      actWrap.appendChild(enterBtn);
      footer.appendChild(actWrap);
    } else {
      const note = document.createElement('span');
      note.className = 'eb-footer-note';
      note.textContent = '规划中历史事件 · 敬请期待画卷精绘上线';
      footer.appendChild(note);

      if (museumLinks.length > 0) {
        const actWrap = document.createElement('div');
        actWrap.className = 'eb-footer-actions';
        for (const [mName, mUrl] of museumLinks.slice(0, 2)) {
          const mA = document.createElement('a');
          mA.className = 'mini-museum-link';
          mA.href = mUrl;
          mA.target = '_blank';
          mA.rel = 'noopener noreferrer';
          mA.textContent = `${mName} · 前往博物馆专题 ↗`;
          actWrap.appendChild(mA);
        }
        footer.appendChild(actWrap);
      }
    }

    this.$('eventBriefModal').hidden = false;
    const box = this.$('eventBriefModal')?.querySelector('.modal-box');
    if (box) box.scrollTop = 0;
  }

  // ==========================================================================
  // 「华夏史册总目」抽屉（#codexDrawer · 4 Tab 两级博物图谱）
  // ==========================================================================

  _updateCodexStats() {
    const dynasties = this.ctx.getDynastyCatalog();
    const allEvents = dynasties.flatMap((d) => d.events || []);
    const readyEvents = allEvents.filter((e) => e.status === 'ready' || e.stationId);
    const visitedReady = readyEvents.filter((e) => this.ctx.isEventVisited(e)).length;
    const discoveredCount = (this.ctx.store?.discoveredItems || this.ctx.store?.progress?.discoveredItems || []).length;
    const statsEl = this.$('codexStats');
    if (statsEl) {
      statsEl.textContent = `20 朝 · 已漫游 ${visitedReady} / ${readyEvents.length} 上线事件（总目 ${allEvents.length} 件）· 收录 ${discoveredCount} 处人·物·景`;
    }
  }

  onItemDiscovered() {
    const drawer = this.$('codexDrawer');
    if (!drawer || drawer.hidden) return;
    this._updateCodexStats();
    if (this.ctx.store.codexTab === 'atlas') {
      this._renderAtlasList();
    }
  }

  openCodex(tab = 'dynasties') {
    const normalizedTab = tab === 'stations' ? 'dynasties' : (tab || 'dynasties');
    this.ctx.store.codexTab = normalizedTab;
    document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-tab') === normalizedTab);
    });
    this._updateCodexStats();

    const body = this.$('codexBody');
    body.innerHTML = '';

    if (normalizedTab === 'dynasties') {
      this._renderCodexDynastiesTab(body);
    } else if (normalizedTab === 'atlas') {
      this._renderCodexAtlasTab(body);
    } else if (normalizedTab === 'timeline') {
      this._renderCodexTimelineTab(body);
    } else {
      this._renderCodexGlossaryTab(body);
    }

    this.$('codexDrawer').hidden = false;
  }

  _renderCodexDynastiesTab(body) {
    const searchWrap = document.createElement('div');
    searchWrap.className = 'codex-search-wrap';
    searchWrap.innerHTML = `
      <input type="search" class="codex-search-input" id="codexSearchInput" placeholder="搜事件名、朝代、人物、文物或博物馆…" autocomplete="off">
      <button type="button" class="codex-search-clear" id="codexSearchClear" aria-label="清空搜索" ${this._codexQuery ? '' : 'hidden'}>✕</button>
    `;
    body.appendChild(searchWrap);

    const listWrap = document.createElement('div');
    listWrap.className = 'codex-list-wrap';
    listWrap.id = 'codexDynastiesList';
    body.appendChild(listWrap);

    const input = searchWrap.querySelector('#codexSearchInput');
    const clearBtn = searchWrap.querySelector('#codexSearchClear');
    input.value = this._codexQuery;

    let isComposing = false;
    const refreshTree = () => {
      const q = (input.value || '').trim();
      this._codexQuery = q;
      clearBtn.hidden = !q;
      this._paintDynastyTree(listWrap, q);
    };

    // IME 组合输入期间跳过中间态重绘，待上屏后一次性更新
    input.addEventListener('compositionstart', () => {
      isComposing = true;
    });
    input.addEventListener('compositionend', () => {
      isComposing = false;
      refreshTree();
    });
    input.addEventListener('input', (e) => {
      if (isComposing || e.isComposing) return;
      refreshTree();
    });
    clearBtn.addEventListener('click', () => {
      input.value = '';
      this._codexQuery = '';
      clearBtn.hidden = true;
      this._paintDynastyTree(listWrap, '');
      input.focus();
    });

    this._paintDynastyTree(listWrap, this._codexQuery);
  }

  _paintDynastyTree(container, query) {
    container.innerHTML = '';
    const dynasties = this.ctx.getDynastyCatalog();
    const currentDynastyId = this.ctx.getCurrentDynasty()?.id || '';
    const currentStationId = this.ctx.store.currentStation?.id || '';

    // 默认展开当前所在朝代
    if (this._expandedDynasties.size === 0 && currentDynastyId) {
      this._expandedDynasties.add(currentDynastyId);
    }

    if (query) {
      // 实时调用 registry.searchHistoryAtlas 并与朝代树精准匹配
      const atlasRes = typeof Registry.searchHistoryAtlas === 'function'
        ? Registry.searchHistoryAtlas(query)
        : { events: [], items: [] };
      const matchedEventIds = new Set((atlasRes.events || []).map((e) => e.id || e.eventId));
      const qLower = query.toLowerCase();

      const filteredGroups = [];
      for (const d of dynasties) {
        // 仅按朝代名/全称/年代整朝命中，不把朝代 summary 混入，避免搜「黄道婆」带出整个元朝全部事件
        const dMatch = `${d.name} ${d.fullName || ''} ${d.range || ''}`.toLowerCase().includes(qLower);
        const matchedEvs = (d.events || []).filter((ev) => {
          if (dMatch || matchedEventIds.has(ev.id) || matchedEventIds.has(ev.catalogEventId)) return true;
          const hay = [
            ev.title, ev.yearLabel, ev.region, ev.overview, ev.impact,
            ev.classicQuote?.text || '', ev.classicQuote?.source || '',
            ...(ev.tags || []),
            ...(ev.items || []).map((it) => `${it.label || ''} ${it.brief || ''} ${it.museum?.name || ''}`),
          ].join(' ').toLowerCase();
          return hay.includes(qLower);
        });
        if (matchedEvs.length > 0) {
          filteredGroups.push({ dynasty: d, events: matchedEvs });
        }
      }

      if (!filteredGroups.length && !(atlasRes.items || []).length) {
        container.innerHTML = `<div class="codex-empty">未找到与「${escapeHtml(query)}」相关的朝代、事件或馆藏，试试搜「丝绸之路」「青铜」「故宫博物院」「李白」。</div>`;
        return;
      }

      const totalHits = filteredGroups.reduce((sum, g) => sum + g.events.length, 0);
      const bar = document.createElement('div');
      bar.className = 'codex-tree-toolbar';
      bar.innerHTML = `<span>检索到 ${filteredGroups.length} 个朝代 · ${totalHits} 件相关历史事件</span>`;
      container.appendChild(bar);

      for (const { dynasty, events } of filteredGroups) {
        container.appendChild(this._createDynastyAccordion(dynasty, events, false, currentDynastyId, currentStationId));
      }

      // 若同时命中具体人/物/景或博物馆，在底部展示快捷馆藏直达卡
      const hitItems = (atlasRes.items || []).slice(0, 8);
      if (hitItems.length > 0) {
        const subTitle = document.createElement('div');
        subTitle.className = 'codex-tree-toolbar';
        subTitle.style.marginTop = '6px';
        subTitle.innerHTML = `<span>命中「人 · 物 · 景」与博物馆馆藏（${atlasRes.items.length} 处）</span>`;
        container.appendChild(subTitle);

        for (const it of hitItems) {
          container.appendChild(this._createAtlasItemCard(it));
        }
      }
      return;
    }

    // 无搜索词：完整 20 个一级朝代可折叠目录树 + 全部展开/收起按钮
    const allExpanded = dynasties.every((d) => this._expandedDynasties.has(d.id));
    const toolbar = document.createElement('div');
    toolbar.className = 'codex-tree-toolbar';
    toolbar.innerHTML = `<span>一级目录：20 个朝代 · 点击展开二级历史事件</span>`;
    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = 'codex-tree-toggle';
    toggleAllBtn.textContent = allExpanded ? '全部收起' : '全部展开';
    toggleAllBtn.addEventListener('click', () => {
      if (allExpanded) {
        this._expandedDynasties.clear();
        if (currentDynastyId) this._expandedDynasties.add(currentDynastyId);
      } else {
        for (const d of dynasties) this._expandedDynasties.add(d.id);
      }
      this._paintDynastyTree(container, '');
    });
    toolbar.appendChild(toggleAllBtn);
    container.appendChild(toolbar);

    for (const d of dynasties) {
      container.appendChild(this._createDynastyAccordion(d, d.events || [], !this._expandedDynasties.has(d.id), currentDynastyId, currentStationId));
    }
  }

  _createDynastyAccordion(dynasty, events, isCollapsed, currentDynastyId, currentStationId) {
    const group = document.createElement('div');
    group.className = `dt-group${isCollapsed ? ' is-collapsed' : ''}${dynasty.id === currentDynastyId ? ' is-current-dynasty' : ''}`;

    const readyTotal = events.filter((e) => e.status === 'ready' || e.stationId).length;
    const visitedCount = events.filter((e) => (e.status === 'ready' || e.stationId) && this.ctx.isEventVisited(e)).length;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'dt-group-head';
    head.setAttribute('aria-expanded', String(!isCollapsed));
    const numStr = String(dynasty.num || '').padStart(2, '0');
    const progText = readyTotal > 0
      ? (visitedCount > 0 ? `已访 ${visitedCount}/${readyTotal}` : `上线 ${readyTotal}/${events.length}`)
      : `总目 ${events.length} 件`;
    head.innerHTML = `
      <div class="dt-head-left">
        <span class="dt-num">${numStr}</span>
        <span class="dt-name">${escapeHtml(dynasty.name)}</span>
        <span class="dt-range">${escapeHtml(dynasty.range || '')}</span>
      </div>
      <div class="dt-head-right">
        <span class="dt-prog-pill${visitedCount > 0 ? ' has-visited' : ''}">${progText}</span>
        <span class="dt-chevron" aria-hidden="true">▾</span>
      </div>
    `;
    head.addEventListener('click', () => {
      const nowCollapsed = group.classList.toggle('is-collapsed');
      head.setAttribute('aria-expanded', String(!nowCollapsed));
      if (nowCollapsed) this._expandedDynasties.delete(dynasty.id);
      else this._expandedDynasties.add(dynasty.id);
    });
    group.appendChild(head);

    const list = document.createElement('div');
    list.className = 'dt-events';
    for (const ev of events) {
      const isLive = ev.status === 'ready' || Boolean(ev.stationId);
      const isActive = isLive && (ev.id === currentStationId || ev.stationId === currentStationId);
      const isVisited = isLive && this.ctx.isEventVisited(ev);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dt-event-btn${isLive ? ' is-live' : ' is-planned'}${isActive ? ' is-active' : ''}`;
      const statusBadge = isLive
        ? (isVisited ? '<span class="dt-badge is-visited">已漫游</span>' : '<span class="dt-badge is-live">已上线</span>')
        : '<span class="dt-badge is-planned">总目预告</span>';

      const cq = ev.classicQuote;
      const quoteHtml = cq && isNonEmptyStr(cq.text)
        ? `<div class="dt-event-quote"><span class="dt-eq-text">「${escapeHtml(cq.text)}」</span>${
            isNonEmptyStr(cq.source) ? `<cite class="dt-eq-src">——${escapeHtml(cq.source)}</cite>` : ''
          }</div>`
        : '';

      btn.innerHTML = `
        <div class="dt-event-top">
          <span>${escapeHtml(ev.yearLabel || dynasty.range || '')}</span>
          ${statusBadge}
        </div>
        <div class="dt-event-title">${escapeHtml(ev.title)}</div>
        <p class="dt-event-desc">${escapeHtml(ev.overview || ev.quote || '')}</p>
        ${quoteHtml}
      `;
      btn.addEventListener('click', () => {
        if (isLive) {
          this.$('codexDrawer').hidden = true;
          this.ctx.navigateToEvent(ev.stationId || ev.id);
        } else {
          this.openEventBriefModal(ev.id);
        }
      });
      list.appendChild(btn);
    }
    group.appendChild(list);
    return group;
  }

  // Tab 2：人·物·景图鉴
  _collectAllAtlasItems() {
    const dynasties = this.ctx.getDynastyCatalog();
    const all = [];
    const seen = new Set();

    for (const d of dynasties) {
      for (const ev of d.events || []) {
        for (const item of ev.items || []) {
          if (!item?.label) continue;
          const cat = normalizeCategory(item.category);
          const dedupKey = `${ev.id}::${item.label}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          all.push({
            ...item,
            category: cat,
            eventId: ev.id,
            stationId: item.stationId || ev.stationId || null,
            spotIndex: item.spotIndex ?? -1,
            isLive: ev.status === 'ready' || Boolean(ev.stationId),
            eventTitle: ev.title,
            dynastyId: d.id,
            dynastyName: d.name,
            yearLabel: ev.yearLabel || d.range || '',
            discovered: (ev.status === 'ready' || Boolean(ev.stationId))
              && this.ctx.isItemDiscovered(item.stationId || ev.stationId, item, item.spotIndex ?? -1),
          });
        }
      }
    }
    return all;
  }

  _createAtlasItemCard(it) {
    const cat = normalizeCategory(it.category);
    const badge = CATEGORY_META[cat]?.badge || '景';
    const card = document.createElement('div');
    card.className = 'atlas-card';
    const brief = it.brief || it.lead || '';
    const museumUrl = it.museum?.url || it.links?.[0]?.[1] || '';
    const museumName = it.museum?.name || it.links?.[0]?.[0] || '博物馆专题';
    const statusHtml = it.isLive
      ? (it.discovered
          ? '<span class="dt-badge is-visited">✓ 已收录</span>'
          : '<span class="dt-badge is-live">待打卡</span>')
      : '<span class="dt-badge is-planned">总目典藏</span>';

    card.innerHTML = `
      <div class="atlas-card-top">
        <span class="atlas-card-meta">
          <span class="cat-seal kind-${cat}">${badge}</span>
          <span>${escapeHtml(it.dynastyName || '')} · ${escapeHtml(it.eventTitle || '')}</span>
        </span>
        ${statusHtml}
      </div>
      <h4 class="atlas-card-title">${escapeHtml(it.label)}</h4>
      ${brief ? `<p class="atlas-card-desc">${escapeHtml(brief)}</p>` : ''}
      <div class="atlas-card-actions"></div>
    `;

    const actions = card.querySelector('.atlas-card-actions');
    if (it.isLive && it.stationId) {
      const locBtn = document.createElement('button');
      locBtn.type = 'button';
      locBtn.className = 'atlas-locate-btn';
      locBtn.textContent = it.spotIndex >= 0 ? '定位考据 →' : '前往事件 →';
      locBtn.addEventListener('click', () => {
        if (it.spotIndex >= 0) {
          this.locateAndObserveItem(it.stationId, it.spotIndex, it);
        } else {
          this.$('codexDrawer').hidden = true;
          this.ctx.navigateToEvent(it.stationId);
        }
      });
      actions.appendChild(locBtn);
    } else if (it.eventId) {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'atlas-locate-btn';
      viewBtn.textContent = '事件导览 →';
      viewBtn.addEventListener('click', () => {
        this.openEventBriefModal(it.eventId);
      });
      actions.appendChild(viewBtn);
    }

    if (museumUrl) {
      const link = document.createElement('a');
      link.className = 'mini-museum-link';
      link.href = museumUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `${museumName} ↗`;
      actions.appendChild(link);
    }
    return card;
  }

  _renderCodexAtlasTab(body) {
    const allItems = this._collectAllAtlasItems();
    const counts = {
      all: allItems.length,
      person: allItems.filter((i) => i.category === 'person').length,
      object: allItems.filter((i) => i.category === 'object').length,
      scene: allItems.filter((i) => i.category === 'scene').length,
    };

    const filters = [
      { id: 'all', label: '全部' },
      { id: 'person', label: '人' },
      { id: 'object', label: '物' },
      { id: 'scene', label: '景' },
    ];

    const filterBar = document.createElement('div');
    filterBar.className = 'atlas-filters';
    for (const f of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `atlas-filter-btn${this._atlasCategory === f.id ? ' is-active' : ''}`;
      btn.innerHTML = `<span>${f.label}</span><span class="af-cnt">${counts[f.id]}</span>`;
      btn.addEventListener('click', () => {
        this._atlasCategory = f.id;
        this._atlasShowAll = false;
        this.openCodex('atlas');
      });
      filterBar.appendChild(btn);
    }
    body.appendChild(filterBar);

    const listWrap = document.createElement('div');
    listWrap.className = 'codex-list-wrap';
    listWrap.id = 'codexAtlasList';
    body.appendChild(listWrap);

    this._renderAtlasList(listWrap);
  }

  _renderAtlasList(targetWrap = null) {
    const wrap = targetWrap || this.$('codexAtlasList');
    if (!wrap) return;
    wrap.innerHTML = '';

    const allItems = this._collectAllAtlasItems();
    const filtered = this._atlasCategory === 'all'
      ? allItems
      : allItems.filter((i) => i.category === this._atlasCategory);

    const discoveredCount = filtered.filter((i) => i.discovered).length;
    const stat = document.createElement('div');
    stat.className = 'codex-tree-toolbar';
    stat.innerHTML = `<span>共 ${filtered.length} 处考据条目 · 已打卡收录 ${discoveredCount} 处</span>`;
    wrap.appendChild(stat);

    if (!filtered.length) {
      wrap.innerHTML += '<div class="codex-empty">当前分类暂无条目。</div>';
      return;
    }

    // 已收录条目优先展示，其余按朝代时间序呈现；首批渲染 80 条，支持一键展开全部确保移动端秒开
    const sorted = [
      ...filtered.filter((i) => i.discovered),
      ...filtered.filter((i) => !i.discovered),
    ];
    const limit = this._atlasShowAll ? sorted.length : Math.min(80, sorted.length);
    for (const it of sorted.slice(0, limit)) {
      wrap.appendChild(this._createAtlasItemCard(it));
    }

    if (!this._atlasShowAll && sorted.length > limit) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'atlas-locate-btn';
      moreBtn.style.width = '100%';
      moreBtn.style.padding = '9px';
      moreBtn.textContent = `展开全部其余 ${sorted.length - limit} 处人·物·景图鉴 ↓`;
      moreBtn.addEventListener('click', () => {
        this._atlasShowAll = true;
        this._renderAtlasList(wrap);
      });
      wrap.appendChild(moreBtn);
    }
  }

  // Tab 3：历史脉络（按时间顺序串联中国历史大事因果链）
  _renderCodexTimelineTab(body) {
    const dynasties = this.ctx.getDynastyCatalog();
    const allEvents = dynasties
      .flatMap((d) => (d.events || []).map((ev) => ({ ...ev, _dynastyName: d.name, _dynastyNum: d.num })))
      .sort((a, b) => {
        const ya = Number.isFinite(a.yearSort) ? a.yearSort : 0;
        const yb = Number.isFinite(b.yearSort) ? b.yearSort : 0;
        return ya - yb;
      });

    if (!allEvents.length) {
      body.innerHTML = '<div class="codex-empty">历史脉络整理中。</div>';
      return;
    }

    const intro = document.createElement('div');
    intro.className = 'codex-tree-toolbar';
    intro.innerHTML = `<span>纵览华夏 ${dynasties.length} 朝 · ${allEvents.length} 件历史大事因果脉络（红点为已漫游节点）</span>`;
    body.appendChild(intro);

    const chain = document.createElement('div');
    chain.className = 'causal-chain';

    for (let i = 0; i < allEvents.length; i++) {
      const ev = allEvents[i];
      const isLive = ev.status === 'ready' || Boolean(ev.stationId);
      const isVisited = isLive && this.ctx.isEventVisited(ev);

      const node = document.createElement('button');
      node.type = 'button';
      node.className = `causal-node ${isLive ? 'is-live' : 'is-planned'}${isVisited ? ' is-visited' : ''}`;

      const prevEv = i > 0 ? allEvents[i - 1] : null;
      const showDynastyDivider = !prevEv || prevEv.dynastyId !== ev.dynastyId;
      const causedText = Array.isArray(ev.causedBy) && ev.causedBy.length
        ? ev.causedBy[0]
        : (prevEv ? prevEv.title : '');

      node.innerHTML = `
        <div class="dt-event-top">
          <span>${showDynastyDivider ? `<strong>${escapeHtml(ev._dynastyName)}</strong> · ` : ''}${escapeHtml(ev.yearLabel || '')}</span>
          ${isVisited ? '<span class="dt-badge is-visited">已漫游</span>' : (isLive ? '<span class="dt-badge is-live">直达</span>' : '<span class="dt-badge is-planned">导览</span>')}
        </div>
        <div class="dt-event-title">${escapeHtml(ev.title)}</div>
        ${causedText ? `<div class="causal-link-hint">↳ 承前：${escapeHtml(causedText)}</div>` : ''}
      `;
      node.addEventListener('click', () => {
        if (isLive) {
          this.$('codexDrawer').hidden = true;
          this.ctx.navigateToEvent(ev.stationId || ev.id);
        } else {
          this.openEventBriefModal(ev.id);
        }
      });
      chain.appendChild(node);
    }

    body.appendChild(chain);
  }

  // Tab 4：延伸词条（完整保留原 GLOSSARY 全部内容零丢失）
  _renderCodexGlossaryTab(body) {
    const glossary = typeof Registry.getGlossary === 'function' ? Registry.getGlossary() : [];
    if (!glossary.length) {
      body.innerHTML = '<div class="codex-empty">暂无延伸词条。</div>';
      return;
    }
    const listWrap = document.createElement('div');
    listWrap.className = 'codex-list-wrap';
    for (const g of glossary) {
      const visited = this.ctx.isEventVisited(g.stationId);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'codex-item';
      item.innerHTML = `
        <div class="codex-item-top"><span>${escapeHtml(g.era)}</span><span>${visited ? '已访关联事件' : '延伸词条'}</span></div>
        <div class="codex-item-title">${escapeHtml(g.term)}</div>
        <p class="codex-item-quote">${escapeHtml(g.desc)}</p>
      `;
      item.addEventListener('click', () => {
        this.$('codexDrawer').hidden = true;
        if (isNonEmptyStr(g.stationId)) {
          this.ctx.navigateToEvent(g.stationId);
        }
      });
      listWrap.appendChild(item);
    }
    body.appendChild(listWrap);
  }
}
