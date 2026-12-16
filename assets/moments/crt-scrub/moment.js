/*
  crt-scrub - the opening. First screen: the name beside the assembled CRT.
  Scrolling lifts that copy, glides the monitor to the middle, grows it, and opens
  the case. Facts already written on the page then appear around it.
  96 webp frames sampled across the 10s transition. The flat background is
  transparent so the page night (#07080f) shows through.
  Reduced motion, save-data, and no script: the assembled frame stays beside the
  copy, one screen, and the notes stay hidden.
  Runs on a phone (export phone): one decoded frame on the canvas at a time.
*/
export const phone = true;

const COUNT = 96;
const BASE = new URL('../../crt/', import.meta.url);
/* the machine's box inside the 16:9 frame, so the stage shows the object rather than the render's empty margin */
const SUB = { x0: 0.145, y0: 0.04, x1: 0.805, y1: 0.975 };
const saveData = () => !!(navigator.connection && navigator.connection.saveData);

export default function (root, opts, lib) {
  const html = document.documentElement;
  const stage = root.querySelector('.crt__stage');
  const still = root.querySelector('.crt__still');
  if (!stage || !still) { html.classList.remove('crt-scrub'); return {}; }

  const canvas = document.createElement('canvas');
  canvas.className = 'crt__view';
  canvas.setAttribute('aria-hidden', 'true');
  stage.insertBefore(canvas, still);
  const ctx = canvas.getContext('2d');
  if (!ctx) { html.classList.remove('crt-scrub'); canvas.remove(); return {}; }

  const quiet = lib.reduced() || saveData();
  if (quiet) html.classList.remove('crt-scrub');
  else root.classList.add('is-live');

  const frames = new Array(COUNT);
  const pending = new Set();
  const failed = new Set();
  const pin = root.querySelector('.hero__pin');
  const slot = root.querySelector('.crt__slot');
  const text = root.querySelector('.hero-text');
  const notesRoot = root.querySelector('.crt__notes');
  const notes = notesRoot ? [...notesRoot.children].filter(el => !el.classList.contains('crt__hole')) : [];
  const hole = root.querySelector('.crt__hole');
  const phoneQ = matchMedia('(max-width: 959px)');
  const smooth = lib.ease.smooth;

  let dead = false;
  let want = 0;
  let lastP = 0;
  let lastOpen = 0;
  let bw = 0, bh = 0;

  const url = i => new URL('f' + String(i).padStart(3, '0') + '.webp', BASE).href;

  function size() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (w === bw && h === bh) return true;
    bw = w; bh = h;
    canvas.width = w; canvas.height = h;
    return true;
  }

  function blit(im, fill) {
    const w = canvas.width, h = canvas.height;
    if (!w || !h || !im.naturalWidth) return;
    const ir = im.naturalWidth / im.naturalHeight;
    const cr = w / h;
    let dw = cr > ir ? h * ir : w;
    let dh = cr > ir ? h : w / ir;
    const sw = dw * (SUB.x1 - SUB.x0);
    const sh = dh * (SUB.y1 - SUB.y0);
    const pad = 0.05;
    const z = Math.min((w * (1 - pad * 2)) / sw, (h * (1 - pad * 2)) / sh);
    dw *= z; dh *= z;
    const subCx = ((SUB.x0 + SUB.x1) / 2 - 0.5) * dw;
    const subCy = ((SUB.y0 + SUB.y1) / 2 - 0.5) * dh;
    if (fill) { ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#07080f'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(im, (w - dw) / 2 - subCx, (h - dh) / 2 - subCy, dw, dh);
  }

  function show(p) {
    if (!size()) return;
    const x = Math.min(COUNT - 1, Math.max(0, p * (COUNT - 1)));
    const i0 = Math.floor(x);
    const i1 = Math.min(COUNT - 1, i0 + 1);
    const f = x - i0;
    const a = frames[i0], b = frames[i1];
    if (a && b && i0 !== i1 && f > 0) {
      blit(a, true);
      ctx.globalAlpha = f;
      blit(b, false);
      ctx.globalAlpha = 1;
    } else if (a || b) {
      blit(a || b, true);
    } else return;
    still.style.visibility = 'hidden';
  }

  function nextIndex() {
    if (quiet) return (!frames[0] && !pending.has(0) && !failed.has(0)) ? 0 : -1;
    if (!frames[want] && !pending.has(want) && !failed.has(want)) return want;
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < COUNT; i += step) {
        if (!frames[i] && !pending.has(i) && !failed.has(i)) return i;
      }
    }
    return -1;
  }

  function pump() {
    const cap = quiet ? 1 : 4;
    while (pending.size < cap) {
      const index = nextIndex();
      if (index < 0) return;
      pending.add(index);
      const im = new Image();
      im.decoding = 'async';
      im.src = url(index);
      im.decode().then(() => {
        pending.delete(index);
        if (dead) return;
        frames[index] = im;
        show(lastOpen);
        pump();
      }, () => {
        pending.delete(index);
        failed.add(index);
        if (!dead) pump();
      });
    }
  }

  if (still.complete && still.naturalWidth) frames[0] = still;
  else still.addEventListener('load', () => { if (!dead) { frames[0] = still; show(lastOpen); } }, { once: true });

  function place(p) {
    lastP = p;
    const intro = 1 - smooth(0.02, 0.20, p);
    const focus = smooth(0.12, 0.46, p);
    const open = smooth(0.34, 0.84, p);
    const revealed = smooth(0.52, 0.74, p);
    lastOpen = open;
    want = Math.round(Math.min(COUNT - 1, Math.max(0, open * (COUNT - 1))));

    if (pin && slot) {
      const pr = pin.getBoundingClientRect();
      const sr = slot.getBoundingClientRect();
      const phone = phoneQ.matches;
      const hr = !phone && hole ? hole.getBoundingClientRect() : null;
      let tx, ty, tw, th;
      if (hr && hr.width > 80 && hr.height > 140) {
        tx = hr.left; ty = hr.top; tw = hr.width; th = hr.height;
      } else {
        tw = Math.min(pr.width - 12, 520);
        th = Math.max(170, Math.min(pr.height * 0.32, 260));
        tx = pr.left + (pr.width - tw) / 2;
        ty = pr.top + 52;
      }
      const x = sr.left + (tx - sr.left) * focus;
      const y = sr.top + (ty - sr.top) * focus;
      stage.style.left = (x - pr.left) + 'px';
      stage.style.top = (y - pr.top) + 'px';
      stage.style.width = (sr.width + (tw - sr.width) * focus) + 'px';
      stage.style.height = (sr.height + (th - sr.height) * focus) + 'px';
    }

    if (text) {
      if (p > 0.012) {
        text.style.opacity = intro.toFixed(3);
        text.style.transform = 'translateY(' + ((1 - intro) * -48).toFixed(1) + 'px)';
        text.inert = intro < 0.2;
      } else {
        text.style.opacity = '';
        text.style.transform = '';
        text.inert = false;
      }
    }

    notes.forEach((el, i) => {
      const t = smooth(i * 0.12, 0.55 + i * 0.1, revealed);
      el.style.opacity = t.toFixed(3);
      el.style.transform = 'translateY(' + ((1 - t) * 14).toFixed(1) + 'px)';
    });
    if (notesRoot) {
      const on = revealed > 0.08;
      notesRoot.classList.toggle('is-on', on);
      notesRoot.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    show(open);
    pump();
  }

  function onResize() { bw = 0; if (root.classList.contains('is-live')) place(lastP); else show(0); }
  addEventListener('resize', onResize);

  let scrub = null;
  let giveUp = 0;
  if (!quiet) {
    root.classList.add('is-live');
    if (pin && stage.parentElement !== pin) pin.appendChild(stage);
    place(0);
    scrub = lib.scrub(root, place, { mode: 'hold', margin: '100% 0px' });
    const collapse = () => {
      html.classList.remove('crt-scrub');
      root.classList.remove('is-live');
      still.style.visibility = '';
      if (slot && stage.parentElement !== slot) slot.appendChild(stage);
      stage.style.left = stage.style.top = stage.style.width = stage.style.height = '';
      if (text) { text.style.opacity = ''; text.style.transform = ''; text.inert = false; }
    };
    const watch = () => {
      giveUp = setTimeout(() => {
        if (dead || frames.filter(Boolean).length >= 2) return;
        if (pending.size) { watch(); return; }
        collapse();
      }, 12000);
    };
    watch();
  } else if (frames[0]) show(0);

  pump();

  return {
    destroy() {
      dead = true;
      clearTimeout(giveUp);
      removeEventListener('resize', onResize);
      scrub?.destroy();
      canvas.remove();
      still.style.visibility = '';
      if (slot && stage.parentElement !== slot) slot.appendChild(stage);
      stage.style.left = stage.style.top = stage.style.width = stage.style.height = '';
      if (text) { text.style.opacity = ''; text.style.transform = ''; text.inert = false; }
      root.classList.remove('is-live');
    },
  };
}
