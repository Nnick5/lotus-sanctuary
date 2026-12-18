import { ICONS } from './icons.js';
import { advanceChantCount } from './ritual-core.js';
import { getTodayKey } from './store.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 38; // matches r="38" in index.html
const BEADS_PER_ROUND = 108;

export class ChantRitual {
  constructor(app) {
    this.app = app;
    this.isOpen = false;
    this.strikeTimer = null;

    this.barEl = document.getElementById('chant-bar');
    this.dockBtn = document.getElementById('dock-chant');
    this.tapBtn = document.getElementById('btn-chant-tap');
    this.tapIcon = document.getElementById('chant-tap-icon');
    this.ringFg = document.getElementById('chant-ring-fg');
    this.beadNumEl = document.getElementById('chant-bead-num');
    this.sublineEl = document.getElementById('chant-subline');
    this.btnMokugyo = document.getElementById('btn-inst-mokugyo');
    this.btnBowl = document.getElementById('btn-inst-bowl');

    this.ringFg.style.strokeDasharray = String(RING_CIRCUMFERENCE);

    this.tapBtn.addEventListener('click', () => this.strike());
    document.getElementById('btn-close-chant').addEventListener('click', () => this.close());
    this.btnMokugyo.addEventListener('click', () => this.setInstrument('mokugyo'));
    this.btnBowl.addEventListener('click', () => this.setInstrument('bowl'));

    this.setInstrument(this.app.state.chantInstrument || 'mokugyo', false);
    this.renderStats();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    this.isOpen = true;
    this.barEl.classList.add('is-open');
    this.barEl.setAttribute('aria-hidden', 'false');
    this.dockBtn.classList.add('is-active');
    this.dockBtn.setAttribute('aria-expanded', 'true');
    this.app.syncMantraRibbon();
  }

  close() {
    this.isOpen = false;
    this.barEl.classList.remove('is-open');
    this.barEl.setAttribute('aria-hidden', 'true');
    this.dockBtn.classList.remove('is-active');
    this.dockBtn.setAttribute('aria-expanded', 'false');
    this.app.syncMantraRibbon();
  }

  setInstrument(inst, persist = true) {
    this.app.state.chantInstrument = inst === 'bowl' ? 'bowl' : 'mokugyo';
    this.btnMokugyo.classList.toggle('is-active', this.app.state.chantInstrument === 'mokugyo');
    this.btnBowl.classList.toggle('is-active', this.app.state.chantInstrument === 'bowl');
    this.tapIcon.innerHTML = ICONS[this.app.state.chantInstrument];
    if (persist) this.app.persist();
  }

  strike() {
    const today = getTodayKey();
    if (this.app.state.chant.todayDate !== today) {
      this.app.state.chant.todayDate = today;
      this.app.state.chant.todayCount = 0;
    }

    const res = advanceChantCount(this.app.state.chant.total, BEADS_PER_ROUND);
    this.app.state.chant.total = res.total;
    this.app.state.chant.todayCount += 1;
    this.app.persist();

    if (this.app.state.chantInstrument === 'bowl') {
      this.app.audio.playSingingBowl(220);
    } else {
      this.app.audio.playMokugyo();
    }

    // Subtle visual bounce + rising floating text
    this.tapBtn.classList.add('is-struck');
    window.clearTimeout(this.strikeTimer);
    this.strikeTimer = window.setTimeout(() => this.tapBtn.classList.remove('is-struck'), 120);

    const floater = document.createElement('span');
    floater.className = 'chant-float';
    floater.textContent = res.completedRound ? '圆满一串' : '+1 功德';
    this.tapBtn.appendChild(floater);
    window.setTimeout(() => floater.remove(), 920);

    if (res.completedRound) {
      this.app.audio.playTempleBell();
      this.app.pulseHalo(1.45);
      this.app.showToast(`随喜赞叹！已圆满念诵 ${res.rounds} 串（${res.total} 遍）`, 4200);
    } else {
      this.app.pulseHalo(0.55);
    }

    this.renderStats();
  }

  renderStats() {
    const total = Math.max(0, this.app.state.chant.total || 0);
    const rounds = Math.floor(total / BEADS_PER_ROUND);
    const current = total === 0 ? 0 : (total % BEADS_PER_ROUND === 0 ? BEADS_PER_ROUND : total % BEADS_PER_ROUND);
    const offset = RING_CIRCUMFERENCE * (1 - current / BEADS_PER_ROUND);

    this.beadNumEl.textContent = String(current);
    this.ringFg.style.strokeDashoffset = offset.toFixed(2);
    this.sublineEl.textContent = `今日 ${this.app.state.chant.todayCount || 0} 遍 · 圆满 ${rounds} 串`;
  }
}
