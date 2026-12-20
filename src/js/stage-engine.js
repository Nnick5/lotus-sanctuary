/**
 * High-DPI 2.5D Cinematic Canvas Engine:
 * - Soft pulsing volumetric golden god rays
 * - Floating warm golden dust motes & firefly sparks
 * - Delicate drifting white lotus petals (especially in morning mode & rituals)
 * - Realistic multi-octave curling incense smoke emitted from exact lit stick tips
 * - Expanding sacred golden-jade ripples triggered by rituals & chanting
 * - Gentle damped mouse parallax respecting prefers-reduced-motion
 */

export class StageEngine {
  constructor(canvas, stageEl, getIncenseEmitters) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.stageEl = stageEl;
    this.getIncenseEmitters = getIncenseEmitters;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.lighting = 'night';
    this.atmosphere = 'lotus';
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.running = false;
    this.rafId = 0;
    this.lastTs = 0;
    this.elapsed = 0;

    this.targetPx = 0;
    this.targetPy = 0;
    this.curPx = 0;
    this.curPy = 0;

    this.motes = [];
    this.petals = [];
    this.smoke = [];
    this.ripples = [];
    this.smokeSprites = new Map();
    this.smokeAccumulator = 0;

    this._resize();
    this._seedMotes();
    this._bindEvents();
  }

  _getSmokeSprite(tint = '228, 226, 220') {
    if (this.smokeSprites.has(tint)) return this.smokeSprites.get(tint);
    const off = document.createElement('canvas');
    off.width = 96;
    off.height = 96;
    const g = off.getContext('2d');
    const grad = g.createRadialGradient(48, 48, 2, 48, 48, 46);
    grad.addColorStop(0, `rgba(${tint},0.46)`);
    grad.addColorStop(0.32, `rgba(${tint},0.22)`);
    grad.addColorStop(0.68, `rgba(${tint},0.065)`);
    grad.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 96, 96);
    this.smokeSprites.set(tint, off);
    return off;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('pointermove', (e) => {
      if (this.reducedMotion || e.pointerType === 'touch') return;
      const nx = (e.clientX / Math.max(1, this.width) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, this.height) - 0.5) * 2;
      this.targetPx = nx * 12;
      this.targetPy = ny * 7;
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stop();
      } else {
        this.start();
      }
    });
  }

  _resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _seedMotes() {
    const count = this.width < 768 ? 34 : 58;
    this.motes = [];
    for (let i = 0; i < count; i += 1) {
      this.motes.push(this._makeMote(Math.random() * this.height));
    }
  }

  _makeMote(y = this.height + Math.random() * 60) {
    const isSpark = Math.random() < 0.24;
    return {
      x: Math.random() * this.width,
      y,
      r: isSpark ? 1.4 + Math.random() * 1.9 : 0.7 + Math.random() * 1.4,
      vy: -(6 + Math.random() * 14),
      vx: (Math.random() - 0.5) * 7,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.7 + Math.random() * 1.6,
      alpha: isSpark ? 0.52 + Math.random() * 0.35 : 0.16 + Math.random() * 0.32,
      warm: Math.random() < 0.78
    };
  }

  _spawnPetal(fromTop = true, customColor = null) {
    this.petals.push({
      x: Math.random() * this.width,
      y: fromTop ? -18 - Math.random() * 40 : Math.random() * this.height * 0.4,
      size: 5 + Math.random() * 7,
      vy: 14 + Math.random() * 20,
      vx: -10 + Math.random() * 18,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.1,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 14 + Math.random() * 24,
      alpha: 0.28 + Math.random() * 0.36,
      pink: Math.random() < 0.3,
      customColor
    });
  }

  setLighting(mode) {
    this.lighting = mode;
    if (mode === 'morning' && this.atmosphere !== 'embers' && this.petals.length < 10 && !this.reducedMotion) {
      for (let i = 0; i < 8; i += 1) this._spawnPetal(false);
    }
  }

  setAtmosphere(mode) {
    this.atmosphere = mode === 'embers' || mode === 'moonlight' ? mode : 'lotus';
    if (this.atmosphere === 'embers') {
      this.petals = [];
    }
  }

  triggerFlowerOffering(petalColor = '#faf6ef') {
    if (this.reducedMotion) return;
    for (let i = 0; i < 14; i += 1) {
      this._spawnPetal(true, petalColor);
    }
  }

  triggerBlessing(strength = 1) {
    const isMobile = this.width <= 768;
    const cx = this.width * 0.5;
    const cy = this.height * (isMobile ? 0.37 : 0.25);
    this.ripples.push({
      x: cx,
      y: cy,
      r: 36,
      maxR: Math.max(this.width, this.height) * (0.34 + strength * 0.18),
      alpha: Math.min(0.45, 0.24 * strength),
      speed: 145 + strength * 55,
      gold: true
    });
    if (strength >= 1.2 && !this.reducedMotion && this.atmosphere !== 'embers') {
      for (let i = 0; i < 9; i += 1) this._spawnPetal(true);
    }
  }

  triggerLampSpark(x, y) {
    this.ripples.push({
      x,
      y,
      r: 8,
      maxR: 92,
      alpha: 0.34,
      speed: 120,
      gold: true
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.elapsed += dt;
      this._update(dt);
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  _update(dt) {
    if (!this.reducedMotion) {
      this.curPx += (this.targetPx - this.curPx) * Math.min(1, dt * 3.2);
      this.curPy += (this.targetPy - this.curPy) * Math.min(1, dt * 3.2);
      this.stageEl.style.setProperty('--px', `${this.curPx.toFixed(2)}px`);
      this.stageEl.style.setProperty('--py', `${this.curPy.toFixed(2)}px`);
    }

    // Update dust motes / rising embers / moonlit pearl dust
    const emberBoost = this.atmosphere === 'embers' ? 1.45 : (this.atmosphere === 'moonlight' ? 0.85 : 1);
    for (let i = 0; i < this.motes.length; i += 1) {
      const m = this.motes[i];
      if (!this.reducedMotion) {
        m.y += m.vy * emberBoost * dt;
        m.x += (m.vx + Math.sin(this.elapsed * 0.72 + m.phase) * 6.0) * dt;
        if (m.y < -20 || m.x < -30 || m.x > this.width + 30) {
          this.motes[i] = this._makeMote();
        }
      }
    }

    // Spawn occasional lotus petals (in lotus & moonlight atmospheres)
    if (!this.reducedMotion && this.atmosphere !== 'embers') {
      const targetPetals = this.lighting === 'morning' ? 12 : (this.atmosphere === 'moonlight' ? 5 : 3);
      if (this.petals.length < targetPetals && Math.random() < dt * (this.lighting === 'morning' ? 1.1 : 0.3)) {
        this._spawnPetal(true);
      }
    }
    for (let i = this.petals.length - 1; i >= 0; i -= 1) {
      const p = this.petals[i];
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin(this.elapsed * 0.9 + p.swayPhase) * p.swayAmp * 0.45) * dt;
      p.rot += p.vrot * dt;
      if (p.y > this.height + 30) this.petals.splice(i, 1);
    }

    // Emit realistic curling incense smoke from active incense tips
    const emitters = typeof this.getIncenseEmitters === 'function' ? this.getIncenseEmitters() : [];
    if (emitters.length > 0 && !this.reducedMotion) {
      this.smokeAccumulator += dt;
      const interval = 0.048;
      while (this.smokeAccumulator >= interval) {
        this.smokeAccumulator -= interval;
        for (const em of emitters) {
          if (this.smoke.length < 280) {
            this.smoke.push({
              x: em.x + (Math.random() - 0.5) * 1.4,
              y: em.y - 1,
              age: 0,
              life: 4.8 + Math.random() * 2.8,
              size0: 5 + Math.random() * 3,
              size1: 38 + Math.random() * 32,
              vy: -(30 + Math.random() * 14),
              drift: (Math.random() - 0.46) * 9,
              seed: Math.random() * Math.PI * 2,
              tint: em.tint || '228, 226, 220'
            });
          }
        }
      }
    }

    for (let i = this.smoke.length - 1; i >= 0; i -= 1) {
      const s = this.smoke[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.smoke.splice(i, 1);
        continue;
      }
      const t = s.age / s.life;
      const curlStrength = Math.pow(t, 1.35) * 19;
      const curl = Math.sin(this.elapsed * 1.35 + s.seed - t * 4.8) * curlStrength
        + Math.cos(this.elapsed * 0.6 + s.seed * 1.7) * (curlStrength * 0.35);
      s.y += s.vy * (1 - t * 0.36) * dt;
      s.x += (s.drift * t + curl) * dt;
    }

    // Update blessing ripples
    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const rp = this.ripples[i];
      rp.r += rp.speed * dt;
      if (rp.r >= rp.maxR) this.ripples.splice(i, 1);
    }
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Subtle diagonal volumetric god rays from upper right
    this._drawGodRays(ctx);

    // 2. Incense smoke plumes
    for (let i = 0; i < this.smoke.length; i += 1) {
      const s = this.smoke[i];
      const t = s.age / s.life;
      const fadeIn = Math.min(1, t / 0.08);
      const fadeOut = Math.pow(1 - t, 1.65);
      const alpha = fadeIn * fadeOut * (this.lighting === 'morning' ? 0.34 : 0.42);
      if (alpha < 0.008) continue;
      const size = s.size0 + (s.size1 - s.size0) * Math.pow(t, 0.85);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(this._getSmokeSprite(s.tint), s.x - size * 0.5, s.y - size * 0.5, size, size);
      ctx.restore();
    }

    // 3. Drifting lotus petals
    for (let i = 0; i < this.petals.length; i += 1) {
      const p = this.petals[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, 0.52);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.customColor || (this.atmosphere === 'moonlight'
        ? '#faf9f5'
        : (p.pink ? '#f5d7dc' : '#f8f5ec'));
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.quadraticCurveTo(p.size * 0.9, 0, 0, p.size);
      ctx.quadraticCurveTo(-p.size * 0.9, 0, 0, -p.size);
      ctx.fill();
      ctx.restore();
    }

    // 4. Warm golden dust motes / ember sparks / moonlit pearl dust
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.motes.length; i += 1) {
      const m = this.motes[i];
      const twinkle = 0.55 + 0.45 * Math.sin(this.elapsed * m.twinkleSpeed + m.phase);
      const a = m.alpha * twinkle * (this.lighting === 'morning' ? 0.95 : 0.86);
      if (this.atmosphere === 'embers') {
        ctx.fillStyle = m.warm
          ? `rgba(255, 196, 108, ${a.toFixed(3)})`
          : `rgba(255, 118, 52, ${(a * 0.92).toFixed(3)})`;
      } else if (this.atmosphere === 'moonlight') {
        ctx.fillStyle = m.warm
          ? `rgba(246, 240, 224, ${a.toFixed(3)})`
          : `rgba(186, 218, 242, ${(a * 0.88).toFixed(3)})`;
      } else {
        ctx.fillStyle = m.warm
          ? `rgba(246, 218, 152, ${a.toFixed(3)})`
          : `rgba(182, 232, 210, ${(a * 0.8).toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Ritual blessing ripples
    for (let i = 0; i < this.ripples.length; i += 1) {
      const rp = this.ripples[i];
      const t = rp.r / rp.maxR;
      const a = rp.alpha * Math.pow(1 - t, 1.5);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = this.atmosphere === 'embers'
        ? `rgba(255, 188, 96, ${a.toFixed(3)})`
        : (this.atmosphere === 'moonlight'
          ? `rgba(226, 238, 248, ${a.toFixed(3)})`
          : `rgba(240, 213, 156, ${a.toFixed(3)})`);
      ctx.lineWidth = Math.max(1, 2.5 * (1 - t));
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawGodRays(ctx) {
    const pulse = 0.82 + 0.18 * Math.sin(this.elapsed * 0.42);
    const baseAlpha = (this.lighting === 'morning' ? 0.088 : 0.058) * pulse;
    const color = this.atmosphere === 'embers'
      ? (this.lighting === 'morning' ? '255, 224, 160' : '255, 178, 92')
      : (this.atmosphere === 'moonlight'
        ? (this.lighting === 'morning' ? '255, 250, 236' : '226, 236, 248')
        : (this.lighting === 'morning' ? '255, 248, 224' : '244, 206, 132'));

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rays = [
      { ox: this.width * 0.92, oy: -40, w1: 40, w2: 260, tx: this.width * 0.44, ty: this.height * 0.82, mul: 1.0 },
      { ox: this.width * 1.02, oy: this.height * 0.1, w1: 55, w2: 310, tx: this.width * 0.56, ty: this.height * 0.96, mul: 0.72 }
    ];
    for (const r of rays) {
      const grad = ctx.createLinearGradient(r.ox, r.oy, r.tx, r.ty);
      grad.addColorStop(0, `rgba(${color}, ${(baseAlpha * r.mul).toFixed(4)})`);
      grad.addColorStop(0.55, `rgba(${color}, ${(baseAlpha * r.mul * 0.35).toFixed(4)})`);
      grad.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(r.ox - r.w1 * 0.5, r.oy);
      ctx.lineTo(r.ox + r.w1 * 0.5, r.oy);
      ctx.lineTo(r.tx + r.w2 * 0.5, r.ty);
      ctx.lineTo(r.tx - r.w2 * 0.5, r.ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
