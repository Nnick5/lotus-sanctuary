import { getLampPositions } from './ritual-core.js';

export class LampsRitual {
  constructor(app) {
    this.app = app;
    this.selectedIndex = 3; // Default to central wish lamp (主愿灯)
    this.rowEl = document.getElementById('lamps-row');
    this.slotListEl = document.getElementById('lamp-slot-list');
    this.wishEl = document.getElementById('lamp-wish');
    this.noteEl = document.getElementById('lamp-selected-note');
    this.dockBtn = document.getElementById('dock-lamps');
    this.badgeEl = document.getElementById('dock-lamps-badge');
    this.confirmBtn = document.getElementById('btn-confirm-lamp');

    this.confirmBtn.addEventListener('click', () => this.toggleSelectedLamp());
    document.getElementById('btn-light-all-lamps').addEventListener('click', () => this.lightAll());
    window.addEventListener('resize', () => this.renderAltar());
  }

  _getLampMap() {
    const id = this.app.currentTemple.id;
    if (!this.app.state.lamps[id]) this.app.state.lamps[id] = {};
    return this.app.state.lamps[id];
  }

  renderAltar() {
    if (!this.app.currentTemple) return;
    const isMobile = window.innerWidth <= 768;
    const positions = getLampPositions(isMobile);
    const map = this._getLampMap();

    this.rowEl.innerHTML = positions.map((pos) => {
      const record = map[pos.index];
      const lit = Boolean(record?.lit);
      const dur = (1.9 + (pos.index % 4) * 0.36).toFixed(2);
      const title = lit
        ? `${pos.label}（已点亮${record.wish ? `：${record.wish}` : ''}）`
        : `点击点亮${pos.label}`;
      return `
        <button type="button"
                class="lamp-btn ${lit ? 'is-lit' : ''}"
                style="--lamp-x:${pos.x};--lamp-y:${pos.y};--lamp-scale:${pos.scale};--lamp-z:${pos.z};--flicker-dur:${dur}s"
                data-lamp-index="${pos.index}"
                aria-label="${title}"
                title="${title}">
          <span class="lamp-visual" aria-hidden="true">
            <span class="lamp-glow"></span>
            <span class="lamp-flame"></span>
            <span class="lamp-cup">
              <span class="lamp-bowl"></span>
              <span class="lamp-stem"></span>
              <span class="lamp-base"></span>
            </span>
          </span>
        </button>
      `;
    }).join('');

    this.rowEl.querySelectorAll('[data-lamp-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.lampIndex);
        this.quickToggleOrOpen(idx, btn);
      });
    });

    const litCount = Object.values(map).filter((r) => r?.lit).length;
    this.badgeEl.textContent = String(litCount);
    this.dockBtn.classList.toggle('has-badge', litCount > 0);
  }

  quickToggleOrOpen(index, btnEl) {
    const map = this._getLampMap();
    if (!map[index]?.lit) {
      this._lightLamp(index, '', btnEl);
      this.renderAltar();
      const pos = getLampPositions(false)[index];
      this.app.showToast(`已点亮${pos.label}，愿慈光常照`, 2600);
    } else {
      this.selectedIndex = index;
      this.openModal();
    }
  }

  openModal() {
    const map = this._getLampMap();
    const positions = getLampPositions(false);
    // Prefer an unlit lamp when opening from dock
    if (map[this.selectedIndex]?.lit) {
      const firstUnlit = positions.find((p) => !map[p.index]?.lit);
      if (firstUnlit) this.selectedIndex = firstUnlit.index;
    }
    this.renderModalSlots();
    this.app.openModal('modal-lamps');
  }

  renderModalSlots() {
    const positions = getLampPositions(false);
    const map = this._getLampMap();
    this.slotListEl.innerHTML = positions.map((p) => {
      const lit = Boolean(map[p.index]?.lit);
      const sel = p.index === this.selectedIndex;
      return `
        <button type="button" class="lamp-slot-chip ${lit ? 'is-lit' : ''} ${sel ? 'is-selected' : ''}" data-slot-idx="${p.index}">
          <span>${p.label}</span>
        </button>
      `;
    }).join('');

    this.slotListEl.querySelectorAll('[data-slot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedIndex = Number(btn.dataset.slotIdx);
        this.renderModalSlots();
      });
    });

    const cur = map[this.selectedIndex];
    const curPos = positions[this.selectedIndex];
    this.wishEl.value = cur?.wish || '';
    if (cur?.lit) {
      this.confirmBtn.textContent = '更新灯愿';
      this.noteEl.textContent = `${curPos.label}已点亮，可修改灯愿，或留空后再次保存。`;
    } else {
      this.confirmBtn.textContent = `点亮${curPos.label}`;
      this.noteEl.textContent = '你也可以直接点击供桌上的任意黄铜灯盏。';
    }
  }

  _lightLamp(index, wish, btnEl) {
    const temple = this.app.currentTemple;
    const map = this._getLampMap();
    const wasLit = Boolean(map[index]?.lit);
    const pos = getLampPositions(false)[index];
    map[index] = { lit: true, label: pos.label, wish: wish.trim(), at: Date.now() };

    if (!wasLit) {
      this.app.state.totals.lampsLit += 1;
      this.app.state.ledger.incense.unshift({
        kind: 'lamp',
        templeName: temple.name,
        title: `供奉 ${pos.label}`,
        wish: wish.trim() || '愿明灯长照，智慧光明',
        at: Date.now()
      });
      this.app.state.ledger.incense = this.app.state.ledger.incense.slice(0, 60);
      this.app.audio.playSingingBowl(293.66 + index * 22);
      this.app.pulseHalo(0.8);
      if (btnEl) {
        const r = btnEl.getBoundingClientRect();
        this.app.stage.triggerLampSpark(r.left + r.width / 2, r.top + 16);
      }
    }
    this.app.persist();
  }

  toggleSelectedLamp() {
    const wish = this.wishEl.value.trim();
    const btnEl = this.rowEl.querySelector(`[data-lamp-index="${this.selectedIndex}"]`);
    const pos = getLampPositions(false)[this.selectedIndex];
    this._lightLamp(this.selectedIndex, wish, btnEl);
    this.renderAltar();
    this.app.closeAllModals();
    this.app.showToast(`${pos.label}长明，愿善愿光明圆满`, 3000);
  }

  lightAll() {
    const wish = this.wishEl.value.trim();
    const positions = getLampPositions(false);
    const map = this._getLampMap();
    let newlyLit = 0;
    positions.forEach((p) => {
      if (!map[p.index]?.lit) {
        map[p.index] = { lit: true, label: p.label, wish, at: Date.now() };
        newlyLit += 1;
      }
    });
    if (newlyLit > 0) {
      this.app.state.totals.lampsLit += newlyLit;
      this.app.state.ledger.incense.unshift({
        kind: 'lamp',
        templeName: this.app.currentTemple.name,
        title: `供奉七盏酥油灯（新点 ${newlyLit} 盏）`,
        wish: wish || '七灯齐明，回向十方法界平安',
        at: Date.now()
      });
      this.app.state.ledger.incense = this.app.state.ledger.incense.slice(0, 60);
      this.app.persist();
    }
    this.renderAltar();
    this.app.closeAllModals();
    this.app.audio.playTempleBell();
    this.app.pulseHalo(1.3);
    this.app.showToast('七灯齐明，愿光明破暗、福慧圆满', 3600);
  }
}
