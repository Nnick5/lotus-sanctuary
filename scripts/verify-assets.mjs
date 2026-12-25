import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let errors = 0;

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  errors += 1;
}

function readJson(rel) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing file: ${rel}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (e) {
    fail(`Invalid JSON in ${rel}: ${e.message}`);
    return null;
  }
}

function checkAsset(rel, context) {
  if (!rel) {
    fail(`Empty asset path in ${context}`);
    return;
  }
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing asset (${context}): ${rel}`);
  } else {
    const stat = fs.statSync(full);
    if (stat.size < 200) fail(`Suspiciously small asset (${context}): ${rel} (${stat.size} B)`);
  }
}

// 1. Validate temples.json
const temples = readJson('data/temples.json');
if (temples) {
  if (!Array.isArray(temples.temples) || temples.temples.length === 0) {
    fail('temples.json must contain a non-empty temples array');
  } else {
    const ids = new Set();
    let openCount = 0;
    for (const t of temples.temples) {
      if (ids.has(t.id)) fail(`Duplicate temple id: ${t.id}`);
      ids.add(t.id);
      if (t.status === 'open') {
        openCount += 1;
        checkAsset(t.images?.thumb, `${t.id}.thumb`);
        checkAsset(t.images?.night?.desktop, `${t.id}.night.desktop`);
        checkAsset(t.images?.night?.mobile, `${t.id}.night.mobile`);
        checkAsset(t.images?.morning?.desktop, `${t.id}.morning.desktop`);
        checkAsset(t.images?.morning?.mobile, `${t.id}.morning.mobile`);
        checkAsset(t.images?.censer, `${t.id}.censer`);
        checkAsset(t.images?.mandala, `${t.id}.mandala`);
        if (!Array.isArray(t.incenseTypes) || t.incenseTypes.length === 0) {
          fail(`${t.id} missing incenseTypes`);
        }
        if (!t.mantra?.zh || !t.mantra?.sanskrit) {
          fail(`${t.id} missing mantra text`);
        }
        // Validate referenced lots file
        const lots = readJson(t.lotsFile);
        if (lots) {
          if (!Array.isArray(lots.lots) || lots.lots.length !== lots.total) {
            fail(`${t.lotsFile}: lots.length (${lots.lots?.length}) !== total (${lots.total})`);
          }
          const lotIds = new Set();
          const rankCounts = {};
          const reqAspects = ['career', 'wealth', 'health', 'love', 'home', 'travel'];
          for (const l of lots.lots || []) {
            if (lotIds.has(l.id)) fail(`${t.lotsFile}: duplicate lot id ${l.id}`);
            lotIds.add(l.id);
            if (!l.label || !l.rank || !l.title) fail(`${t.lotsFile}: lot ${l.id} missing metadata`);
            if (!Array.isArray(l.poem) || l.poem.length !== 4) fail(`${t.lotsFile}: lot ${l.id} poem must have 4 lines`);
            if (!l.summary || !(l.deityMessage || l.taraMessage) || !l.dailyAction) fail(`${t.lotsFile}: lot ${l.id} missing interpretation fields`);
            for (const a of reqAspects) {
              if (!l.aspects?.[a]) fail(`${t.lotsFile}: lot ${l.id} missing aspect ${a}`);
            }
            rankCounts[l.rank] = (rankCounts[l.rank] || 0) + 1;
          }
          console.log(`Lots verified (${t.lotsFile}): ${lots.lots?.length} lots`, rankCounts);
        }
      }
    }
    if (openCount === 0) fail('At least one temple must have status "open"');
  }
}

// 2. Validate tracks.json
const tracks = readJson('data/tracks.json');
if (tracks) {
  if (!Array.isArray(tracks.tracks) || tracks.tracks.length === 0) {
    fail('tracks.json must contain at least one track');
  }
  const tids = new Set();
  for (const tr of tracks.tracks || []) {
    if (tids.has(tr.id)) fail(`Duplicate track id: ${tr.id}`);
    tids.add(tr.id);
    if (tr.type === 'file') checkAsset(tr.src, `track:${tr.id}`);
  }
  console.log(`Tracks verified: ${tracks.tracks?.length} built-in tracks`);
}

// 3. Validate offerings.json (flowers & sutras)
const offerings = readJson('data/offerings.json');
if (offerings) {
  if (!Array.isArray(offerings.flowers) || offerings.flowers.length === 0) {
    fail('offerings.json must contain flowers');
  }
  for (const fl of offerings.flowers || []) {
    if (!fl.id || !fl.name || !fl.blessing) fail(`Invalid flower entry: ${fl.id}`);
    checkAsset(fl.image, `flower:${fl.id}`);
  }
  if (!Array.isArray(offerings.books) || offerings.books.length === 0) {
    fail('offerings.json must contain books');
  }
  for (const bk of offerings.books || []) {
    if (!bk.id || !bk.name || !bk.shortName || !Array.isArray(bk.excerpt) || bk.excerpt.length === 0) {
      fail(`Invalid book entry: ${bk.id}`);
    }
    checkAsset(bk.image, `book:${bk.id}`);
  }
  console.log(`Offerings verified: ${offerings.flowers?.length} flowers, ${offerings.books?.length} sutras`);
}

// 4. Validate static UI & PWA manifest assets
checkAsset('assets/ui/lot-cylinder.png', 'ui.lot-cylinder');
checkAsset('assets/ui/icon-180.png', 'pwa.icon-180');
checkAsset('assets/ui/icon-192.png', 'pwa.icon-192');
checkAsset('assets/ui/icon-512.png', 'pwa.icon-512');
checkAsset('assets/ui/icon-maskable-512.png', 'pwa.icon-maskable-512');
checkAsset('sw.js', 'pwa.service-worker');
checkAsset('design-system/lotus-sanctuary/tokens.css', 'design-system.tokens');
checkAsset('index.html', 'entry.html');

const manifest = readJson('manifest.webmanifest');
if (manifest) {
  if (!manifest.name || !manifest.short_name || !Array.isArray(manifest.icons) || manifest.icons.length < 3) {
    fail('manifest.webmanifest missing required PWA fields or icons');
  } else {
    for (const ic of manifest.icons) checkAsset(ic.src, `manifest.icon:${ic.sizes}`);
    console.log(`PWA manifest verified: ${manifest.icons.length} icons, ${manifest.shortcuts?.length || 0} shortcuts`);
  }
}

if (errors > 0) {
  console.error(`\nVerification FAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nAll Lotus Sanctuary data & visual assets verified successfully.');
