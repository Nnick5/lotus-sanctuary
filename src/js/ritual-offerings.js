import {
  calculateOfferingRemaining,
  formatOfferingDuration
} from './ritual-core.js';

export class OfferingsRitual {
  constructor(app) {
    this.app = app;
    this.selectedFlowerId = null;
    this.selectedBookId = null;

    this.flowerSlotEl = document.getElementById('altar-flower-slot');
    this.bookSlotEl = document.getElementById('altar-book-slot');
    this.flowerOptionsEl = document.getElementById('flower-options');
    this.bookOptionsEl = document.getElementById('book-options');
    this.flowerWishEl = document.getElementById('flower-wish');
    this.bookWishEl = document.getElementById('book-wish');
    this.flowerStatusNote = document.getElementById('flower-active-note');
    this.bookStatusNote = document.getElementById('book-active-note');
    this.bookPreviewEl = document.getElementById('book-excerpt-preview');
    this.bookReadContainer = document.getElementById('book-read-container');

    this.dockFlowerBtn = document.getElementById('dock-flower');
    this.dockBookBtn = document.getElementById('dock-book');

    document.getElementById('btn-confirm-flower').addEventListener('click', () => this.offerFlower());
    document.getElementById('btn-confirm-book').addEventListener('click', () => this.offerBook());
    document.getElementById('btn-switch-book-from-read').addEventListener('click', () => this.openBookModal());

    this.flowerSlotEl.addEventListener('click', () => this.openFlowerModal());
    this.bookSlotEl.addEventListener('click', () => this.openBookReader());
  }

  _defaultFlowerForTemple(templeId) {
    if (templeId === 'mahakala') return 'crimson-lotus';
    return 'white-lotus';
  }

  _defaultBookForTemple(templeId) {
    const books = this.app.offeringsData?.books || [];
    const rec = books.find((b) => Array.isArray(b.recommendedFor) && b.recommendedFor.includes(templeId));
    return rec?.id || books[0]?.id || null;
  }

  openFlowerModal() {
    const cur = this.app.state.activeFlowers[this.app.currentTemple.id];
    const rem = calculateOfferingRemaining(cur, Date.now());
    this.selectedFlowerId = (rem.active && cur?.id) || this._defaultFlowerForTemple(this.app.currentTemple.id);

    if (rem.active && cur) {
      this.flowerStatusNote.textContent = `当前正在供奉「${cur.name}」· 保鲜余 ${formatOfferingDuration(rem.remainingMs)}${cur.wish ? ` · 愿：${cur.wish}` : ''}`;
      this.flowerStatusNote.style.display = 'block';
    } else {
      this.flowerStatusNote.style.display = 'none';
    }

    this._renderFlowerOptions();
    this.app.openModal('modal-flower');
  }

  _renderFlowerOptions() {
    const flowers = this.app.offeringsData?.flowers || [];
    this.flowerOptionsEl.innerHTML = flowers.map((f) => {
      const sel = f.id === this.selectedFlowerId;
      return `
        <button type="button" class="offering-card ${sel ? 'is-selected' : ''}" role="radio" aria-checked="${sel}" data-flower-id="${f.id}">
          <div class="offering-card-art">
            <img src="${f.image}" alt="${this._escape(f.name)}">
          </div>
          <div class="offering-card-name">${this._escape(f.name)}</div>
          <div class="offering-card-tag">${this._escape(f.tag)}</div>
        </button>
      `;
    }).join('');

    this.flowerOptionsEl.querySelectorAll('[data-flower-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedFlowerId = btn.dataset.flowerId;
        this._renderFlowerOptions();
      });
    });
  }

  offerFlower() {
    const flowers = this.app.offeringsData?.flowers || [];
    const flower = flowers.find((f) => f.id === this.selectedFlowerId) || flowers[0];
    if (!flower) return;

    const temple = this.app.currentTemple;
    const wish = this.flowerWishEl.value.trim();
    const now = Date.now();
    const entry = {
      id: flower.id,
      name: flower.name,
      image: flower.image,
      petalColor: flower.petalColor,
      wish,
      offeredAt: now,
      durationMs: (flower.durationHours || 24) * 60 * 60 * 1000
    };

    this.app.state.activeFlowers[temple.id] = entry;
    this.app.state.totals.flowersOffered = (this.app.state.totals.flowersOffered || 0) + 1;
    this.app.state.ledger.incense.unshift({
      kind: 'flower',
      templeName: temple.name,
      title: `敬献供花 · ${flower.name}`,
      wish: wish || '以净花供佛，愿清净庄严、善缘常伴',
      at: now
    });
    this.app.state.ledger.incense = this.app.state.ledger.incense.slice(0, 60);
    this.app.persist();

    this.flowerWishEl.value = '';
    this.app.closeAllModals();

    this.syncAltarOfferings(true, false);
    this.app.audio.playFlowerChime();
    this.app.stage?.triggerFlowerOffering(flower.petalColor);
    this.app.pulseHalo(1.15);
    this.app.showToast(flower.blessing, 4000);
  }

  openBookModal() {
    const books = this.app.offeringsData?.books || [];
    const tid = this.app.currentTemple.id;
    const cur = this.app.state.activeBooks[tid];
    const rem = calculateOfferingRemaining(cur, Date.now());
    this.selectedBookId = (rem.active && cur?.id) || this._defaultBookForTemple(tid);

    if (rem.active && cur) {
      this.bookStatusNote.textContent = `供桌现已安奉${cur.name} · 余 ${formatOfferingDuration(rem.remainingMs)}${cur.wish ? ` · 回向：${cur.wish}` : ''}`;
      this.bookStatusNote.style.display = 'block';
    } else {
      this.bookStatusNote.style.display = 'none';
    }

    this._renderBookOptions();
    this.app.openModal('modal-book');
  }

  _renderBookOptions() {
    const books = this.app.offeringsData?.books || [];
    const tid = this.app.currentTemple.id;
    this.bookOptionsEl.innerHTML = books.map((b) => {
      const sel = b.id === this.selectedBookId;
      const isRec = Array.isArray(b.recommendedFor) && b.recommendedFor.includes(tid) && b.recommendedFor.length === 1;
      return `
        <button type="button" class="sutra-option ${sel ? 'is-selected' : ''}" role="radio" aria-checked="${sel}" data-book-id="${b.id}">
          <img class="sutra-option-art" src="${b.image}" alt="${this._escape(b.shortName)}">
          <div class="sutra-option-body">
            <div class="sutra-option-title">
              <span>${this._escape(b.name)}</span>
              ${isRec ? '<span class="sutra-rec-tag">本殿推荐</span>' : ''}
            </div>
            <div class="sutra-option-tag">${this._escape(b.tag)} · 供奉 ${b.durationDays || 7} 日</div>
          </div>
        </button>
      `;
    }).join('');

    const active = books.find((b) => b.id === this.selectedBookId) || books[0];
    if (active && this.bookPreviewEl) {
      this.bookPreviewEl.textContent = `经文节选：「${active.excerpt[0]}」`;
    }

    this.bookOptionsEl.querySelectorAll('[data-book-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedBookId = btn.dataset.bookId;
        this._renderBookOptions();
      });
    });
  }

  offerBook() {
    const books = this.app.offeringsData?.books || [];
    const book = books.find((b) => b.id === this.selectedBookId) || books[0];
    if (!book) return;

    const temple = this.app.currentTemple;
    const wish = this.bookWishEl.value.trim();
    const now = Date.now();
    const entry = {
      id: book.id,
      name: book.name,
      shortName: book.shortName,
      image: book.image,
      wish,
      offeredAt: now,
      durationMs: (book.durationDays || 7) * 24 * 60 * 60 * 1000
    };

    this.app.state.activeBooks[temple.id] = entry;
    this.app.state.totals.booksOffered = (this.app.state.totals.booksOffered || 0) + 1;
    this.app.state.ledger.incense.unshift({
      kind: 'book',
      templeName: temple.name,
      title: `法宝供书 · ${book.name}`,
      wish: wish || book.dedication,
      at: now
    });
    this.app.state.ledger.incense = this.app.state.ledger.incense.slice(0, 60);
    this.app.persist();

    this.bookWishEl.value = '';
    this.app.closeAllModals();

    this.syncAltarOfferings(false, true);
    this.app.audio.playSutraChime();
    this.app.pulseHalo(1.3);
    this.app.showToast(book.blessing, 4200);
  }

  openBookReader() {
    const tid = this.app.currentTemple.id;
    const cur = this.app.state.activeBooks[tid];
    const rem = calculateOfferingRemaining(cur, Date.now());
    if (!rem.active || !cur) {
      this.openBookModal();
      return;
    }

    const books = this.app.offeringsData?.books || [];
    const book = books.find((b) => b.id === cur.id) || books[0];
    if (!book) return;

    const excerptHtml = book.excerpt.map((p) => `<p class="sutra-verse">${this._escape(p)}</p>`).join('');
    const wishHtml = cur.wish
      ? `<p class="sutra-user-wish">个人回向：${this._escape(cur.wish)}</p>`
      : '';

    this.bookReadContainer.innerHTML = `
      <article class="lot-scroll">
        <div class="lot-scroll-top">
          <div class="lot-scroll-identity">
            <img class="sutra-read-thumb" src="${book.image}" alt="${this._escape(book.shortName)}">
            <div>
              <div class="lot-num-label">${this._escape(this.app.currentTemple.name)} · 法宝清供（余 ${formatOfferingDuration(rem.remainingMs)}）</div>
              <div class="lot-title-text" style="font-size:1.25rem">${this._escape(book.name)}</div>
            </div>
          </div>
          <div class="lot-seal" style="font-size:0.86rem" aria-label="法宝供养">法宝</div>
        </div>
        <div class="sutra-excerpt-box">${excerptHtml}</div>
        <div class="lot-blessing-box">
          <div>回向偈：${this._escape(book.dedication)}</div>
          ${wishHtml}
        </div>
      </article>
    `;
    this.app.openModal('modal-book-read');
  }

  syncAltarOfferings(animateFlower = false, animateBook = false) {
    const temple = this.app.currentTemple;
    if (!temple) return;
    const now = Date.now();

    // Sync Flower Slot (Left Wing)
    const fEntry = this.app.state.activeFlowers[temple.id];
    const fRem = calculateOfferingRemaining(fEntry, now);
    if (fRem.active && fEntry) {
      this.flowerSlotEl.innerHTML = `<img src="${fEntry.image}" alt="${this._escape(fEntry.name)}">`;
      this.flowerSlotEl.classList.add('is-present');
      this.flowerSlotEl.classList.toggle('is-entering', animateFlower);
      this.flowerSlotEl.setAttribute('aria-label', `供花：${fEntry.name}（点击更换或查看花愿）`);
      this.flowerSlotEl.title = `${fEntry.name} · 余 ${formatOfferingDuration(fRem.remainingMs)}${fEntry.wish ? ` · ${fEntry.wish}` : ''}`;
      this.dockFlowerBtn.classList.add('has-status');
      if (animateFlower) {
        window.setTimeout(() => this.flowerSlotEl.classList.remove('is-entering'), 900);
      }
    } else {
      if (fEntry) {
        delete this.app.state.activeFlowers[temple.id];
        this.app.persist();
      }
      this.flowerSlotEl.innerHTML = '';
      this.flowerSlotEl.classList.remove('is-present', 'is-entering');
      this.dockFlowerBtn.classList.remove('has-status');
    }

    // Sync Book Slot (Right Wing)
    const bEntry = this.app.state.activeBooks[temple.id];
    const bRem = calculateOfferingRemaining(bEntry, now);
    if (bRem.active && bEntry) {
      this.bookSlotEl.innerHTML = `<img src="${bEntry.image}" alt="${this._escape(bEntry.name)}">`;
      this.bookSlotEl.classList.add('is-present');
      this.bookSlotEl.classList.toggle('is-entering', animateBook);
      this.bookSlotEl.setAttribute('aria-label', `供书：${bEntry.name}（点击展阅经文）`);
      this.bookSlotEl.title = `${bEntry.name} · 点击展阅经文`;
      this.dockBookBtn.classList.add('has-status');
      if (animateBook) {
        window.setTimeout(() => this.bookSlotEl.classList.remove('is-entering'), 900);
      }
    } else {
      if (bEntry) {
        delete this.app.state.activeBooks[temple.id];
        this.app.persist();
      }
      this.bookSlotEl.innerHTML = '';
      this.bookSlotEl.classList.remove('is-present', 'is-entering');
      this.dockBookBtn.classList.remove('has-status');
    }
  }

  _escape(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
}
