import { ICONS } from './icons.js';
import { deleteCustomTrack, formatTimestamp, saveCustomTrack } from './store.js';

export class UIPanels {
  constructor(app) {
    this.app = app;
    this.ledgerTab = 'incense';
    this.toastTimer = null;

    this.toastEl = document.getElementById('toast-banner');
    this.nowTitleEl = document.getElementById('now-playing-title');
    this.nowStateEl = document.getElementById('now-playing-state');
    this.audioToggleBtn = document.getElementById('btn-audio-toggle');
    this.dockAudioBtn = document.getElementById('dock-audio');
    this.builtinListEl = document.getElementById('builtin-track-list');
    this.customListEl = document.getElementById('custom-track-list');
    this.uploadInput = document.getElementById('input-audio-upload');
    this.masterSlider = document.getElementById('slider-master-vol');
    this.masterVal = document.getElementById('val-master-vol');
    this.rainSlider = document.getElementById('slider-rain-vol');
    this.rainVal = document.getElementById('val-rain-vol');

    this.ledgerListEl = document.getElementById('ledger-list');
    this.templeListEl = document.getElementById('temple-card-list');

    this._bindEvents();
  }

  _bindEvents() {
    this.audioToggleBtn.addEventListener('click', () => {
      const active = this._findTrackById(this.app.state.selectedTrackId) || this.app.builtinTracks[0];
      this.app.audio.togglePlay(active);
    });

    this.masterSlider.value = String(Math.round(this.app.state.masterVolume * 100));
    this.masterVal.textContent = `${this.masterSlider.value}%`;
    this.masterSlider.addEventListener('input', () => {
      const v = Number(this.masterSlider.value) / 100;
      this.masterVal.textContent = `${this.masterSlider.value}%`;
      this.app.state.masterVolume = v;
      this.app.audio.setMasterVolume(v);
      this.app.persist();
    });

    this.rainSlider.value = String(Math.round(this.app.state.rainVolume * 100));
    this.rainVal.textContent = `${this.rainSlider.value}%`;
    this.rainSlider.addEventListener('input', () => {
      const v = Number(this.rainSlider.value) / 100;
      this.rainVal.textContent = `${this.rainSlider.value}%`;
      this.app.state.rainVolume = v;
      this.app.audio.setRainVolume(v);
      this.app.persist();
    });

    this.uploadInput.addEventListener('change', async () => {
      const file = this.uploadInput.files?.[0];
      this.uploadInput.value = '';
      if (!file) return;
      try {
        const record = await saveCustomTrack(file);
        this.app.customTracks.unshift(record);
        this.app.state.selectedTrackId = record.id;
        this.app.persist();
        await this.app.audio.playTrack(record);
        this.renderAudioDrawer();
        this.showToast(`已导入并播放「${record.title}」`, 3000);
      } catch {
        this.showToast('导入失败，请确认浏览器允许本地存储音频文件', 3200);
      }
    });

    document.getElementById('tab-ledger-incense').addEventListener('click', () => {
      this.ledgerTab = 'incense';
      this.renderLedgerDrawer();
    });
    document.getElementById('tab-ledger-lots').addEventListener('click', () => {
      this.ledgerTab = 'lots';
      this.renderLedgerDrawer();
    });
  }

  _findTrackById(id) {
    return this.app.builtinTracks.find((t) => t.id === id)
      || this.app.customTracks.find((t) => t.id === id)
      || null;
  }

  renderAudioDrawer() {
    const activeId = this.app.audio.currentTrack?.id || this.app.state.selectedTrackId;
    const activeTrack = this._findTrackById(activeId) || this.app.builtinTracks[0];
    const playing = this.app.audio.isPlaying;

    this.nowTitleEl.textContent = activeTrack ? activeTrack.title : '未选择曲目';
    this.nowStateEl.textContent = playing ? '正在循环播放 · 愿闻声心安' : '已暂停 · 点击播放静心聆听';
    this.audioToggleBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
    this.audioToggleBtn.setAttribute('aria-label', playing ? '暂停佛曲' : '播放佛曲');
    this.dockAudioBtn.classList.toggle('is-playing', playing);

    const renderRow = (track, deletable) => {
      const isCur = track.id === activeId;
      return `
        <div class="track-item ${isCur ? 'is-active' : ''}" role="group">
          <button type="button" class="track-main" style="text-align:left" data-play-track="${track.id}">
            <div class="track-title">${this._escape(track.title)}</div>
            <div class="track-sub">${this._escape(track.subtitle)}</div>
          </button>
          ${deletable
            ? `<button type="button" class="track-delete-btn" data-del-track="${track.id}" aria-label="移除 ${this._escape(track.title)}">${ICONS.trash}</button>`
            : `<span style="color:var(--color-gold);display:inline-flex" aria-hidden="true">${isCur && playing ? ICONS.pause : ICONS.play}</span>`
          }
        </div>
      `;
    };

    this.builtinListEl.innerHTML = this.app.builtinTracks.map((t) => renderRow(t, false)).join('');
    this.customListEl.innerHTML = this.app.customTracks.length
      ? this.app.customTracks.map((t) => renderRow(t, true)).join('')
      : '<p class="field-hint" style="padding:0.35rem 0 0.2rem">尚未导入本地佛曲。可导入真人唱诵《绿度母心咒》MP3。</p>';

    document.querySelectorAll('[data-play-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const track = this._findTrackById(btn.dataset.playTrack);
        if (!track) return;
        this.app.state.selectedTrackId = track.id;
        this.app.persist();
        if (this.app.audio.isPlaying && this.app.audio.currentTrack?.id === track.id) {
          this.app.audio.stopMusic(true);
        } else {
          this.app.audio.playTrack(track);
        }
      });
    });

    document.querySelectorAll('[data-del-track]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delTrack;
        if (this.app.audio.currentTrack?.id === id) {
          this.app.audio.stopMusic(true);
        }
        await deleteCustomTrack(id).catch(() => {});
        this.app.customTracks = this.app.customTracks.filter((t) => t.id !== id);
        if (this.app.state.selectedTrackId === id) {
          this.app.state.selectedTrackId = this.app.builtinTracks[0]?.id || '';
          this.app.persist();
        }
        this.renderAudioDrawer();
      });
    });
  }

  renderLedgerDrawer() {
    document.getElementById('stat-incense').textContent = String(this.app.state.totals.incenseOfferings || 0);
    document.getElementById('stat-lamps').textContent = String(this.app.state.totals.lampsLit || 0);
    document.getElementById('stat-flowers').textContent = String(this.app.state.totals.flowersOffered || 0);
    document.getElementById('stat-books').textContent = String(this.app.state.totals.booksOffered || 0);
    document.getElementById('stat-lots').textContent = String(this.app.state.totals.lotsDrawn || 0);
    document.getElementById('stat-chant').textContent = String(this.app.state.chant.total || 0);

    const tInc = document.getElementById('tab-ledger-incense');
    const tLot = document.getElementById('tab-ledger-lots');
    tInc.classList.toggle('is-active', this.ledgerTab === 'incense');
    tInc.setAttribute('aria-selected', String(this.ledgerTab === 'incense'));
    tLot.classList.toggle('is-active', this.ledgerTab === 'lots');
    tLot.setAttribute('aria-selected', String(this.ledgerTab === 'lots'));

    if (this.ledgerTab === 'incense') {
      const items = this.app.state.ledger.incense || [];
      if (!items.length) {
        this.ledgerListEl.innerHTML = '<p class="ledger-empty">尚无供养记录。<br>敬献清香、供灯、供花或供书，皆会静静记于此处。</p>';
        return;
      }
      this.ledgerListEl.innerHTML = items.map((it) => `
        <article class="ledger-item">
          <div class="ledger-item-head">
            <span>${this._escape(it.templeName ? `${it.templeName} · ` : '')}${this._escape(it.title)}</span>
            <time class="ledger-item-time">${formatTimestamp(it.at)}</time>
          </div>
          <p class="ledger-item-text">${this._escape(it.wish || '')}</p>
        </article>
      `).join('');
      return;
    }

    const lots = this.app.state.ledger.lots || [];
    if (!lots.length) {
      this.ledgerListEl.innerHTML = '<p class="ledger-empty">尚无求签记录。<br>诚心求得灵签后，可随时在此重温签诗与导出签卡。</p>';
      return;
    }
    this.ledgerListEl.innerHTML = lots.map((it, idx) => `
      <button type="button" class="ledger-item" style="width:100%;text-align:left" data-open-history-lot="${idx}">
        <div class="ledger-item-head">
          <span>${this._escape(it.templeName || '')} · ${this._escape(it.label)} · ${this._escape(it.title)}（${this._escape(it.rank)}）</span>
          <time class="ledger-item-time">${formatTimestamp(it.at)}</time>
        </div>
        <p class="ledger-item-text">${this._escape(it.topicLabel || '综合运势')}${it.question ? ` — ${this._escape(it.question)}` : ''}</p>
      </button>
    `).join('');

    this.ledgerListEl.querySelectorAll('[data-open-history-lot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = lots[Number(btn.dataset.openHistoryLot)];
        if (item) this.app.lots.openHistoryLot(item.lotId, item.question, item.topic, item.templeId || null);
      });
    });
  }

  renderTemplesDrawer() {
    const temples = this.app.templesConfig?.temples || [];
    this.templeListEl.innerHTML = temples.map((t) => {
      const isOpen = t.status === 'open';
      const isCurrent = t.id === this.app.currentTemple?.id;
      const media = isOpen && t.images?.thumb
        ? `<img class="temple-card-thumb" src="${t.images.thumb}" alt="${this._escape(t.name)}">`
        : `<div class="temple-card-placeholder" aria-hidden="true">${ICONS.temple}</div>`;
      const statusLabel = isCurrent ? '当前参拜' : (isOpen ? '点击入殿' : '筹建预告');
      return `
        <button type="button"
                class="temple-card ${isOpen ? 'is-open-hall' : 'is-coming-soon'} ${isCurrent ? 'is-current' : ''}"
                ${isOpen ? `data-switch-temple="${t.id}"` : 'disabled aria-disabled="true"'}>
          ${media}
          <div>
            <div class="temple-card-name">${this._escape(t.name)}</div>
            <div class="temple-card-hall">${this._escape(t.hallTitle)}</div>
            <div class="temple-card-sub">${this._escape(t.eraNote || t.subtitle)}</div>
            <span class="temple-card-status">${statusLabel}</span>
          </div>
        </button>
      `;
    }).join('');

    this.templeListEl.querySelectorAll('[data-switch-temple]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.app.selectTemple(btn.dataset.switchTemple, true);
        this.app.closeAllDrawers();
      });
    });
  }

  showToast(message, duration = 3000) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    document.body.classList.add('has-toast');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
      document.body.classList.remove('has-toast');
    }, duration);
  }

  _escape(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
}
