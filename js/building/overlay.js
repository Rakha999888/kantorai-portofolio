// Label HTML di atas kanvas WebGL: name tag, speech bubble, progress bar, dan indikator mengetik.
// Tanpa dependensi. Hanya properti DOM yang berubah yang disentuh.

const CSS = `
.ov-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;
  font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.ov-item{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:5px;
  transform-origin:50% 100%;will-change:transform;pointer-events:none}

.ov-name{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:160px;height:22px;
  padding:0 9px 0 7px;border-radius:999px;background:rgba(20,22,26,.85);border:1px solid rgba(255,255,255,.1);
  box-shadow:0 2px 8px rgba(0,0,0,.28);color:#fff;font-size:11px;font-weight:600;line-height:1;white-space:nowrap;
  transition:border-color .15s ease,box-shadow .15s ease}
.ov-dot{flex:0 0 7px;width:7px;height:7px;border-radius:50%;background:var(--c,#e8832a)}
.ov-nt{overflow:hidden;text-overflow:ellipsis;min-width:0}
.ov-sel .ov-name{border-color:var(--c,#e8832a);
  box-shadow:0 0 12px -1px var(--c,#e8832a),0 2px 8px rgba(0,0,0,.28)}

.ov-prog{box-sizing:border-box;width:44px;height:5px;border-radius:3px;background:#2a2e35;
  border:1px solid rgba(255,255,255,.08);box-shadow:0 1px 3px rgba(0,0,0,.3);overflow:hidden}
.ov-fill{height:100%;width:0;border-radius:3px;background:var(--c,#e8832a)}

.ov-bubble{position:relative;box-sizing:border-box;max-width:200px;padding:6px 10px;border-radius:10px;
  background:#fff;color:#1f2328;font-size:12px;line-height:16px;
  box-shadow:0 6px 18px rgba(20,22,26,.22),0 1px 3px rgba(20,22,26,.14)}
.ov-bt{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ov-bubble::after,.ov-typing::after{content:"";position:absolute;left:50%;bottom:-5px;width:10px;height:10px;
  margin-left:-5px;transform:rotate(45deg)}
.ov-bubble::after{background:#fff}
.ov-typing::after{background:#1d2026}
.ov-pop{animation:ov-pop .22s cubic-bezier(.2,.9,.3,1.2) both}
@keyframes ov-pop{from{opacity:0;transform:translateY(4px) scale(.9)}to{opacity:1;transform:none}}

.ov-typing{position:relative;box-sizing:border-box;display:flex;align-items:center;gap:4px;height:24px;
  padding:0 10px;border-radius:12px;background:#1d2026;box-shadow:0 4px 12px rgba(20,22,26,.25)}
.ov-typing i{display:block;width:5px;height:5px;border-radius:50%;background:#fff;opacity:.3;
  animation:ov-dot 1.2s infinite ease-in-out both}
.ov-typing i:nth-child(2){animation-delay:.15s}
.ov-typing i:nth-child(3){animation-delay:.3s}
@keyframes ov-dot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}

@media (prefers-reduced-motion:reduce){
  .ov-pop,.ov-typing i{animation:none}
}
`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Overlay {
  constructor(containerEl) {
    if (!containerEl) throw new Error('Overlay: containerEl wajib diisi');
    this.container = containerEl;
    if (getComputedStyle(containerEl).position === 'static') {
      containerEl.style.position = 'relative';
    }
    if (!document.getElementById('overlay-css')) {
      const style = document.createElement('style');
      style.id = 'overlay-css';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    this.layer = document.createElement('div');
    this.layer.className = 'ov-layer';
    containerEl.appendChild(this.layer);
    this.items = new Map();
  }

  // Tampilkan elemen hanya jika diminta visible DAN sudah punya posisi.
  _sync(s) {
    const on = s.visible && s.placed;
    if (on !== s.shown) {
      s.shown = on;
      s.el.style.display = on ? '' : 'none';
    }
  }

  add(id, { name = '', color = '#e8832a' } = {}) {
    this.remove(id);

    const el = document.createElement('div');
    el.className = 'ov-item';
    el.style.setProperty('--c', color);
    el.style.display = 'none';

    const bubble = document.createElement('div');
    bubble.className = 'ov-bubble';
    bubble.style.display = 'none';
    const bt = document.createElement('span');
    bt.className = 'ov-bt';
    bubble.appendChild(bt);

    const typing = document.createElement('div');
    typing.className = 'ov-typing';
    typing.style.display = 'none';
    for (let i = 0; i < 3; i++) typing.appendChild(document.createElement('i'));

    const prog = document.createElement('div');
    prog.className = 'ov-prog';
    prog.style.display = 'none';
    const fill = document.createElement('div');
    fill.className = 'ov-fill';
    prog.appendChild(fill);

    const pill = document.createElement('div');
    pill.className = 'ov-name';
    const dot = document.createElement('span');
    dot.className = 'ov-dot';
    const nt = document.createElement('span');
    nt.className = 'ov-nt';
    nt.textContent = String(name);
    pill.append(dot, nt);

    // Urutan DOM dari atas ke bawah: bubble / typing, progress, name pill.
    el.append(bubble, typing, prog, pill);
    this.layer.appendChild(el);

    this.items.set(id, {
      el, bubble, bt, typing, prog, fill, pill,
      x: NaN, y: NaN, scale: 1, placed: false,
      visible: true, shown: false,
      bubbleText: null, working: false, typingOn: false,
      progress: null, selected: false, z: null,
    });
  }

  update(id, o = {}) {
    const s = this.items.get(id);
    if (!s) return;

    // Posisi dan skala: satu properti transform, hanya ditulis saat berubah.
    if (o.x !== undefined || o.y !== undefined || o.scale !== undefined) {
      const x = o.x !== undefined ? Number(o.x) : s.x;
      const y = o.y !== undefined ? Number(o.y) : s.y;
      const sc = o.scale !== undefined ? clamp(Number(o.scale) || 1, 0.6, 1.2) : s.scale;
      const moved = x !== s.x || y !== s.y || sc !== s.scale;
      s.x = x;
      s.y = y;
      s.scale = sc;
      if (Number.isFinite(x) && Number.isFinite(y) && (moved || !s.placed)) {
        s.el.style.transform =
          `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%) scale(${sc})`;
        s.placed = true;
      }
    }

    if (o.visible !== undefined) s.visible = !!o.visible;
    this._sync(s);

    // Bubble: hanya saat teks berubah, animasi pop-in diulang.
    if (o.bubble !== undefined) {
      const text = o.bubble == null || o.bubble === '' ? null : String(o.bubble);
      if (text !== s.bubbleText) {
        s.bubbleText = text;
        s.bubble.classList.remove('ov-pop');
        if (text === null) {
          s.bubble.style.display = 'none';
        } else {
          s.bt.textContent = text;
          s.bubble.style.display = '';
          void s.bubble.offsetWidth; // reflow agar animasi jalan ulang
          s.bubble.classList.add('ov-pop');
        }
      }
    }

    // Titik tiga: tampil saat working dan tidak ada bubble.
    if (o.working !== undefined) s.working = !!o.working;
    const typ = s.working && s.bubbleText === null;
    if (typ !== s.typingOn) {
      s.typingOn = typ;
      s.typing.style.display = typ ? '' : 'none';
    }

    // Progress bar: null menyembunyikan, 0..1 menampilkan.
    if (o.progress !== undefined) {
      const raw = o.progress == null ? NaN : Number(o.progress);
      const p = Number.isFinite(raw) ? clamp(raw, 0, 1) : null;
      if (p !== s.progress) {
        s.progress = p;
        if (p === null) {
          s.prog.style.display = 'none';
        } else {
          s.prog.style.display = '';
          s.fill.style.width = (p * 100).toFixed(1) + '%';
        }
      }
    }

    if (o.selected !== undefined) {
      const sel = !!o.selected;
      if (sel !== s.selected) {
        s.selected = sel;
        s.el.classList.toggle('ov-sel', sel);
      }
    }
  }

  setZ(id, z) {
    const s = this.items.get(id);
    if (!s || z === s.z) return;
    s.z = z;
    s.el.style.zIndex = String(z);
  }

  remove(id) {
    const s = this.items.get(id);
    if (!s) return;
    s.el.remove();
    this.items.delete(id);
  }

  destroy() {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.layer.remove();
  }
}
