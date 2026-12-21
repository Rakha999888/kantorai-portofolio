// Clock HUD widget for the isometric AI office campus.
// Plain DOM + inline SVG + injected CSS. No dependencies.
// Palette and type follow docs/style-guide-isometrik.md (sections 2, 5, 6).

const CSS = `
.ckh-root{position:absolute;left:14px;top:14px;width:360px;height:116px;box-sizing:border-box;pointer-events:none;z-index:20;font-family:"Baloo 2",Nunito,Inter,system-ui,sans-serif;font-weight:800;color:#3B2A1A;user-select:none;-webkit-user-select:none;transform-origin:0 0}
.ckh-panel{position:relative;width:100%;height:100%;box-sizing:border-box;display:flex;align-items:center;gap:14px;padding:10px 16px 10px 12px;background:#FFF8EC;border:3px solid #5B3A1E;border-radius:22px;box-shadow:0 4px 0 #5B3A1E,inset 0 -3px 0 rgba(91,58,30,0.25)}
.ckh-clock{flex:0 0 88px;width:88px;height:88px}
.ckh-clock svg{display:block;width:88px;height:88px;overflow:visible}
.ckh-info{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center}
.ckh-timerow{display:flex;align-items:baseline;gap:6px;white-space:nowrap;min-width:0}
.ckh-time{font-size:34px;line-height:34px;letter-spacing:.5px;font-variant-numeric:tabular-nums;color:#3B2A1A}
.ckh-wib{font-size:13px;line-height:16px;color:#7A5A3A}
.ckh-speed{margin-left:auto;align-self:center;background:#E8832A;color:#FFF8EC;border:2px solid #5B3A1E;border-radius:999px;font-size:12px;line-height:14px;padding:2px 7px;box-shadow:0 2px 0 #A25C1D;white-space:nowrap}
.ckh-date{margin-top:1px;font-size:12px;line-height:14px;color:#7A5A3A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ckh-agenda{font-size:14px;line-height:16px;color:#3B2A1A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ckh-pill{align-self:flex-start;max-width:100%;box-sizing:border-box;margin-top:3px;background:#5CC26B;color:#FFFFFF;border-radius:999px;padding:2px 10px;font-size:12px;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 0 #2F7A3B;box-shadow:0 2px 0 #3E9A4E}
.ckh-pill[hidden]{display:none}
@media (max-width:700px){.ckh-root{transform:scale(0.8)}}
`;

const DEG = Math.PI / 180;
const DAY_START = 5.5 * 60; // 05:30
const DAY_END = 18 * 60;    // 18:00

function ensureCss() {
  if (document.getElementById('clockhud-css')) return;
  const style = document.createElement('style');
  style.id = 'clockhud-css';
  style.textContent = CSS;
  document.head.appendChild(style);
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function buildTicks() {
  let out = '';
  for (let i = 0; i < 12; i++) {
    const a = i * 30 * DEG;
    const cardinal = i % 3 === 0;
    const r1 = cardinal ? 29.5 : 32.5;
    const r2v = 37;
    const x1 = r2(50 + r1 * Math.sin(a));
    const y1 = r2(50 - r1 * Math.cos(a));
    const x2 = r2(50 + r2v * Math.sin(a));
    const y2 = r2(50 - r2v * Math.cos(a));
    const stroke = cardinal ? '#3B2A1A' : '#8A6A4A';
    const width = cardinal ? 3.6 : 2;
    out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
  }
  return out;
}

function buildSunRays() {
  let out = '';
  for (let i = 0; i < 8; i++) {
    const a = i * 45 * DEG;
    const x1 = r2(6.8 * Math.sin(a)), y1 = r2(-6.8 * Math.cos(a));
    const x2 = r2(9.2 * Math.sin(a)), y2 = r2(-9.2 * Math.cos(a));
    out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#F5C542" stroke-width="1.7" stroke-linecap="round"/>`;
  }
  return out;
}

const MARKUP = `
<div class="ckh-panel">
  <div class="ckh-clock">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="48" fill="#5B3A1E"/>
      <circle cx="50" cy="50" r="45" fill="#E8832A"/>
      <circle cx="50" cy="50" r="40" fill="#FFFDF5"/>
      ${buildTicks()}
      <g class="ckh-sun" transform="translate(50 68)">
        ${buildSunRays()}
        <circle r="5" fill="#F5C542" stroke="#C56F24" stroke-width="1"/>
      </g>
      <g class="ckh-moon" transform="translate(50 68)" display="none">
        <circle r="5.2" fill="#8FA6D9" stroke="#5B3A1E" stroke-width="0.8"/>
        <circle cx="2.4" cy="-1.6" r="4.4" fill="#FFFDF5"/>
      </g>
      <g class="ckh-hour" transform="rotate(0 50 50)">
        <line x1="50" y1="50" x2="50" y2="28" stroke="#3B2A1A" stroke-width="5.5" stroke-linecap="round"/>
      </g>
      <g class="ckh-minute" transform="rotate(0 50 50)">
        <line x1="50" y1="50" x2="50" y2="16" stroke="#3B2A1A" stroke-width="3.4" stroke-linecap="round"/>
      </g>
      <circle cx="50" cy="50" r="4.8" fill="#E8832A" stroke="#5B3A1E" stroke-width="2"/>
    </svg>
  </div>
  <div class="ckh-info">
    <div class="ckh-timerow">
      <span class="ckh-time">00:00</span>
      <span class="ckh-wib">WIB</span>
      <span class="ckh-speed">\u00D71</span>
    </div>
    <div class="ckh-date"></div>
    <div class="ckh-agenda"></div>
    <div class="ckh-pill" hidden></div>
  </div>
</div>`;

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function fmtLeft(minsLeft) {
  const m = Math.max(0, Math.round(Number(minsLeft) || 0));
  if (m === 0) return 'sekarang';
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return mm ? `${h} j ${mm} mnt lagi` : `${h} j lagi`;
  }
  return `${m} mnt lagi`;
}

export class ClockHud {
  constructor(containerEl) {
    if (!containerEl) throw new Error('ClockHud: containerEl is required');
    ensureCss();

    this.root = document.createElement('div');
    this.root.className = 'ckh-root';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Jam kantor');
    this.root.innerHTML = MARKUP;

    const q = (sel) => this.root.querySelector(sel);
    this._hour = q('.ckh-hour');
    this._minute = q('.ckh-minute');
    this._sun = q('.ckh-sun');
    this._moon = q('.ckh-moon');
    this._time = q('.ckh-time');
    this._speed = q('.ckh-speed');
    this._date = q('.ckh-date');
    this._agenda = q('.ckh-agenda');
    this._pill = q('.ckh-pill');

    // Cache of last written values so text is only touched on change.
    this._lastMin = -1;
    this._lastIsDay = null;
    this._lastDate = null;
    this._lastAgenda = null;
    this._lastPill = null;
    this._lastSpeed = null;

    containerEl.appendChild(this.root);
  }

  /**
   * @param {number} minutes office time in minutes since midnight (float, WIB)
   * @param {{dateLabel?: string, agenda?: string, next?: {name: string, time: string, minsLeft: number}, speed?: number}} [info]
   */
  update(minutes, info) {
    info = info || {};
    const raw = Number(minutes) || 0;
    const m = ((raw % 1440) + 1440) % 1440;

    // Hands: rotate via transform attribute every call (cheap, no layout of text).
    const hourDeg = ((m % 720) / 720) * 360;
    const minDeg = ((m % 60) / 60) * 360;
    this._hour.setAttribute('transform', `rotate(${hourDeg.toFixed(2)} 50 50)`);
    this._minute.setAttribute('transform', `rotate(${minDeg.toFixed(2)} 50 50)`);

    // Digital time: only when the displayed minute changes.
    const whole = Math.floor(m);
    if (whole !== this._lastMin) {
      this._lastMin = whole;
      const hh = Math.floor(whole / 60);
      const mm = whole % 60;
      this._time.textContent = `${pad2(hh)}:${pad2(mm)}`;
    }

    // Sun during 05:30-18:00, moon otherwise. Swap only on change.
    const isDay = m >= DAY_START && m < DAY_END;
    if (isDay !== this._lastIsDay) {
      this._lastIsDay = isDay;
      this._sun.setAttribute('display', isDay ? 'inline' : 'none');
      this._moon.setAttribute('display', isDay ? 'none' : 'inline');
    }

    const dateLabel = info.dateLabel == null ? '' : String(info.dateLabel);
    if (dateLabel !== this._lastDate) {
      this._lastDate = dateLabel;
      this._date.textContent = dateLabel;
    }

    const agenda = info.agenda == null ? '' : String(info.agenda);
    if (agenda !== this._lastAgenda) {
      this._lastAgenda = agenda;
      this._agenda.textContent = agenda;
      this._agenda.title = agenda;
    }

    const next = info.next;
    const pillText = next
      ? `\uD83D\uDD4C ${next.name} ${next.time} \u00B7 ${fmtLeft(next.minsLeft)}`
      : '';
    if (pillText !== this._lastPill) {
      this._lastPill = pillText;
      if (pillText) {
        this._pill.textContent = pillText;
        this._pill.title = pillText;
        this._pill.hidden = false;
      } else {
        this._pill.textContent = '';
        this._pill.hidden = true;
      }
    }

    const speed = info.speed == null ? 1 : info.speed;
    const speedText = `\u00D7${speed}`;
    if (speedText !== this._lastSpeed) {
      this._lastSpeed = speedText;
      this._speed.textContent = speedText;
    }
  }

  destroy() {
    this.root.remove();
  }
}
