import { AudioEngine } from './audio-engine.js';
import { ICONS } from './icons.js';
import { ChantRitual } from './ritual-chant.js';
import { IncenseRitual } from './ritual-incense.js';
import { LampsRitual } from './ritual-lamps.js';
import { LotsRitual } from './ritual-lots.js';
import { OfferingsRitual } from './ritual-offerings.js';
import { StageEngine } from './stage-engine.js';
import { listCustomTracks, loadState, saveState } from './store.js';
import { UIPanels } from './ui-panels.js';

class LotusSanctuaryApp {
  constructor() {
    this.state = loadState();
    this.templesConfig = null;
    this.currentTemple = null;
    this.lotsData = null;
    this.offeringsData = null;
    this.builtinTracks = [];
    this.customTracks = [];
    this.haloTimer = null;

    this.haloEl = document.getElementById('stage-halo');
    this.mantraRibbon = document.getElementById('mantra-ribbon');
    this.drawerBackdrop = document.getElementById('drawer-backdrop');
    this.lightingIcon = document.getElementById('lighting-icon');
    this.lightingLabel = document.getElementById('lighting-label');
  }

  async init() {
    this._hydrateIcons();

    const [templesRes, tracksRes, offeringsRes] = await Promise.all([
      fetch('data/temples.json'),
      fetch('data/tracks.json'),
      fetch('data/offerings.json')
    ]);
    this.templesConfig = await templesRes.json();
    const tracksJson = await tracksRes.json();
    this.offeringsData = await offeringsRes.json();
    this.builtinTracks = tracksJson.tracks || [];
    this.customTracks = await listCustomTracks();

    this.audio = new AudioEngine();
    this.audio.setMasterVolume(this.state.masterVolume);
    this.audio.setRainVolume(this.state.rainVolume);
    this.audio.onStateChange = () => {
      this.panels.renderAudioDrawer();
      this.syncMantraRibbon();
      this._syncHaloResting();
    };

    this.incense = new IncenseRitual(this);
    this.lamps = new LampsRitual(this);
    this.offerings = new OfferingsRitual(this);
    this.lots = new LotsRitual(this);
    this.chant = new ChantRitual(this);
    this.panels = new UIPanels(this);

    this.stage = new StageEngine(
      document.getElementById('stage-fx-canvas'),
      document.getElementById('sanctuary-stage'),
      () => this.incense.getEmitters()
    );

    const params = new URLSearchParams(window.location.search);
    const urlTemple = params.get('temple');
    const startId = urlTemple || this.state.templeId || this.templesConfig.defaultTempleId;
    await this.selectTemple(startId, false);

    this.applyLighting(this.state.lighting || 'night', false);
    this._bindChrome();
    this._initAppRuntime();
    this.stage.start();
  }

  _hydrateIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.dataset.icon;
      if (ICONS[name]) el.innerHTML = ICONS[name];
    });
  }

  async selectTemple(templeId, notify = false) {
    const temple = this.templesConfig.temples.find((t) => t.id === templeId && t.status === 'open')
      || this.templesConfig.temples.find((t) => t.status === 'open');
    if (!temple) return;

    const prevTemple = this.currentTemple;
    this.currentTemple = temple;
    this.state.templeId = temple.id;
    document.documentElement.setAttribute('data-temple', temple.id);
    if (temple.accent) {
      document.documentElement.style.setProperty('--color-primary', temple.accent);
    }
    if (temple.anchors?.haloDesktop) {
      document.documentElement.style.setProperty('--halo-y-desktop', `${temple.anchors.haloDesktop.y}%`);
    }
    if (temple.anchors?.haloMobile) {
      document.documentElement.style.setProperty('--halo-y-mobile', `${temple.anchors.haloMobile.y}%`);
    }

    document.title = `净莲电子佛堂 · ${temple.name} | Lotus Sanctuary`;
    document.getElementById('sanctuary-stage').setAttribute('aria-label', `${temple.name}圣像舞台`);
    document.getElementById('hall-name').textContent = temple.name;
    document.getElementById('hall-sub').textContent = `${temple.hallTitle} · 净莲佛堂`;
    document.getElementById('mantra-zh').textContent = temple.mantra.zh;
    document.getElementById('mantra-sanskrit').textContent = temple.mantra.sanskrit;

    document.getElementById('src-night-mobile').srcset = temple.images.night.mobile;
    const imgNight = document.getElementById('img-night');
    imgNight.src = temple.images.night.desktop;
    imgNight.alt = `${temple.name}${temple.lightingLabels?.night || '暗调'}圣像`;

    document.getElementById('src-morning-mobile').srcset = temple.images.morning.mobile;
    const imgMorning = document.getElementById('img-morning');
    imgMorning.src = temple.images.morning.desktop;
    imgMorning.alt = `${temple.name}${temple.lightingLabels?.morning || '晨光'}圣像`;

    document.getElementById('img-censer').src = temple.images.censer;
    document.getElementById('img-halo').src = temple.images.mandala;

    const lotsRes = await fetch(temple.lotsFile);
    this.lotsData = await lotsRes.json();
    document.getElementById('lots-modal-title').textContent = this.lotsData.title || `${temple.name}灵感签`;

    this.stage?.setAtmosphere(temple.atmosphere || 'lotus');
    this.incense.syncBurnState(false, true);
    this.lamps.renderAltar();
    this.offerings.syncAltarOfferings(false, false);
    this.applyLighting(this.state.lighting || 'night', false);

    // Gently align default track when switching between temples (unless user plays a custom track)
    if (prevTemple && prevTemple.id !== temple.id && temple.defaultTrackId) {
      const targetTrack = this.builtinTracks.find((tr) => tr.id === temple.defaultTrackId);
      if (targetTrack && this.audio.currentTrack?.type !== 'custom') {
        this.state.selectedTrackId = targetTrack.id;
        if (this.audio.isPlaying) {
          this.audio.playTrack(targetTrack);
        }
      }
    }

    // Update shareable URL query parameter cleanly
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('temple', temple.id);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore if running in opaque origin
    }

    this.panels.renderAudioDrawer();
    this.panels.renderTemplesDrawer();
    this.persist();

    if (notify) {
      const pitches = { mahakala: 146.83, avalokiteshvara: 293.66 };
      this.audio.playSingingBowl(pitches[temple.id] || 220);
      this.pulseHalo(1.1);
      this.showToast(`已步入「${temple.name} · ${temple.hallTitle}」`, 2600);
    }
  }

  _bindChrome() {
    document.getElementById('dock-incense').addEventListener('click', () => this.incense.openModal());
    document.getElementById('dock-lamps').addEventListener('click', () => this.lamps.openModal());
    document.getElementById('dock-flower').addEventListener('click', () => this.offerings.openFlowerModal());
    document.getElementById('dock-lots').addEventListener('click', () => this.lots.openModal());
    document.getElementById('dock-book').addEventListener('click', () => this.offerings.openBookModal());
    document.getElementById('dock-chant').addEventListener('click', () => this.chant.toggle());
    document.getElementById('dock-audio').addEventListener('click', () => {
      this.panels.renderAudioDrawer();
      this.openDrawer('drawer-audio');
    });

    document.getElementById('btn-open-temples').addEventListener('click', () => {
      this.panels.renderTemplesDrawer();
      this.openDrawer('drawer-temples');
    });
    document.getElementById('btn-open-ledger').addEventListener('click', () => {
      this.panels.renderLedgerDrawer();
      this.openDrawer('drawer-ledger');
    });
    document.getElementById('btn-toggle-lighting').addEventListener('click', () => {
      const next = this.state.lighting === 'morning' ? 'night' : 'morning';
      this.applyLighting(next, true);
    });
    document.getElementById('btn-toggle-zen').addEventListener('click', () => this.toggleZen(true));
    document.getElementById('btn-exit-zen').addEventListener('click', () => this.toggleZen(false));

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllModals());
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) this.closeAllModals();
      });
    });

    document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllDrawers());
    });
    this.drawerBackdrop.addEventListener('click', () => this.closeAllDrawers());

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        this.closeAllModals();
        this.closeAllDrawers();
        if (document.body.classList.contains('zen-mode')) this.toggleZen(false);
        return;
      }

      if (typing) return;

      if (e.key === 'h' || e.key === 'H') {
        this.toggleZen(!document.body.classList.contains('zen-mode'));
        return;
      }

      if (e.code === 'Space') {
        if (this.lots.isModalOpen && this.lots.handleSpaceKey()) {
          e.preventDefault();
          return;
        }
        const anyModal = Boolean(document.querySelector('.modal-backdrop.is-open'));
        if (!anyModal && this.chant.isOpen) {
          e.preventDefault();
          this.chant.strike();
        }
      }
    });
  }

  applyLighting(mode, notify = false) {
    const clean = mode === 'morning' ? 'morning' : 'night';
    this.state.lighting = clean;
    document.documentElement.setAttribute('data-lighting', clean);
    this.stage?.setLighting(clean);

    const nightLabel = this.currentTemple?.lightingLabels?.night || '古刹禅影';
    const morningLabel = this.currentTemple?.lightingLabels?.morning || '晨光净土';

    if (clean === 'morning') {
      this.lightingIcon.innerHTML = ICONS.moon;
      this.lightingLabel.textContent = nightLabel;
    } else {
      this.lightingIcon.innerHTML = ICONS.sun;
      this.lightingLabel.textContent = morningLabel;
    }
    this.persist();
    if (notify) {
      this.showToast(clean === 'morning' ? `已切换至「${morningLabel}」` : `已切换至「${nightLabel}」`, 2200);
    }
  }

  toggleZen(enable) {
    if (enable) {
      this.closeAllModals();
      this.closeAllDrawers();
      this.chant.close();
      document.body.classList.add('zen-mode');
    } else {
      document.body.classList.remove('zen-mode');
    }
  }

  openModal(id) {
    this.closeAllDrawers();
    document.querySelectorAll('.modal-backdrop').forEach((m) => {
      const target = m.id === id;
      m.classList.toggle('is-open', target);
      m.setAttribute('aria-hidden', String(!target));
    });
  }

  closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => {
      m.classList.remove('is-open');
      m.setAttribute('aria-hidden', 'true');
    });
    this.lots?.onClose();
  }

  openDrawer(id) {
    this.closeAllModals();
    this.drawerBackdrop.classList.add('is-open');
    this.drawerBackdrop.setAttribute('aria-hidden', 'false');
    document.querySelectorAll('.drawer-panel').forEach((d) => {
      const target = d.id === id;
      d.classList.toggle('is-open', target);
      d.setAttribute('aria-hidden', String(!target));
    });
  }

  closeAllDrawers() {
    this.drawerBackdrop.classList.remove('is-open');
    this.drawerBackdrop.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('.drawer-panel').forEach((d) => {
      d.classList.remove('is-open');
      d.setAttribute('aria-hidden', 'true');
    });
  }

  syncMantraRibbon() {
    const showForAudio = this.audio.isPlaying && this.audio.currentTrack?.showMantra !== false;
    const showForChant = this.chant.isOpen;
    this.mantraRibbon.classList.toggle('is-visible', Boolean(showForAudio || showForChant));
  }

  _syncHaloResting() {
    this.haloEl.classList.toggle('is-active', Boolean(this.audio.isPlaying));
  }

  pulseHalo(strength = 1) {
    this.stage?.triggerBlessing(strength);
    this.haloEl.classList.add('is-blessing');
    window.clearTimeout(this.haloTimer);
    this.haloTimer = window.setTimeout(() => {
      this.haloEl.classList.remove('is-blessing');
      this._syncHaloResting();
    }, 1500);
  }

  showToast(msg, duration = 3000) {
    this.panels?.showToast(msg, duration);
  }

  _initAppRuntime() {
    const isNative = Boolean(window.LotusNativeApp) || window.location.hostname === 'appassets.androidplatform.net';
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const downloadCard = document.getElementById('app-download-card');
    const installBtn = document.getElementById('btn-install-pwa');
    const iosHint = document.getElementById('ios-pwa-hint');

    if (downloadCard && (isNative || isStandalone)) {
      downloadCard.style.display = 'none';
    } else if (iosHint && !isNative && !isStandalone) {
      const ua = navigator.userAgent || '';
      const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isIos) iosHint.style.display = 'block';
    }

    // Native Android hardware/gesture back button integration
    window.__lotusHandleBack = () => {
      if (document.querySelector('.modal-backdrop.is-open')) {
        this.closeAllModals();
        return true;
      }
      if (document.querySelector('.drawer-panel.is-open')) {
        this.closeAllDrawers();
        return true;
      }
      if (this.chant?.isOpen) {
        this.chant.close();
        return true;
      }
      if (document.body.classList.contains('zen-mode')) {
        this.toggleZen(false);
        return true;
      }
      return false;
    };

    // PWA install prompt & offline Service Worker (web only; APK already bundles all assets locally)
    if (!isNative && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      let deferredPrompt = null;
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) installBtn.style.display = 'inline-flex';
      });
      window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        if (installBtn) installBtn.style.display = 'none';
        if (downloadCard) downloadCard.style.display = 'none';
        this.showToast('净莲佛堂已安装至桌面，离线亦可参拜', 3200);
      });
      if (installBtn) {
        installBtn.addEventListener('click', async () => {
          if (!deferredPrompt) return;
          deferredPrompt.prompt();
          try {
            await deferredPrompt.userChoice;
          } catch {
            // Ignore dismissed prompt errors
          }
          deferredPrompt = null;
          installBtn.style.display = 'none';
        });
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Service Worker registration skipped:', err);
        });
      }
    }
  }

  persist() {
    saveState(this.state);
  }
}

const app = new LotusSanctuaryApp();
app.init().catch((err) => {
  console.error('Lotus Sanctuary failed to initialize:', err);
});
