/**
 * Web Audio API Sacred Soundscape & Ritual SFX Engine
 * + seamless playback for static or user-imported local MP3/WAV/M4A files.
 * Zero external audio dependencies; lush procedural hall convolution reverb.
 */

const D_PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
const BOWL_ROOTS = [146.83, 196.0, 220.0, 293.66, 329.63];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.rainGain = null;
    this.reverbNode = null;
    this.rainSource = null;
    this.droneNodes = [];
    this.schedulerTimer = null;

    this.masterVolume = 0.65;
    this.rainVolume = 0;
    this.isPlaying = false;
    this.currentTrack = null;
    this.htmlAudio = null;
    this.activeBlobUrl = null;
    this.onStateChange = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.72;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = this.rainVolume * 0.28;

      this.reverbNode = this._buildReverb(3.6, 2.5);
      const reverbMix = this.ctx.createGain();
      reverbMix.gain.value = 0.42;

      this.musicGain.connect(this.masterGain);
      this.musicGain.connect(this.reverbNode);
      this.sfxGain.connect(this.masterGain);
      this.sfxGain.connect(this.reverbNode);
      this.reverbNode.connect(reverbMix);
      reverbMix.connect(this.masterGain);
      this.rainGain.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
      this._initRainLoop();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildReverb(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  _initRainLoop() {
    const rate = this.ctx.sampleRate;
    const length = rate * 4;
    const buf = this.ctx.createBuffer(1, length, rate);
    const out = buf.getChannelData(0);
    // Gentle pink-ish noise
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.55;

    src.connect(filter);
    filter.connect(this.rainGain);
    src.start();
    this.rainSource = src;
  }

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.08);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = this.masterVolume;
    }
  }

  setRainVolume(val) {
    this.rainVolume = Math.max(0, Math.min(1, val));
    if (this.rainVolume > 0) this._ensureContext();
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(this.rainVolume * 0.34, this.ctx.currentTime, 0.18);
    }
  }

  _stopSynth() {
    if (this.schedulerTimer) {
      window.clearTimeout(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const node of this.droneNodes) {
        try {
          if (node.gain) node.gain.gain.setTargetAtTime(0.0001, now, 0.35);
          if (node.osc) node.osc.stop(now + 1.2);
          if (node.lfo) node.lfo.stop(now + 1.2);
        } catch {
          // already stopped
        }
      }
      if (this.rainGain) {
        this.rainGain.gain.setTargetAtTime(this.rainVolume * 0.34, now, 0.35);
      }
    }
    this.droneNodes = [];
  }

  _stopHtmlAudio() {
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.removeAttribute('src');
      this.htmlAudio = null;
    }
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  async playTrack(track) {
    if (!track) return;
    this.stopMusic(false);
    this.currentTrack = track;

    if (track.type === 'custom' && track.blob) {
      const audio = new Audio();
      this.activeBlobUrl = URL.createObjectURL(track.blob);
      audio.src = this.activeBlobUrl;
      audio.loop = true;
      audio.volume = this.masterVolume;
      this.htmlAudio = audio;
      await audio.play().catch(() => {});
      this.isPlaying = true;
      this.onStateChange?.();
      return;
    }

    if (track.type === 'file' && track.src) {
      const audio = new Audio(track.src);
      audio.loop = true;
      audio.volume = this.masterVolume;
      this.htmlAudio = audio;
      await audio.play().catch(() => {});
      this.isPlaying = true;
      this.onStateChange?.();
      return;
    }

    const ctx = this._ensureContext();
    if (!ctx) return;
    this.isPlaying = true;
    this._startSynthPreset(track.preset || 'taraLotus');
    this.onStateChange?.();
  }

  stopMusic(notify = true) {
    this._stopSynth();
    this._stopHtmlAudio();
    this.isPlaying = false;
    if (notify) this.onStateChange?.();
  }

  async togglePlay(fallbackTrack) {
    if (this.isPlaying) {
      this.stopMusic(true);
    } else {
      await this.playTrack(this.currentTrack || fallbackTrack);
    }
  }

  _startDrone(freqs, gainLevel = 0.085) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.connect(this.musicGain);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = f * 1.003; // gentle warm detune

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gainLevel / freqs.length, now + 2.4);

      const g2 = ctx.createGain();
      g2.gain.value = 0.16;

      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(lp);

      osc.start(now);
      osc2.start(now);
      this.droneNodes.push({ osc, gain: g }, { osc: osc2, gain: g });
    }
  }

  _playPluck(freq, vol = 0.09, dur = 3.2) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.2, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.15, now + dur * 0.75);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const og = ctx.createGain();
    og.gain.value = 0.18;

    osc.connect(filter);
    overtone.connect(og);
    og.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + dur + 0.1);
    overtone.stop(now + dur + 0.1);
  }

  _strikeBowlInternal(baseFreq, vol, dest, dur = 6.8) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const partials = [
      { ratio: 1, amp: 0.65, dec: dur },
      { ratio: 1.004, amp: 0.35, dec: dur * 0.94 }, // slow shimmer beating
      { ratio: 2.71, amp: 0.18, dec: dur * 0.62 },
      { ratio: 5.15, amp: 0.055, dec: dur * 0.38 }
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol * p.amp, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.dec);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + p.dec + 0.1);
    }
  }

  _playDharmaDrum(vol = 0.22) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.34);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  _startSynthPreset(preset) {
    if (preset === 'mahakalaDharma') {
      // Deep Himalayan dungchen horn-like fifth drone (C2 + G2 + C3) + slow solemn dharma drum
      this._startDrone([65.41, 98.0, 130.81], 0.19);
      let beat = 0;
      const loop = () => {
        if (!this.isPlaying) return;
        this._playDharmaDrum(beat % 4 === 0 ? 0.24 : 0.14);
        if (beat % 4 === 0) {
          this._strikeBowlInternal(beat % 8 === 0 ? 98.0 : 130.81, 0.14, this.musicGain, 9.6);
        }
        beat += 1;
        this.schedulerTimer = window.setTimeout(loop, beat % 2 === 0 ? 2200 : 1800);
      };
      this._strikeBowlInternal(98.0, 0.16, this.musicGain, 10.0);
      this.schedulerTimer = window.setTimeout(loop, 1100);
      return;
    }

    if (preset === 'guanyinMoon') {
      // Serene G-major Water-Moon harmonic pad (G2 + D3 + G3) + airy crystal pentatonic chimes
      this._startDrone([98.0, 146.83, 196.0], 0.14);
      const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0];
      const motif = [0, 3, 4, 5, 3, 2, 1, 0, 2, 3, 5, 6, 5, 4, 3];
      let step = 0;
      const loop = () => {
        if (!this.isPlaying) return;
        const note = scale[motif[step % motif.length]];
        this._playPluck(note, 0.065, 4.6);
        if (step % 6 === 0) {
          this._strikeBowlInternal(step % 12 === 0 ? 196.0 : 293.66, 0.11, this.musicGain, 8.6);
        }
        step += 1;
        this.schedulerTimer = window.setTimeout(loop, 2100 + Math.random() * 1500);
      };
      this._strikeBowlInternal(196.0, 0.13, this.musicGain, 9.0);
      this.schedulerTimer = window.setTimeout(loop, 1300);
      return;
    }

    if (preset === 'taraLotus') {
      this._startDrone([73.42, 110.0, 146.83], 0.16);
      let step = 0;
      const motif = [0, 2, 3, 5, 3, 2, 1, 0, 3, 4, 5, 7, 5, 3, 2];
      const loop = () => {
        if (!this.isPlaying) return;
        const note = D_PENTATONIC[motif[step % motif.length]];
        this._playPluck(note, 0.075, 4.0);
        if (step % 5 === 0) {
          this._strikeBowlInternal(step % 10 === 0 ? 146.83 : 220.0, 0.11, this.musicGain, 8.2);
        }
        step += 1;
        this.schedulerTimer = window.setTimeout(loop, 1900 + Math.random() * 1400);
      };
      this._strikeBowlInternal(146.83, 0.14, this.musicGain, 8.5);
      this.schedulerTimer = window.setTimeout(loop, 1200);
      return;
    }

    if (preset === 'mountainBell') {
      this._startDrone([65.41, 130.81], 0.13);
      const loop = () => {
        if (!this.isPlaying) return;
        const root = Math.random() < 0.6 ? 98.0 : 130.81;
        this._strikeBowlInternal(root, 0.18, this.musicGain, 11.5);
        this.schedulerTimer = window.setTimeout(loop, 6500 + Math.random() * 4500);
      };
      loop();
      return;
    }

    if (preset === 'himalayaBowl') {
      this._startDrone([110.0, 164.81], 0.08);
      const loop = () => {
        if (!this.isPlaying) return;
        const f = BOWL_ROOTS[Math.floor(Math.random() * BOWL_ROOTS.length)];
        this._strikeBowlInternal(f, 0.15, this.musicGain, 9.2);
        this.schedulerTimer = window.setTimeout(loop, 3600 + Math.random() * 3200);
      };
      loop();
      return;
    }

    // bambooRain: soft internal rain bed + rare delicate chime
    this._startDrone([73.42, 146.83], 0.05);
    const loop = () => {
      if (!this.isPlaying) return;
      const note = D_PENTATONIC[3 + Math.floor(Math.random() * 5)];
      this._playPluck(note, 0.05, 4.5);
      this.schedulerTimer = window.setTimeout(loop, 3800 + Math.random() * 3400);
    };
    this._strikeBowlInternal(293.66, 0.09, this.musicGain, 6.0);
    this.schedulerTimer = window.setTimeout(loop, 2400);
    if (this.rainVolume === 0) {
      this.rainGain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.8);
    }
  }

  /* ---------- Crisp Ritual SFX ---------- */

  playSingingBowl(freq = 220) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._strikeBowlInternal(freq, 0.24, this.sfxGain, 5.8);
  }

  playTempleBell() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._strikeBowlInternal(110.0, 0.3, this.sfxGain, 8.8);
  }

  playMokugyo() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Hollow wood-block resonant knock
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(285, now + 0.065);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(840, now);
    osc2.frequency.exponentialRampToValueAtTime(540, now + 0.04);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    const g2 = ctx.createGain();
    g2.gain.value = 0.25;

    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.16);
    osc2.stop(now + 0.16);
  }

  playBambooRattle() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const clicks = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < clicks; i += 1) {
      const t = ctx.currentTime + Math.random() * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const f = 920 + Math.random() * 780;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.52, t + 0.025);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.05, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  }

  playMoonBlocksClatter() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const offsets = [0, 0.09, 0.17, 0.23];
    offsets.forEach((off, idx) => {
      const t = ctx.currentTime + 0.42 + off;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = (idx % 2 === 0 ? 410 : 495) + Math.random() * 45;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.05);

      const g = ctx.createGain();
      const peak = 0.24 * Math.pow(0.68, idx);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  playIgniteIncense() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft brief match-whoosh + serene temple chime
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(600, now + 0.28);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = 0.14;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    window.setTimeout(() => this.playTempleBell(), 360);
  }

  playFlowerChime() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const notes = [440.0, 587.33, 659.25];
    notes.forEach((f, idx) => {
      window.setTimeout(() => this._playPluck(f, 0.085, 3.6), idx * 140);
    });
    window.setTimeout(() => this._strikeBowlInternal(293.66, 0.14, this.sfxGain, 5.2), 260);
  }

  playSutraChime() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._strikeBowlInternal(196.0, 0.22, this.sfxGain, 7.0);
    window.setTimeout(() => this._playPluck(587.33, 0.075, 4.2), 280);
  }
}
