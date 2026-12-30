// ==========================================================================
// 幕末考官「太史老爷爷」答题系统 & 个人中心「华夏历史徽章馆」
// 仓鼠抵达每幕长卷尽头时，可点击守候在路尾的太史老爷爷参与 3 道史实选择题；
// 全部答对即颁发该幕独一无二的专属历史徽章，并永久收入个人中心徽章馆陈列。
// ==========================================================================
import { getStationQuiz, getExplorerRank } from '../content/station-quizzes.js';
import { exportSaveCode } from '../core/storage.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(ts) {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export class QuizCenterController {
  constructor({ store, audio, ui }) {
    this.store = store;
    this.audio = audio;
    this.ui = ui;

    // 答题会话状态
    this._quizStation = null;
    this._quizData = null;
    this._qIdx = 0;
    this._answered = false;
    this._passed = false;
    this._selectedDynasty = 'all';
    this._filterMode = 'all'; // 'all' | 'earned' | 'locked'
    this._searchQuery = '';

    this._bindQuizModal();
    this._bindProfileModal();
  }

  _bindQuizModal() {
    const modal = document.getElementById('quizModal');
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close="quizModal"]')) {
        this.closeQuiz();
      }
    });
    document.getElementById('btnQuizRetry')?.addEventListener('click', () => {
      if (this._quizStation) this.openQuiz(this._quizStation);
    });
    document.getElementById('btnQuizNext')?.addEventListener('click', () => {
      if (!this._quizData) return;
      if (this._qIdx + 1 < this._quizData.questions.length) {
        this._qIdx += 1;
        this._answered = false;
        this._renderQuizQuestion();
      } else {
        this._renderQuizVictory();
      }
    });
    document.getElementById('btnQuizOpenProfile')?.addEventListener('click', () => {
      this.closeQuiz();
      this.openProfile();
    });
    document.getElementById('btnQuizContinue')?.addEventListener('click', () => {
      this.closeQuiz();
      const btnNext = document.getElementById('btnNextStation');
      if (btnNext && !btnNext.hidden) btnNext.click();
    });
  }

  _bindProfileModal() {
    const modal = document.getElementById('profileModal');
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close="profileModal"]')) {
        this.closeProfile();
      }
    });
    document.querySelectorAll('#profileFilterTabs [data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._filterMode = btn.dataset.filter || 'all';
        document.querySelectorAll('#profileFilterTabs [data-filter]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        this._renderBadgeGrid();
      });
    });
    document.getElementById('profileDynastySelect')?.addEventListener('change', (e) => {
      this._selectedDynasty = e.target.value || 'all';
      this._renderBadgeGrid();
    });
    document.getElementById('profileSearchInput')?.addEventListener('input', (e) => {
      this._searchQuery = String(e.target.value || '').trim().toLowerCase();
      this._renderBadgeGrid();
    });
    document.getElementById('btnEditPlayerName')?.addEventListener('click', () => {
      const cur = this.store.progress?.playerName || '阿仓的小伙伴';
      const next = window.prompt('给自己起一个历史游学昵称（最多 20 字）：', cur);
      if (next !== null) {
        const saved = this.store.setPlayerName(next);
        const el = document.getElementById('profilePlayerName');
        if (el) el.textContent = saved;
        this.ui?.showToast?.(`已更新昵称：${saved}`);
      }
    });
    document.getElementById('btnSaveCodeToggle')?.addEventListener('click', () => {
      const panel = document.getElementById('profileSavePanel');
      if (!panel) return;
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        const inp = document.getElementById('profileSaveCodeInput');
        if (inp && !inp.value) inp.value = exportSaveCode(this.store.progress);
      }
    });
    document.getElementById('btnExportSaveCode')?.addEventListener('click', async () => {
      const code = exportSaveCode(this.store.progress);
      const inp = document.getElementById('profileSaveCodeInput');
      if (inp) inp.value = code;
      try {
        await navigator.clipboard?.writeText?.(code);
        this.ui?.showToast?.('学籍存档码已复制到剪贴板，换设备粘贴即可恢复全部徽章！');
      } catch {
        this.ui?.showToast?.('学籍存档码已生成，请手动全选复制保存');
      }
    });
    document.getElementById('btnImportSaveCode')?.addEventListener('click', () => {
      const inp = document.getElementById('profileSaveCodeInput');
      try {
        this.store.importProgressPayload(inp?.value || '');
        this._renderProfileHeader();
        this._renderDynastyOptions();
        this._renderBadgeGrid();
        this.ui?.syncBadgeChip?.();
        this.ui?.showToast?.('学籍存档导入成功！你的昵称与全部历史徽章已恢复');
      } catch (err) {
        this.ui?.showToast?.(`导入失败：${err?.message || '存档码格式有误'}`);
      }
    });
  }

  // =========================================================================
  // 1. 幕末太史老爷爷对话答题弹窗
  // =========================================================================
  openQuiz(station = null) {
    const st = station || this.store.currentStation;
    if (!st) return;
    const modal = document.getElementById('quizModal');
    if (!modal) return;

    this._quizStation = st;
    this._quizData = getStationQuiz(st);
    this._qIdx = 0;
    this._answered = false;
    this._passed = this.store.hasBadge(st.id);

    const titleEl = document.getElementById('quizStationTitle');
    const subEl = document.getElementById('quizStationSub');
    if (titleEl) titleEl.textContent = `${st.title} · 幕末考官`;
    if (subEl) {
      const b = this._quizData.badge;
      subEl.textContent = this._passed
        ? `已获专属徽章「${b.name}」· 随时可重温太史老爷爷考题`
        : `全部答对 ${this._quizData.questions.length} 题，即可获赠「${b.name}」专属徽章`;
    }

    this._renderQuizQuestion();
    modal.hidden = false;
    this.audio?.sfx?.('scroll');
  }

  closeQuiz() {
    const modal = document.getElementById('quizModal');
    if (modal) modal.hidden = true;
  }

  _renderBadgeMedallionHTML(badge, { earned = false, size = 'md' } = {}) {
    const accent = badge?.accent || '#b85a3a';
    const icon = badge?.icon || '印';
    return `
      <div class="badge-medallion size-${size}${earned ? ' is-earned' : ' is-locked'}" style="--badge-accent:${esc(accent)}">
        <span class="badge-medallion-ring" aria-hidden="true"></span>
        <span class="badge-medallion-core">
          <span class="badge-medallion-icon">${esc(icon)}</span>
        </span>
        ${earned ? '<span class="badge-medallion-check" aria-hidden="true">✓</span>' : ''}
      </div>
    `;
  }

  _renderQuizQuestion() {
    const body = document.getElementById('quizBody');
    const footer = document.getElementById('quizFooter');
    const elderSayEl = document.getElementById('quizElderSpeech');
    const rewardEl = document.getElementById('quizRewardPreview');
    const retryBtn = document.getElementById('btnQuizRetry');
    const nextBtn = document.getElementById('btnQuizNext');
    const profBtn = document.getElementById('btnQuizOpenProfile');
    const contBtn = document.getElementById('btnQuizContinue');
    if (!body || !this._quizData) return;

    const qs = this._quizData.questions;
    const q = qs[this._qIdx];
    const badge = this._quizData.badge;

    if (elderSayEl) {
      elderSayEl.textContent = this._qIdx === 0
        ? `呵呵，小阿仓一路骑到「${this._quizStation.title}」卷尾辛苦啦！老夫守在此处，答对下面 ${qs.length} 道史实考题，这枚「${badge.name}」便归你珍藏！`
        : `第 ${this._qIdx + 1} 题来咯——仔细回想刚才长卷里看到的历史细节，选出最妥当的一项吧！`;
    }

    if (rewardEl) {
      rewardEl.innerHTML = `
        ${this._renderBadgeMedallionHTML(badge, { earned: this._passed })}
        <div class="quiz-reward-meta">
          <span class="quiz-reward-kicker">本幕专属徽章</span>
          <strong>${esc(badge.name)}</strong>
          <small>${esc(badge.summary)}</small>
        </div>
      `;
    }

    const dots = qs.map((_, i) => {
      const cls = i < this._qIdx ? 'is-done' : (i === this._qIdx ? 'is-current' : '');
      return `<span class="quiz-dot ${cls}"></span>`;
    }).join('');

    const letters = ['A', 'B', 'C', 'D'];
    body.innerHTML = `
      <div class="quiz-progress-row">
        <span class="quiz-step-label">第 ${this._qIdx + 1} / ${qs.length} 题</span>
        <div class="quiz-dots">${dots}</div>
      </div>
      <h4 class="quiz-question-title">${esc(q.q)}</h4>
      <div class="quiz-options" id="quizOptions">
        ${q.options.map((opt, idx) => `
          <button type="button" class="quiz-opt-btn" data-opt="${idx}">
            <span class="quiz-opt-key">${letters[idx]}</span>
            <span class="quiz-opt-text">${esc(opt)}</span>
          </button>
        `).join('')}
      </div>
      <div class="quiz-feedback" id="quizFeedback" hidden></div>
    `;

    if (retryBtn) retryBtn.hidden = true;
    if (nextBtn) nextBtn.hidden = true;
    if (profBtn) profBtn.hidden = !this._passed;
    if (contBtn) contBtn.hidden = true;
    if (footer) footer.classList.remove('is-victory');

    body.querySelectorAll('.quiz-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this._answered) return;
        this._answered = true;
        const chosen = Number(btn.dataset.opt);
        const isRight = chosen === q.answer;

        body.querySelectorAll('.quiz-opt-btn').forEach((b, i) => {
          b.disabled = true;
          if (i === q.answer) b.classList.add('is-correct');
          else if (i === chosen && !isRight) b.classList.add('is-wrong');
        });

        const fb = document.getElementById('quizFeedback');
        if (fb) {
          fb.hidden = false;
          fb.className = `quiz-feedback ${isRight ? 'is-correct' : 'is-wrong'}`;
          fb.innerHTML = `
            <div class="quiz-fb-head">
              <strong>${isRight ? '✓ 回答正确！' : '差了一点点，老爷爷为你讲解：'}</strong>
              <span>${esc(isRight ? (q.elderSay || '答得真准！') : '没关系，读万卷书行万里路，记住这一条就涨知识啦！')}</span>
            </div>
            <p>${esc(q.explain)}</p>
          `;
        }

        if (elderSayEl) {
          elderSayEl.textContent = isRight
            ? (q.elderSay || '妙极妙极！小阿仓听得真仔细！')
            : '呵呵，这一题差了一点火候，看看解析，咱们马上就能重考过关！';
        }

        if (isRight) {
          this.audio?.sfx?.('stamp');
          if (nextBtn) {
            nextBtn.hidden = false;
            nextBtn.textContent = (this._qIdx + 1 < qs.length) ? '下一题 →' : '领取专属徽章 🏅';
          }
        } else {
          if (retryBtn) retryBtn.hidden = false;
        }
      });
    });
  }

  _renderQuizVictory() {
    const body = document.getElementById('quizBody');
    const elderSayEl = document.getElementById('quizElderSpeech');
    const retryBtn = document.getElementById('btnQuizRetry');
    const nextBtn = document.getElementById('btnQuizNext');
    const profBtn = document.getElementById('btnQuizOpenProfile');
    const contBtn = document.getElementById('btnQuizContinue');
    const footer = document.getElementById('quizFooter');
    if (!body || !this._quizData || !this._quizStation) return;

    const badge = this._quizData.badge;
    const res = this.store.markBadgeEarned(this._quizStation.id, badge);
    this._passed = true;
    this.audio?.sfx?.('salute');

    if (elderSayEl) {
      elderSayEl.textContent = `恭喜小阿仓全部答对！老夫亲手为你盖上这枚「${badge.name}」印鉴，已正式收入你的个人中心徽章馆啦！`;
    }

    body.innerHTML = `
      <div class="quiz-victory-card">
        <div class="quiz-victory-seal">考核合格 · 徽章解锁</div>
        ${this._renderBadgeMedallionHTML(badge, { earned: true, size: 'lg' })}
        <h3 class="quiz-victory-name">${esc(badge.name)}</h3>
        <p class="quiz-victory-summary">${esc(badge.summary)}</p>
        <div class="quiz-victory-stats">
          当前已收集徽章：<strong>${this.store.getEarnedBadgeCount()} / ${this.store.stations.length}</strong> 枚
        </div>
      </div>
    `;

    if (retryBtn) retryBtn.hidden = true;
    if (nextBtn) nextBtn.hidden = true;
    if (profBtn) profBtn.hidden = false;
    if (contBtn) contBtn.hidden = false;
    if (footer) footer.classList.add('is-victory');
    this.ui?.syncBadgeChip?.();
    this.ui?.setNextStation?.(!document.getElementById('btnNextStation')?.hidden);
    this.ui?.showToast?.(`🏅 考核全对！已收入专属徽章「${badge.name}」${res?.isNew ? '（新获得）' : ''}`);
  }

  // =========================================================================
  // 2. 个人中心 · 华夏历史徽章馆
  // =========================================================================
  openProfile() {
    const modal = document.getElementById('profileModal');
    if (!modal) return;
    this._renderProfileHeader();
    this._renderDynastyOptions();
    this._renderBadgeGrid();
    modal.hidden = false;
    this.audio?.sfx?.('scroll');
  }

  closeProfile() {
    const modal = document.getElementById('profileModal');
    if (modal) modal.hidden = true;
  }

  _renderProfileHeader() {
    const stations = this.store.stations || [];
    const total = stations.length;
    const earned = this.store.getEarnedBadgeCount();
    const visited = (this.store.progress?.visitedStations || []).length;
    const discovered = (this.store.progress?.discoveredItems || []).length;
    const rank = getExplorerRank(earned, total);

    const rankTitle = document.getElementById('profileRankTitle');
    const playerNameEl = document.getElementById('profilePlayerName');
    const rankSub = document.getElementById('profileRankSub');
    const barFill = document.getElementById('profileProgressFill');
    const statBadges = document.getElementById('profileStatBadges');
    const statVisited = document.getElementById('profileStatVisited');
    const statItems = document.getElementById('profileStatItems');

    if (rankTitle) rankTitle.textContent = rank.title;
    if (playerNameEl) playerNameEl.textContent = this.store.progress?.playerName || '阿仓的小伙伴';
    if (rankSub) rankSub.textContent = rank.subtitle;
    if (barFill) barFill.style.width = `${total > 0 ? Math.round((earned / total) * 100) : 0}%`;
    if (statBadges) statBadges.textContent = `${earned} / ${total}`;
    if (statVisited) statVisited.textContent = `${visited} / ${total}`;
    if (statItems) statItems.textContent = String(discovered);
  }

  _renderDynastyOptions() {
    const sel = document.getElementById('profileDynastySelect');
    if (!sel) return;
    const stations = this.store.stations || [];
    const actMap = new Map();
    for (const st of stations) {
      const key = st.act != null ? `第${st.act}幕` : '其他';
      if (!actMap.has(key)) actMap.set(key, key);
    }
    const prev = this._selectedDynasty || 'all';
    const opts = [`<option value="all">全部幕次（${stations.length} 枚）</option>`];
    for (const k of actMap.keys()) {
      opts.push(`<option value="${esc(k)}">${esc(k)}</option>`);
    }
    sel.innerHTML = opts.join('');
    sel.value = actMap.has(prev) ? prev : 'all';
    this._selectedDynasty = sel.value;
  }

  _renderBadgeGrid() {
    const grid = document.getElementById('profileBadgeGrid');
    if (!grid) return;
    const stations = this.store.stations || [];
    const earnedMap = this.store.progress?.earnedBadges || {};

    const list = stations.filter((st) => {
      if (this._selectedDynasty !== 'all') {
        const actKey = st.act != null ? `第${st.act}幕` : '其他';
        if (actKey !== this._selectedDynasty) return false;
      }
      const isEarned = Boolean(earnedMap[st.id]);
      if (this._filterMode === 'earned' && !isEarned) return false;
      if (this._filterMode === 'locked' && isEarned) return false;
      if (this._searchQuery) {
        const quiz = getStationQuiz(st);
        const hay = `${st.title || ''} ${quiz.badge?.name || ''} ${quiz.badge?.summary || ''}`.toLowerCase();
        if (!hay.includes(this._searchQuery)) return false;
      }
      return true;
    });

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="profile-empty">
          <p>这一分类下暂时还没有徽章记录，快骑到卷尾找太史老爷爷答题赢取吧！</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map((st) => {
      const rec = earnedMap[st.id];
      const earned = Boolean(rec);
      const quiz = getStationQuiz(st);
      const badge = { ...quiz.badge, ...(rec || {}) };
      const dateStr = earned ? formatDate(rec.at) : '';
      return `
        <button type="button" class="badge-tile${earned ? ' is-earned' : ' is-locked'}" data-station-id="${esc(st.id)}" style="--badge-accent:${esc(badge.accent)}">
          ${this._renderBadgeMedallionHTML(badge, { earned, size: 'sm' })}
          <div class="badge-tile-info">
            <div class="badge-tile-name">${esc(badge.name)}</div>
            <div class="badge-tile-station">${esc(st.title)}</div>
            <div class="badge-tile-meta">${earned ? `已获 · ${dateStr}` : '待太史老爷爷解锁'}</div>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.badge-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const stId = tile.dataset.stationId;
        const idx = stations.findIndex((s) => s.id === stId);
        if (idx < 0) return;
        const st = stations[idx];
        const earned = Boolean(earnedMap[stId]);
        const quiz = getStationQuiz(st);
        const detail = document.getElementById('profileDetail');
        if (!detail) return;
        detail.hidden = false;
        detail.innerHTML = `
          <div class="profile-detail-card">
            <div class="profile-detail-head">
              ${this._renderBadgeMedallionHTML(quiz.badge, { earned, size: 'md' })}
              <div>
                <div class="profile-detail-kicker">${earned ? '已收入徽章馆' : '尚未解锁'} · 第${st.act || 1}幕</div>
                <h4>${esc(quiz.badge.name)} · ${esc(st.title)}</h4>
                <p>${esc(quiz.badge.summary)}</p>
              </div>
            </div>
            <div class="profile-detail-actions">
              <button type="button" class="btn-primary btn-compact" id="btnDetailGo">前往该幕</button>
              <button type="button" class="btn-secondary btn-compact" id="btnDetailQuiz">${earned ? '重温考官题目' : '挑战幕末考官'}</button>
            </div>
          </div>
        `;
        document.getElementById('btnDetailGo')?.addEventListener('click', () => {
          this.closeProfile();
          this.store.selectStation(idx);
        });
        document.getElementById('btnDetailQuiz')?.addEventListener('click', () => {
          this.closeProfile();
          this.store.selectStation(idx, { silent: true });
          this.openQuiz(st);
        });
      });
    });
  }
}
