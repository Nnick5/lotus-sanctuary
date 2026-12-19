import {
  calculateIncenseProgress,
  formatRemainingMs,
  getStickLayouts
} from './ritual-core.js';

export class IncenseRitual {
  constructor(app) {
    this.app = app;
    this.selectedTypeId = null;
    this.timerId = null;
    this.currentSmokeTint = '228, 226, 220';

    this.bedEl = document.getElementById('incense-bed');
    this.flareEl = document.getElementById('ignition-flare');
    this.optionsEl = document.getElementById('incense-options');
    this.wishEl = document.getElementById('incense-wish');
    this.dockBtn = document.getElementById('dock-incense');
    this.statusPill = document.getElementById('incense-status-pill');
    this.statusText = document.getElementById('incense-status-text');

    document.getElementById('btn-confirm-incense').addEventListener('click', () => this.offerIncense());
    document.getElementById('censer-trigger').addEventListener('click', () => this.openModal());

    this.timerId = window.setInterval(() => this.syncBurnState(false), 1000);
  }

  renderOptions(temple) {
    const types = temple.incenseTypes || [];
    if (!this.selectedTypeId || !types.some((t) => t.id === this.selectedTypeId)) {
      this.selectedTypeId = types[0]?.id || null;
    }
    this.optionsEl.innerHTML = types.map((t) => {
      const selected = t.id === this.selectedTypeId;
      const sticks = Array.from({ length: Math.min(3, t.count) })
        .map(() => `<span style="--swatch-color:${t.stickColor}"></span>`)
        .join('');
      return `
        <button type="button" class="incense-option ${selected ? 'is-selected' : ''}" role="radio" aria-checked="${selected}" data-incense-id="${t.id}">
          <div class="incense-swatch" aria-hidden="true">${sticks}</div>
          <div class="incense-option-name">${t.name}</div>
          <div class="incense-option-meta">${t.count} 炷 · ${t.durationMin} 分钟</div>
          <div class="incense-option-tag">${t.tag}</div>
        </button>
      `;
    }).join('');

    this.optionsEl.querySelectorAll('[data-incense-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTypeId = btn.dataset.incenseId;
        this.renderOptions(temple);
      });
    });
  }

  openModal() {
    this.renderOptions(this.app.currentTemple);
    this.app.openModal('modal-incense');
  }

  offerIncense() {
    const temple = this.app.currentTemple;
    const type = (temple.incenseTypes || []).find((t) => t.id === this.selectedTypeId) || temple.incenseTypes[0];
    if (!type) return;

    const wish = this.wishEl.value.trim();
    const now = Date.now();
    const entry = {
      typeId: type.id,
      name: type.name,
      count: type.count,
      stickColor: type.stickColor,
      smokeTint: type.smokeTint,
      startedAt: now,
      durationMs: type.durationMin * 60 * 1000,
      wish
    };

    this.app.state.activeIncense[temple.id] = entry;
    this.app.state.totals.incenseOfferings += 1;
    this.app.state.ledger.incense.unshift({
      kind: 'incense',
      templeName: temple.name,
      title: `敬献 ${type.name}（${type.count} 炷）`,
      wish: wish || '静心礼佛，祈愿平安',
      at: now
    });
    this.app.state.ledger.incense = this.app.state.ledger.incense.slice(0, 60);
    this.app.persist();

    this.wishEl.value = '';
    this.app.closeAllModals();

    // Ceremonial ignition feedback
    this.flareEl.classList.remove('is-flashing');
    void this.flareEl.offsetWidth;
    this.flareEl.classList.add('is-flashing');

    this.app.audio.playIgniteIncense();
    this.app.pulseHalo(1.4);
    this.syncBurnState(true);
    this.app.showToast(type.blessing, 4200);
  }

  syncBurnState(animateInsert, forceRender = false) {
    const temple = this.app.currentTemple;
    if (!temple) return;
    const entry = this.app.state.activeIncense[temple.id];
    const progress = calculateIncenseProgress(entry, Date.now());

    if (!progress.active) {
      if (entry) {
        delete this.app.state.activeIncense[temple.id];
        this.app.persist();
      }
      if (this.bedEl.children.length > 0) {
        this.bedEl.innerHTML = '';
      }
      this.dockBtn.classList.remove('has-status');
      this.statusPill.classList.remove('is-visible');
      return;
    }

    this.currentSmokeTint = entry.smokeTint || '228, 226, 220';
    const layouts = getStickLayouts(entry.count || 3);
    const maxH = window.innerWidth <= 768 ? 64 : 78;

    const existing = this.bedEl.querySelectorAll('.incense-stick');
    if (animateInsert || forceRender || existing.length !== layouts.length) {
      this.bedEl.innerHTML = layouts.map((l, idx) => {
        const h = (maxH * l.heightMul * progress.heightRatio).toFixed(1);
        const delay = animateInsert ? `animation-delay:${idx * 90}ms;` : '';
        return `
          <div class="incense-stick ${animateInsert ? 'is-inserting' : ''}"
               style="--stick-x:${l.xPct}%;--stick-rot:${l.rotDeg}deg;--stick-h:${h}px;--stick-color:${entry.stickColor};${delay}">
            <span class="incense-tip"></span>
          </div>
        `;
      }).join('');
    } else {
      existing.forEach((el, idx) => {
        const l = layouts[idx];
        const h = (maxH * l.heightMul * progress.heightRatio).toFixed(1);
        el.style.setProperty('--stick-h', `${h}px`);
      });
    }

    this.dockBtn.classList.add('has-status');
    this.statusPill.classList.add('is-visible');
    this.statusText.textContent = `${entry.name}在燃 · 余 ${formatRemainingMs(progress.remainingMs)}`;
  }

  getEmitters() {
    const tips = this.bedEl.querySelectorAll('.incense-tip');
    if (!tips.length) return [];
    const out = [];
    tips.forEach((tip) => {
      const r = tip.getBoundingClientRect();
      if (r.width > 0 && r.bottom > 0) {
        out.push({
          x: r.left + r.width * 0.5,
          y: r.top + r.height * 0.4,
          tint: this.currentSmokeTint
        });
      }
    });
    return out;
  }
}
