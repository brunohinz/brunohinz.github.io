/*
  crt-scrub - the CRT picture pins and opens from assembled to exploded as the page scrolls.
  96 webp frames, sampled across the 10s transition (240 source frames, 1280×720). The flat
  background is transparent: the render's black sat a step off the page night (#07080f), so
  the page colour shows through and the seam with the hero disappears.
  Reduced motion, save-data, and no script: the assembled frame stands, one screen tall.
  Runs on a phone (export phone): one decoded frame on the canvas at a time, not a filmstrip.
*/
export const phone = true;

const COUNT = 96;
const BASE = new URL('../../crt/', import.meta.url);
const saveData = () => !!(navigator.connection && navigator.connection.saveData);

export default function (root, opts, lib) {
  const html = document.documentElement;
  if (lib.reduced() || saveData()) { html.classList.remove('crt-scrub'); return {}; }

  const pin = root.querySelector('.crt__pin');
  const still = root.querySelector('.crt__still');
  const meter = root.querySelector('.crt__meter span');
  if (!pin || !still) { html.classList.remove('crt-scrub'); return {}; }

  const canvas = document.createElement('canvas');
  canvas.className = 'crt__view';
  canvas.setAttribute('aria-hidden', 'true');
  pin.insertBefore(canvas, pin.firstChild);
  const ctx = canvas.getContext('2d');
  if (!ctx) { html.classList.remove('crt-scrub'); canvas.remove(); return {}; }

  root.classList.add('is-live');
  const frames = new Array(COUNT);
  const pending = new Set();
  const failed = new Set();
  let dead = false;
  let want = 0;
  let lastP = 0;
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

  /* a portrait phone letterboxes the 16:9 frame; a slight scale keeps the whole
     object on screen and uses the empty margin in the render */
  const zoom = () => (window.innerWidth < 640 ? 1.32 : 1);

  function blit(im, fill) {
    const w = canvas.width, h = canvas.height;
    if (!w || !h || !im.naturalWidth) return;
    const ir = im.naturalWidth / im.naturalHeight;
    const cr = w / h;
    const z = zoom();
    const dw = (cr > ir ? h * ir : w) * z;
    const dh = (cr > ir ? h : w / ir) * z;
    if (fill) { ctx.fillStyle = '#07080f'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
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
    if (!frames[want] && !pending.has(want) && !failed.has(want)) return want;
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < COUNT; i += step) {
        if (!frames[i] && !pending.has(i) && !failed.has(i)) return i;
      }
    }
    return -1;
  }

  function pump() {
    while (pending.size < 4) {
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
        show(lastP);
        pump();
      }, () => {
        pending.delete(index);
        failed.add(index);
        if (!dead) pump();
      });
    }
  }

  if (still.complete && still.naturalWidth) frames[0] = still;
  else still.addEventListener('load', () => { if (!dead) { frames[0] = still; show(lastP); } }, { once: true });

  function apply(p) {
    lastP = p;
    want = Math.round(Math.min(COUNT - 1, Math.max(0, p * (COUNT - 1))));
    if (meter) meter.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    show(p);
    pump();
  }

  /* scrub stops calling once progress clamps at 0 or 1, which would leave the
     picture fixed over the next section. Placement follows every scroll. */
  function place() {
    const vh = window.innerHeight || 1;
    const rect = root.getBoundingClientRect();
    const past = rect.top <= 0 && rect.bottom < vh - 1;
    const fixed = !past && rect.top <= 1 && rect.bottom >= vh - 1;
    pin.classList.toggle('is-fixed', fixed);
    pin.classList.toggle('is-end', past);
  }
  function onResize() { bw = 0; place(); show(lastP); }
  addEventListener('scroll', place, { passive: true });
  addEventListener('resize', onResize);
  place();

  const scrub = lib.scrub(root, apply, { mode: 'hold', margin: '100% 0px' });
  pump();

  let giveUp = 0;
  const collapse = () => {
    html.classList.remove('crt-scrub');
    root.classList.remove('is-live');
    pin.classList.remove('is-fixed', 'is-end');
    still.style.visibility = '';
  };
  const watch = () => {
    giveUp = setTimeout(() => {
      if (dead || frames.filter(Boolean).length >= 2) return;
      if (pending.size) { watch(); return; }
      collapse();
    }, 12000);
  };
  watch();

  return {
    destroy() {
      dead = true;
      clearTimeout(giveUp);
      removeEventListener('scroll', place);
      removeEventListener('resize', onResize);
      scrub.destroy();
      canvas.remove();
      still.style.visibility = '';
      root.classList.remove('is-live');
      pin.classList.remove('is-fixed', 'is-end');
    },
  };
}
