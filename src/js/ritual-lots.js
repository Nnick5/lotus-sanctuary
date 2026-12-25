import { renderMoonBlockSvg } from './icons.js';
import { evaluateMoonBlocks, pickRandomLot } from './ritual-core.js';

const ASPECT_LABELS = {
  career: '事业',
  wealth: '财运',
  health: '健康',
  love: '人际',
  home: '家宅',
  travel: '出行'
};

export class LotsRitual {
  constructor(app) {
    this.app = app;
    this.selectedTopic = 'general';
    this.shakeValue = 0;
    this.shakeHoldTimer = null;
    this.autoShakeTimer = null;
    this.pendingLot = null;
    this.revealedLot = null;
    this.blockAttempts = 0;
    this.isTossing = false;
    this.isModalOpen = false;

    this.subtitleEl = document.getElementById('lots-modal-subtitle');
    this.topicsEl = document.getElementById('lot-topics');
    this.questionEl = document.getElementById('lot-question');
    this.moonToggleEl = document.getElementById('toggle-moon-blocks');
    this.cylinderBtn = document.getElementById('btn-shake-cylinder');
    this.progressFill = document.getElementById('shake-progress-fill');
    this.shakeStatus = document.getElementById('shake-status-text');
    this.pendingLabel = document.getElementById('pending-lot-label');
    this.blocksArena = document.getElementById('blocks-arena');
    this.blocksVerdict = document.getElementById('blocks-verdict');
    this.blocksMessage = document.getElementById('blocks-message');
    this.blocksActions = document.getElementById('blocks-actions');
    this.scrollContainer = document.getElementById('lot-scroll-container');
    this.modalBody = document.getElementById('lots-modal-body');

    this._bindEvents();
  }

  _bindEvents() {
    this.moonToggleEl.addEventListener('change', () => {
      this.app.state.useMoonBlocks = this.moonToggleEl.checked;
      this.app.persist();
    });

    document.getElementById('btn-start-shake').addEventListener('click', () => this.goToShake());
    document.getElementById('btn-lot-back').addEventListener('click', () => this._showStep(1));
    document.getElementById('btn-auto-shake').addEventListener('click', () => this.startAutoShake());
    document.getElementById('btn-redraw-lot').addEventListener('click', () => this.openModal());
    document.getElementById('btn-export-lot-png').addEventListener('click', () => this.exportCurrentLotPng());

    const startHold = (e) => {
      e.preventDefault();
      this._nudgeShake(16);
      this.stopTimers();
      this.shakeHoldTimer = window.setInterval(() => this._nudgeShake(12), 140);
    };
    const endHold = () => {
      if (this.shakeHoldTimer) {
        window.clearInterval(this.shakeHoldTimer);
        this.shakeHoldTimer = null;
      }
      if (this.shakeValue < 100) {
        this.cylinderBtn.classList.remove('is-shaking');
      }
    };

    this.cylinderBtn.addEventListener('pointerdown', startHold);
    window.addEventListener('pointerup', endHold);
    this.cylinderBtn.addEventListener('pointercancel', endHold);
    this.cylinderBtn.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this._nudgeShake(20);
      }
    });
  }

  stopTimers() {
    if (this.shakeHoldTimer) {
      window.clearInterval(this.shakeHoldTimer);
      this.shakeHoldTimer = null;
    }
    if (this.autoShakeTimer) {
      window.clearInterval(this.autoShakeTimer);
      this.autoShakeTimer = null;
    }
  }

  openModal() {
    this.stopTimers();
    this.isModalOpen = true;
    this.pendingLot = null;
    this.blockAttempts = 0;
    this.moonToggleEl.checked = Boolean(this.app.state.useMoonBlocks);
    this._renderTopics();
    this._showStep(1);
    this.app.openModal('modal-lots');
  }

  async openHistoryLot(lotId, question = '', topic = 'general', templeId = null) {
    if (templeId && templeId !== this.app.currentTemple?.id) {
      await this.app.selectTemple(templeId, false);
    }
    const data = this.app.lotsData;
    const lot = data?.lots?.find((l) => l.id === lotId);
    if (!lot) return;
    this.stopTimers();
    this.isModalOpen = true;
    this.selectedTopic = topic || 'general';
    this.questionEl.value = question || '';
    this.revealedLot = lot;
    this._renderScroll(lot, question);
    this._showStep(4);
    this.app.closeAllDrawers();
    this.app.openModal('modal-lots');
  }

  onClose() {
    this.stopTimers();
    this.isModalOpen = false;
    this.cylinderBtn.classList.remove('is-shaking', 'is-popped');
  }

  handleSpaceKey() {
    const step2 = document.getElementById('lot-step-2').classList.contains('is-active');
    if (step2) {
      this._nudgeShake(20);
      return true;
    }
    return false;
  }

  _renderTopics() {
    const topics = this.app.lotsData?.topics || [];
    this.topicsEl.innerHTML = topics.map((t) => {
      const sel = t.id === this.selectedTopic;
      return `
        <button type="button" class="topic-chip ${sel ? 'is-selected' : ''}" role="radio" aria-checked="${sel}" data-topic="${t.id}">
          ${t.label}
        </button>
      `;
    }).join('');
    this.topicsEl.querySelectorAll('[data-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTopic = btn.dataset.topic;
        this._renderTopics();
      });
    });
  }

  _showStep(num) {
    for (let i = 1; i <= 4; i += 1) {
      document.getElementById(`lot-step-${i}`).classList.toggle('is-active', i === num);
    }
    const subtitles = {
      1: '静心合十，默念姓名与所问之事',
      2: '心念专注，摇动签筒直至灵签跃出',
      3: '抛掷筊杯，请示此签是否契合所问',
      4: '善护念心，签诗仅作静心参悟指引'
    };
    this.subtitleEl.textContent = subtitles[num] || '';
    this.modalBody.scrollTop = 0;
  }

  goToShake() {
    this.stopTimers();
    this.shakeValue = 0;
    this.progressFill.style.width = '0%';
    this.cylinderBtn.classList.remove('is-shaking', 'is-popped');
    this.shakeStatus.textContent = '连续轻触、按住签筒或按空格键摇签';
    this._showStep(2);
  }

  startAutoShake() {
    if (this.shakeValue >= 100) return;
    this.stopTimers();
    this.autoShakeTimer = window.setInterval(() => {
      this._nudgeShake(11 + Math.random() * 6);
    }, 150);
  }

  _nudgeShake(delta) {
    if (this.shakeValue >= 100) return;
    this.shakeValue = Math.min(100, this.shakeValue + delta);
    this.progressFill.style.width = `${this.shakeValue}%`;
    this.cylinderBtn.classList.add('is-shaking');
    this.app.audio.playBambooRattle();

    if (this.shakeValue >= 45 && this.shakeValue < 100) {
      this.shakeStatus.textContent = '竹签轻响，灵签将出……';
    }

    if (this.shakeValue >= 100) {
      this.stopTimers();
      this.cylinderBtn.classList.remove('is-shaking');
      this.cylinderBtn.classList.add('is-popped');
      this.shakeStatus.textContent = '灵签已跃出，请静候……';
      this.app.audio.playSingingBowl(329.63);

      const prevId = this.pendingLot?.id ?? null;
      this.pendingLot = pickRandomLot(this.app.lotsData.lots, Math.random, prevId);

      window.setTimeout(() => {
        if (!this.isModalOpen || !this.pendingLot) return;
        if (this.app.state.useMoonBlocks) {
          this._enterMoonBlocks();
        } else {
          this._revealPendingLot();
        }
      }, 880);
    }
  }

  _enterMoonBlocks() {
    this.isTossing = false;
    this.pendingLabel.textContent = `已摇出 ${this.pendingLot.label} · 请掷筊请示`;
    this.blocksArena.classList.remove('is-tossing');
    this.blocksArena.innerHTML = renderMoonBlockSvg('flat', 'mb-init-l') + renderMoonBlockSvg('curved', 'mb-init-r');
    this.blocksVerdict.textContent = '';
    this.blocksVerdict.className = 'blocks-verdict';
    this.blocksMessage.textContent = '轻触下方按钮抛掷筊杯，得「圣杯（一阳一阴）」即示此签相应。';
    this._renderBlockActions('ready');
    this._showStep(3);
  }

  _renderBlockActions(mode) {
    if (mode === 'ready') {
      this.blocksActions.innerHTML = `
        <button id="btn-skip-blocks" type="button" class="btn-secondary">直接开签</button>
        <button id="btn-toss-blocks" type="button" class="btn-primary">诚心掷筊</button>
      `;
      document.getElementById('btn-toss-blocks').addEventListener('click', () => this.tossBlocks());
      document.getElementById('btn-skip-blocks').addEventListener('click', () => this._revealPendingLot());
      return;
    }

    if (mode === 'sheng') {
      this.blocksActions.innerHTML = `
        <button id="btn-open-scroll" type="button" class="btn-primary">展卷解签</button>
      `;
      document.getElementById('btn-open-scroll').addEventListener('click', () => this._revealPendingLot());
      return;
    }

    // xiao or yin
    const allowDirect = this.blockAttempts >= 3;
    this.blocksActions.innerHTML = `
      <button id="btn-reshake" type="button" class="btn-secondary">重新摇签</button>
      ${mode === 'xiao' ? '<button id="btn-retoss" type="button" class="btn-primary">平心再掷</button>' : ''}
      ${allowDirect ? '<button id="btn-direct-reveal" type="button" class="btn-secondary">结缘开签</button>' : ''}
    `;
    document.getElementById('btn-reshake').addEventListener('click', () => this.goToShake());
    document.getElementById('btn-retoss')?.addEventListener('click', () => this.tossBlocks());
    document.getElementById('btn-direct-reveal')?.addEventListener('click', () => this._revealPendingLot());
  }

  tossBlocks() {
    if (this.isTossing) return;
    this.isTossing = true;
    this.blockAttempts += 1;
    this.blocksVerdict.textContent = '';
    this.blocksMessage.textContent = '筊杯腾空……';
    this.blocksActions.innerHTML = '';

    this.blocksArena.classList.remove('is-tossing');
    void this.blocksArena.offsetWidth;
    this.blocksArena.classList.add('is-tossing');
    this.app.audio.playMoonBlocksClatter();

    const leftFlat = Math.random() < 0.5;
    const rightFlat = Math.random() < 0.5;
    const verdict = evaluateMoonBlocks(leftFlat, rightFlat);

    window.setTimeout(() => {
      if (!this.isModalOpen) return;
      const uid = `mb-${Date.now()}`;
      this.blocksArena.classList.remove('is-tossing');
      this.blocksArena.innerHTML =
        renderMoonBlockSvg(leftFlat ? 'flat' : 'curved', `${uid}-l`, !leftFlat)
        + renderMoonBlockSvg(rightFlat ? 'flat' : 'curved', `${uid}-r`, rightFlat);

      this.blocksVerdict.textContent = verdict.label;
      this.blocksVerdict.className = `blocks-verdict is-${verdict.code}`;
      this.blocksMessage.textContent = this.blockAttempts >= 3 && !verdict.accepted
        ? `${verdict.message}（若心意已定，亦可点击「结缘开签」静心参悟。）`
        : verdict.message;

      if (verdict.accepted) {
        this.app.audio.playSingingBowl(220);
        this.app.pulseHalo(1.0);
      }
      this.isTossing = false;
      this._renderBlockActions(verdict.code);
    }, 760);
  }

  _revealPendingLot() {
    const lot = this.pendingLot;
    if (!lot) return;
    this.revealedLot = lot;
    const question = this.questionEl.value.trim();
    const topicObj = (this.app.lotsData.topics || []).find((t) => t.id === this.selectedTopic);

    this.app.state.totals.lotsDrawn += 1;
    this.app.state.ledger.lots.unshift({
      templeId: this.app.currentTemple.id,
      lotId: lot.id,
      label: lot.label,
      rank: lot.rank,
      title: lot.title,
      topic: this.selectedTopic,
      topicLabel: topicObj?.label || '综合运势',
      question,
      templeName: this.app.currentTemple.name,
      at: Date.now()
    });
    this.app.state.ledger.lots = this.app.state.ledger.lots.slice(0, 60);
    this.app.persist();

    this._renderScroll(lot, question);
    this._showStep(4);
    this.app.audio.playTempleBell();
    this.app.pulseHalo(1.25);
  }

  _renderScroll(lot, question) {
    const thumb = this.app.currentTemple.images.thumb;
    const poemHtml = lot.poem.map((line) => `<div>${line}</div>`).join('');
    const aspectsHtml = Object.entries(ASPECT_LABELS).map(([key, label]) => {
      const highlighted = this.selectedTopic === key;
      return `
        <div class="lot-aspect-item ${highlighted ? 'is-highlighted' : ''}">
          <strong>${label}</strong>${lot.aspects[key] || ''}
        </div>
      `;
    }).join('');

    const qLine = question
      ? `<p style="font-size:0.8rem;color:var(--color-paper-muted);margin-top:0.55rem">所问：${this._escape(question)}</p>`
      : '';
    const blessingMsg = lot.deityMessage || lot.taraMessage || '';

    this.scrollContainer.innerHTML = `
      <article class="lot-scroll">
        <div class="lot-scroll-top">
          <div class="lot-scroll-identity">
            <img class="lot-medallion" src="${thumb}" alt="${this.app.currentTemple.name}">
            <div>
              <div class="lot-num-label">${this.app.currentTemple.name} · ${lot.label}</div>
              <div class="lot-title-text">${lot.title}</div>
            </div>
          </div>
          <div class="lot-seal" aria-label="签等：${lot.rank}">${lot.rank}</div>
        </div>
        ${qLine}
        <div class="lot-poem-box">${poemHtml}</div>
        <h3 class="lot-section-heading">圣意诗解</h3>
        <p class="lot-summary">${lot.summary}</p>
        <h3 class="lot-section-heading">六事指引</h3>
        <div class="lot-aspects">${aspectsHtml}</div>
        <div class="lot-blessing-box">
          <div>「${blessingMsg}」</div>
          <div class="lot-action-note">今日小善：${lot.dailyAction}</div>
        </div>
      </article>
    `;
  }

  _escape(str) {
    return str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async exportCurrentLotPng() {
    const lot = this.revealedLot;
    if (!lot) return;

    const tid = this.app.currentTemple.id;
    const palettes = {
      mahakala: { dark: '#84281b', bar: '#9e3424', tint: 'rgba(158, 52, 36, 0.09)', ink: '#361d17', note: '#633b30' },
      avalokiteshvara: { dark: '#275273', bar: '#3b698a', tint: 'rgba(59, 105, 138, 0.09)', ink: '#1b2d3b', note: '#365266' },
      default: { dark: '#215946', bar: '#2e7d63', tint: 'rgba(33, 89, 70, 0.1)', ink: '#1f332b', note: '#3f584e' }
    };
    const pal = palettes[tid] || palettes.default;
    const accentDark = pal.dark;
    const accentBar = pal.bar;
    const accentTint = pal.tint;
    const accentInk = pal.ink;
    const accentNote = pal.note;
    const blessingMsg = lot.deityMessage || lot.taraMessage || '';

    const W = 900;
    const H = 1480;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Warm aged rice-paper gradient
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f5ede0');
    bg.addColorStop(0.55, '#ede0c8');
    bg.addColorStop(1, '#e2cfa9');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Double antique gold border
    ctx.strokeStyle = '#9d7e4a';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, W - 64, H - 64);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(157, 126, 74, 0.55)';
    ctx.strokeRect(46, 46, W - 92, H - 92);

    // Header text
    ctx.fillStyle = '#5a4c3d';
    ctx.font = '500 24px "Noto Serif SC", Songti SC, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`净莲电子佛堂 · ${this.app.currentTemple.name}`, W / 2, 108);

    // Circular deity portrait medallion
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = this.app.currentTemple.images.thumb;
      });
      const r = 92;
      const cx = W / 2;
      const cy = 236;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      const scale = Math.max((r * 2) / img.width, (r * 2) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, cx - dw / 2, cy - dh * 0.34, dw, dh);
      ctx.restore();
      ctx.strokeStyle = '#9d7e4a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
      ctx.stroke();
    } catch {
      // Proceed cleanly if image draw fails
    }

    // Lot number & title
    ctx.fillStyle = '#5a4c3d';
    ctx.font = '500 26px "Noto Serif SC", Songti SC, serif';
    ctx.fillText(lot.label, W / 2, 392);

    ctx.fillStyle = '#221b14';
    ctx.font = '700 54px "Noto Serif SC", Songti SC, serif';
    ctx.fillText(lot.title, W / 2, 462);

    // Cinnabar stamp seal
    ctx.save();
    ctx.translate(W - 150, 412);
    ctx.rotate(-0.08);
    ctx.strokeStyle = '#b83b2a';
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(184, 59, 42, 0.08)';
    ctx.fillRect(-44, -44, 88, 88);
    ctx.strokeRect(-44, -44, 88, 88);
    ctx.fillStyle = '#b83b2a';
    ctx.font = '700 32px "Noto Serif SC", Songti SC, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(lot.rank, 0, 2);
    ctx.restore();

    // Poem block
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(157, 126, 74, 0.1)';
    ctx.fillRect(108, 514, W - 216, 270);
    ctx.strokeStyle = 'rgba(157, 126, 74, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(108, 514); ctx.lineTo(W - 108, 514);
    ctx.moveTo(108, 784); ctx.lineTo(W - 108, 784);
    ctx.stroke();

    ctx.fillStyle = '#1e160f';
    ctx.font = '600 36px "Noto Serif SC", Songti SC, serif';
    lot.poem.forEach((line, idx) => {
      ctx.fillText(line.replace(/，|。/g, ''), W / 2, 580 + idx * 56);
    });

    const wrapLines = (text, maxW, font) => {
      ctx.font = font;
      const lines = [];
      let cur = '';
      for (const ch of text) {
        if (ctx.measureText(cur + ch).width > maxW && cur) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    };

    ctx.textAlign = 'left';
    let y = 852;
    ctx.fillStyle = accentDark;
    ctx.font = '700 24px "Noto Serif SC", Songti SC, serif';
    ctx.fillText('圣 意 诗 解', 108, y);
    y += 42;

    const sumLines = wrapLines(lot.summary, W - 216, '400 26px "Noto Sans SC", PingFang SC, sans-serif');
    ctx.fillStyle = '#2d241b';
    sumLines.forEach((ln) => {
      ctx.fillText(ln, 108, y);
      y += 42;
    });

    // Deity blessing box
    y += 28;
    const msgLines = wrapLines(`「${blessingMsg}」`, W - 264, '500 25px "Noto Serif SC", Songti SC, serif');
    const actLines = wrapLines(`今日小善：${lot.dailyAction}`, W - 264, '400 22px "Noto Sans SC", PingFang SC, sans-serif');
    const boxH = 56 + msgLines.length * 40 + actLines.length * 36;
    ctx.fillStyle = accentTint;
    ctx.fillRect(108, y, W - 216, boxH);
    ctx.fillStyle = accentBar;
    ctx.fillRect(108, y, 6, boxH);

    let by = y + 48;
    ctx.fillStyle = accentInk;
    ctx.font = '500 25px "Noto Serif SC", Songti SC, serif';
    msgLines.forEach((ln) => { ctx.fillText(ln, 134, by); by += 40; });
    by += 8;
    ctx.fillStyle = accentNote;
    ctx.font = '400 22px "Noto Sans SC", PingFang SC, sans-serif';
    actLines.forEach((ln) => { ctx.fillText(ln, 134, by); by += 36; });

    // Footer mantra
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6d5c49';
    ctx.font = '500 22px "Noto Serif SC", Songti SC, serif';
    ctx.fillText(this.app.currentTemple.mantra.zh, W / 2, H - 106);
    ctx.font = 'italic 20px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(this.app.currentTemple.mantra.sanskrit, W / 2, H - 74);

    const slipTitle = this.app.lotsData?.title || this.app.currentTemple.name;
    const filename = `${slipTitle}-${lot.label}-${lot.title}.png`;
    const dataUrl = canvas.toDataURL('image/png');

    if (window.LotusNativeApp && typeof window.LotusNativeApp.saveImageBase64 === 'function') {
      try {
        const res = window.LotusNativeApp.saveImageBase64(dataUrl, filename);
        if (res === 'ok') {
          this.app.showToast('已保存高清签卡至手机相册', 2800);
          return;
        }
      } catch (err) {
        console.warn('Native image save failed, falling back to browser download:', err);
      }
    }

    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.click();
    this.app.showToast('已保存高清签卡 PNG', 2600);
  }
}
