// Kantor AI: kampus isometrik open world. 5 karyawan, jadwal WIB, istirahat, dan sholat berjamaah.
import { TEAM, TASKS, KEYWORDS } from './data.js';
import {
  GRID, toScreen, ZONES, DESKS, MEETING_SEATS, PRESENTER, IMAM, MAKMUM, WUDHU, BUFFET, COFFEE,
  DINING, GAZEBO, BENCHES, COURT, ABSEN, ENTRANCE, SPOTS, blocked, zoneAt,
} from './iso/layout.js';
import { createWorld } from './iso/world.js';
import { createCharacter } from './iso/characters.js';
import { ClockHud } from './iso/clock.js';
import { Overlay } from './core/overlay.js';
import { prayerTimes, hhmm } from './core/prayer.js';

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Waktu ----------
import { createBackdrop } from './iso/backdrop.js';
const backdrop = createBackdrop();
const REAL_SEC_PER_MIN = 1.5;  // 1 menit kantor = 1,5 detik nyata pada 1x
const PRAY_SEC_PER_MIN = 9;    // saat sholat berlangsung jam diperlambat supaya gerakannya wajar
const WALK = 2.6;              // ubin per menit kantor
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const jakartaToday = () => new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) + 'T00:00:00');

const state = {
  date: jakartaToday(), clock: 7 * 60 + 15, speed: 2,
  prayer: null, pt: null, events: [], agenda: 'Kantor belum buka',
  done: 0, coffee: 0, log: [], night: false, userTasks: [], meeting: false,
  passed: {}, snackShared: false,
};

// ---------- Tim ----------
const TASK_OWNER = { plan: 'fable', security: 'opus', dev: 'sonnet', design: 'sonnet', review: 'opus', explore: 'haiku', docs: 'haiku', opus: 'opus', sonnet: 'sonnet', haiku: 'haiku' };
const agents = TEAM.map((m, i) => ({
  ...m, idx: i, seat: DESKS[m.desk], ch: createCharacter(m),
  gx: ENTRANCE.gx, gy: ENTRANCE.gy, dir: 'ne', pose: 'stand',
  present: false, hidden: true, queue: [], cur: null, route: [],
  hold: null, emotion: 'neutral', bubble: null, depthBias: 0, seated: false, walkPose: null, barefoot: false,
  task: null, mode: 'home', status: 'Belum datang', lembur: false, nextMicro: 0, leisure: null,
}));
const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
const budi = byId.budi;
const present = () => agents.filter((a) => a.present);

// ---------- Log ----------
let logDirty = true;
function log(text, kind = '') {
  state.log.unshift({ time: hhmm(state.clock), text, kind });
  if (state.log.length > 150) state.log.pop();
  logDirty = true;
}
const say = (a, text, mins = 2) => { a.bubble = { text, until: state.clock + mins }; };

// ---------- A* di grid ----------
const free = (x, y) => x >= 0 && y >= 0 && x < GRID.w && y < GRID.h && !blocked[y * GRID.w + x];
function nearestFree(x, y) {
  if (free(x, y)) return [x, y];
  for (let r = 1; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(x + dx, y + dy)) return [x + dx, y + dy];
  }
  return [x, y];
}
function findPath(fx, fy, tx, ty) {
  const [sx, sy] = nearestFree(Math.floor(fx), Math.floor(fy));
  const [ex, ey] = nearestFree(Math.floor(tx), Math.floor(ty));
  const N = GRID.w * GRID.h, g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const start = sy * GRID.w + sx, goal = ey * GRID.w + ex;
  const open = [[0, start]];
  const h = (i) => { const dx = Math.abs(i % GRID.w - ex), dy = Math.abs(((i / GRID.w) | 0) - ey); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  g[start] = 0;
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, cur] = open.splice(bi, 1)[0];
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % GRID.w, cy = (cur / GRID.w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!free(nx, ny) && !(nx === ex && ny === ey)) continue;
      if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue;
      const ni = ny * GRID.w + nx, ng = g[cur] + (dx && dy ? 1.414 : 1);
      if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; open.push([ng + h(ni), ni]); }
    }
  }
  const pts = [];
  if (start !== goal && came[goal] === -1) return [{ gx: tx, gy: ty }];
  for (let i = goal; i !== -1 && i !== start; i = came[i]) pts.push({ gx: (i % GRID.w) + 0.5, gy: ((i / GRID.w) | 0) + 0.5 });
  pts.reverse();
  if (pts.length) pts.pop();
  pts.push({ gx: tx, gy: ty });
  return pts;
}
function dirOf(dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'se' : 'nw';
  return dy > 0 ? 'sw' : 'ne';
}

// ---------- Aksi ----------
const go = (a, s, status, extra = {}) => a.queue.push({ type: 'go', gx: s.gx, gy: s.gy, dir: s.dir, via: s.via, status, ...extra });
const act = (a, o) => a.queue.push({ type: 'do', ...o });
const until = (a, o) => a.queue.push({ type: 'until', ...o });
const call = (a, fn) => a.queue.push({ type: 'call', fn });
function reset(a) { a.queue = []; a.cur = null; a.route = []; a.hold = null; a.depthBias = 0; a.leisure = null; a.seated = false; a.walkPose = null; }
const goDesk = (a, status = 'Kembali ke meja') => go(a, a.seat, status);
// jalankan fn saat giliran tiba; aksi yang ditambahkan fn disisipkan di depan antrean
function callFirst(a, fn) { call(a, () => { const rest = a.queue; a.queue = []; fn(); a.queue = a.queue.concat(rest); }); }
const DV = { se: [1, 0], sw: [0, 1], nw: [-1, 0], ne: [0, -1] };
// pakai salah satu titik (keran, mesin kopi, prasmanan) yang masih kosong; kalau penuh antre di belakangnya
function useSpot(a, spots, fn, waitStatus = 'Antre sebentar', tries = 0, optional = false) {
  callFirst(a, () => {
    const s = spots.find((p) => !agents.some((o) => o !== a && o.leisure === p));
    if (!s && tries > 16 && optional) { a.leisure = null; return; }  // kelamaan antre: batal saja
    if (s || tries > 40) {
      const sp = s || spots[a.idx % spots.length];
      a.leisure = sp; fn(sp);
      call(a, () => { if (a.leisure === sp) a.leisure = null; });
      return;
    }
    // titik antre di belakang/samping, tidak di dinding, kursi kantin, atau tempat orang lain antre
    if (!a.waitAt || a.leisure !== a.waitAt) {
      const q = spots[0], v = DV[q.dir] || [0, 0];
      const seats = DINING.concat(MEETING_SEATS);
      const cands = [[1.1, 0], [1.1, 0.6], [1.1, -0.6], [1.8, 0], [1.8, 0.6], [1.8, -0.6], [2.5, 0], [2.5, 0.6], [0.1, -0.9], [0.1, 0.9], [0.1, -1.7], [0.1, 1.7], [0.8, -1.4]]
        .map(([bk, sd]) => ({ gx: q.gx - v[0] * bk - v[1] * sd, gy: q.gy - v[1] * bk + v[0] * sd, dir: q.dir }))
        .filter((c) => free(Math.floor(c.gx), Math.floor(c.gy)) && zoneAt(c.gx, c.gy) === zoneAt(q.gx, q.gy) && !seats.some((st) => Math.hypot(st.gx - c.gx, st.gy - c.gy) < 0.7));
      const w = cands.find((c) => !agents.some((o) => o !== a && o.leisure && Math.hypot(o.leisure.gx - c.gx, o.leisure.gy - c.gy) < 0.5));
      if (w) { a.waitAt = w; a.leisure = w; go(a, w, waitStatus); }
    }
    act(a, { pose: tries % 3 === 2 ? 'scroll' : 'stand', dur: 0.5, status: waitStatus });
    useSpot(a, spots, fn, waitStatus, tries + 1, optional);
  });
}

function startAction(a, c) {
  a.cur = c;
  if (c.status) a.status = c.status;
  if (c.type === 'go') {
    // tempat tertutup (mis. gazebo) dimasuki dan ditinggalkan lewat pintu masuknya, tidak menembus pagar
    const out = a.exitVia; a.exitVia = null;
    const from = out || a;
    let route = c.via ? findPath(from.gx, from.gy, c.via.gx, c.via.gy).concat([{ gx: c.gx, gy: c.gy }]) : findPath(from.gx, from.gy, c.gx, c.gy);
    if (out) route = [{ gx: out.gx, gy: out.gy }].concat(route);
    // jalur pribadi: titik tengah ubin digeser sedikit per orang supaya dua orang tidak berjalan saling menumpuk
    const lane = (agents.indexOf(a) - 2) * 0.13;
    route = route.map((p, i) => (i < route.length - 1 && p.gx % 1 === 0.5 && p.gy % 1 === 0.5)
      ? { gx: p.gx + lane, gy: p.gy - lane } : p);
    a.route = route; a.exitVia = c.via || null; a.pose = 'walk'; a.depthBias = 0;
    a.seated = false; a.walkPose = c.walkPose || null;
  }
  else if (c.type === 'do') {
    c.end = state.clock + c.dur;
    a.pose = c.pose; a.hold = c.hold ?? null; a.seated = !!c.seated;
    if (c.dir) a.dir = c.dir;
    if (c.bubble) say(a, c.bubble, Math.min(c.dur, 3));
    if (c.emotion) a.emotion = c.emotion;
    if (c.hide) a.hidden = true;
  } else if (c.type === 'until') {
    if (c.dur) c.end = state.clock + c.dur;
    a.pose = c.pose || a.pose; a.hold = c.hold ?? null; a.seated = !!c.seated;
    if (c.dir) a.dir = c.dir;
    if (c.emotion) a.emotion = c.emotion;
    if (c.depthBias) a.depthBias = c.depthBias;
  }
}

function step(a, dm) {
  if (!a.present) return;
  if (a.bubble && state.clock > a.bubble.until) a.bubble = null;
  let guard = 0;
  while (!a.cur && a.queue.length && guard++ < 20) {
    const c = a.queue.shift();
    if (c.type === 'call') { c.fn(); continue; }
    startAction(a, c);
  }
  const c = a.cur;
  if (!c) return;
  if (c.type === 'go') {
    let remain = WALK * dm;
    while (remain > 0 && a.route.length) {
      const p = a.route[0];
      const dx = p.gx - a.gx, dy = p.gy - a.gy, d = Math.hypot(dx, dy);
      if (d > 0.05) a.dir = dirOf(dx, dy);
      if (d <= remain) { a.gx = p.gx; a.gy = p.gy; remain -= d; a.route.shift(); }
      else { a.gx += (dx / d) * remain; a.gy += (dy / d) * remain; remain = 0; }
    }
    if (!a.route.length) { if (c.dir) a.dir = c.dir; a.pose = 'stand'; a.cur = null; }
  } else if (c.type === 'do') {
    if (state.clock >= c.end) { if (c.hide) a.hidden = false; a.cur = null; }
  } else if (c.type === 'until') {
    if (c.poseFn) a.pose = c.poseFn(a);
    if (c.tick) c.tick(a, dm);
    if ((c.end && state.clock >= c.end) || (c.cond && c.cond())) a.cur = null;
  }
}

// ---------- Kerja ----------
function newTask(a, title) {
  const pool = TASKS.filter((t) => TASK_OWNER[t.by] === a.id);
  return { title: title || (pool.length ? pick(pool).t : 'Membantu tim'), progress: 0, dur: rand(35, 75) };
}
function workLoop(a) {
  goDesk(a, 'Menuju meja kerja');
  until(a, {
    pose: 'type', dir: a.seat.dir, emotion: 'focused', status: 'Bekerja di meja', cond: () => false,
    tick: (ag, dm) => {
      if (ag.task) {
        ag.task.progress += dm / ag.task.dur;
        ag.status = `Mengerjakan: ${ag.task.title}`;
        if (ag.task.progress >= 1) finishTask(ag);
      }
      if (state.clock >= ag.nextMicro) { ag.nextMicro = state.clock + nextGap(ag); micro(ag); }
    },
  });
}
function setWork(a) {
  a.mode = 'work'; reset(a);
  a.emotion = state.clock > 13 * 60 && state.clock < 14 * 60 ? 'tired' : 'focused';
  a.nextMicro = state.clock + rand(6, 14) + nextGap(a) * 0.5;
  workLoop(a);
}
function finishTask(a) {
  state.done++;
  log(`✅ <b>${a.name}</b> menyelesaikan <i>"${esc(a.task.title)}"</i>`, 'done');
  say(a, 'Selesai! ✅', 3);
  a.task = null;
}

// ---------- Kebiasaan kecil (docs/riset-kebiasaan-kantor.md) ----------
// Tiap orang punya ciri kecil sendiri supaya tidak bergerak seragam:
// Budi tepat waktu & suka keliling cek layar tim, Fable pecinta kopi & suka mikir,
// Opus fokus lama tapi matanya cepat lelah & sering peregangan, Sonnet selalu minum air dari tumbler,
// Haiku gelisah: sering cek HP, banyak ngobrol, dan suka bawa camilan untuk dibagi.
const PERSONA = {
  budi: { gap: [18, 36], cup: 'mug', sip: 'Menyeruput teh hangat', sipBubble: ['🍵 Teh dulu', 'Ahh, segar'], arriveCoffee: 0.3, breakDrink: 'Bikin teh manis',
    greet: 'Assalamualaikum, pagi semua! ☀️', w: { sip: 1.4, watch: 1.2, scroll: 1 } },
  fable: { gap: [16, 34], cup: 'mug', sip: 'Menyeruput kopi', sipBubble: ['☕ Kopi lagi', 'Kopi bikin fokus ☕'], arriveCoffee: 0.9, breakDrink: 'Bikin kopi tubruk',
    greet: 'Pagi, Pak Budi! ☕', w: { sip: 2.6, think: 2.2, kanban: 1.6, sachet: 1.3, scroll: 0.8 } },
  opus: { gap: [26, 48], cup: 'mug', sip: 'Minum kopi hitam', sipBubble: ['☕ Kopi hitam', 'Sedikit lagi beres'], arriveCoffee: 0.6, breakDrink: 'Bikin kopi hitam',
    greet: 'Assalamualaikum, pagi! 👓', w: { rub: 2.6, stretch: 2.4, neck: 1.6, think: 1.5, scroll: 0.5, chat: 0.6 } },
  sonnet: { gap: [18, 36], cup: 'bottle', sip: 'Minum dari tumbler', sipBubble: ['💧 Jangan lupa minum', 'Air putih dulu 💧'], arriveCoffee: 0, breakDrink: 'Ambil air putih',
    greet: 'Pagi semua! 😊', w: { water: 3, sip: 2.2, printer: 1.3, tidy: 1.4, sachet: 0 } },
  haiku: { gap: [10, 24], cup: 'mug', sip: 'Minum kopi susu', sipBubble: ['☕ Kopi susu', 'Manis 😋'], arriveCoffee: 0.4, breakDrink: 'Bikin kopi susu',
    greet: 'Pagiii! 👋', w: { scroll: 3, call: 1.5, chat: 1.6, laugh: 1.6, toilet: 1.1 } },
};
const persona = (a) => PERSONA[a.id] || PERSONA.sonnet;
const busy = (key, a) => agents.some((o) => o !== a && o.leisure === key);
const nextGap = (a) => rand(...persona(a).gap);
// aksi kecil sambil tetap duduk di kursi meja sendiri
const deskAct = (a, o) => act(a, { seated: true, dir: a.seat.dir, ...o });
// selingi kerja di meja dengan satu kebiasaan kecil, lalu lanjut mengetik
function deskHabit(a, o) { reset(a); deskAct(a, o); workLoop(a); }
const atDesk = (a) => a.present && a.mode === 'work' && a.pose === 'type' && Math.hypot(a.gx - a.seat.gx, a.gy - a.seat.gy) < 0.1;

function pickWeighted(w) {
  const keys = Object.keys(w).filter((k) => w[k] > 0);
  let r = Math.random() * keys.reduce((t, k) => t + w[k], 0);
  for (const k of keys) { r -= w[k]; if (r <= 0) return k; }
  return keys[keys.length - 1];
}

// Kebiasaan kecil hasil riset: minum, cek HP, peregangan, mikir, kucek mata, toilet, telepon, ngobrol, printer, kanban, menguap
function micro(a) {
  if (a.mode !== 'work') return;
  if (a === budi) { leadMicro(); return; }
  const P = persona(a);
  const c = state.clock;
  const sleepy = c > 13 * 60 && c < 14.5 * 60;      // kantuk setelah makan siang
  const w = {
    none: 1.4, toilet: 1, stretch: 1, neck: 0.8, water: 1, sachet: 0.5, call: 0.8, chat: 1, printer: 0.6, kanban: 0.6,
    scroll: 1.2, sip: 1.2, think: 1, rub: 0.5, laugh: 0.5, tidy: 0.4,
    yawn: sleepy ? 2.2 : 0.15, snack: a.id === 'haiku' && !state.snackShared && ((c > 9 * 60 && c < 11 * 60) || (c > 14.4 * 60 && c < 15.3 * 60)) ? 2.5 : 0,
  };
  for (const k in P.w) w[k] = P.w[k];
  if (sleepy) { w.rub = (w.rub || 0) + 1; w.sachet = (w.sachet || 0) + 0.6; }
  if (busy(SPOTS.dispenser, a)) { w.water = 0; w.sachet = 0; }
  if (busy(SPOTS.toilet, a)) w.toilet = 0;
  if (busy(SPOTS.printer, a)) w.printer = 0;
  if (busy(SPOTS.kanban, a)) w.kanban = 0;
  const h = pickWeighted(w);
  // kadang berjalan sambil membaca chat di HP
  const phoneWalk = () => (chance(a.id === 'haiku' ? 0.5 : 0.2) ? { walkPose: 'scroll' } : {});
  const plan = [];
  // tandai tempat langsung (bukan menunggu giliran antrean) supaya rekan lain tidak menuju titik yang sama
  const claim = (key) => plan.push(() => { if (!a.leisure) a.leisure = key; call(a, () => { a.leisure = key; }); });
  const release = () => plan.push(() => call(a, () => { a.leisure = null; }));
  switch (h) {
    case 'toilet':
      claim(SPOTS.toilet);
      plan.push(() => { go(a, SPOTS.toilet, 'Ke toilet', phoneWalk()); act(a, { pose: 'stand', dur: 4, hide: true, status: 'Di toilet' }); });
      release();
      plan.push(() => { go(a, SPOTS.sink, 'Cuci tangan'); act(a, { pose: 'wudhu', dur: 0.8, status: 'Cuci tangan pakai sabun' }); });
      break;
    case 'stretch': plan.push(() => deskAct(a, { pose: 'stretch', dur: 1.4, emotion: 'happy', status: 'Peregangan punggung', bubble: pick(['Pegel juga 🙆', 'Stretching dulu', 'Krek… enak 😌']) })); break;
    case 'neck': plan.push(() => deskAct(a, { pose: 'neck', dur: 1.3, status: 'Meregangkan leher', bubble: pick(['Leher kaku 😣', 'Kiri… kanan…']) })); break;
    case 'water':
      claim(SPOTS.dispenser);
      plan.push(() => { go(a, SPOTS.dispenser, P.cup === 'bottle' ? 'Isi ulang tumbler' : 'Ambil air minum', phoneWalk()); act(a, { pose: 'stand', dur: 0.8, hold: 'bottle', status: P.cup === 'bottle' ? 'Mengisi tumbler di dispenser' : 'Mengisi gelas di dispenser' }); act(a, { pose: 'drink', dur: 1, hold: 'bottle', status: 'Minum air putih', bubble: '💧 Minum dulu' }); });
      release();
      break;
    case 'sachet':
      claim(SPOTS.dispenser);
      plan.push(() => { go(a, SPOTS.dispenser, 'Seduh kopi sachet'); act(a, { pose: 'stand', dur: 1.2, hold: 'coffee', status: 'Seduh kopi sachet pakai air panas', bubble: pick(['☕ Ngantuk, ngopi dulu', 'Kopi sachet andalan']) }); call(a, () => { state.coffee++; }); });
      release();
      plan.push(() => { goDesk(a, 'Bawa kopi ke meja'); deskAct(a, { pose: 'drink', dur: 1.2, hold: 'coffee', status: 'Menyeruput kopi panas' }); });
      break;
    case 'call': {
      const spot = SPOTS.plaza.find((p) => !busy(p, a));
      if (!spot) return;
      claim(spot);
      plan.push(() => { go(a, spot, 'Keluar untuk telepon klien'); act(a, { pose: 'phone', dur: 4, status: 'Telepon klien', bubble: pick(['Halo, iya Pak…', 'Baik Bu, siap!', 'Oke, nanti saya kirim']) }); });
      release();
      break;
    }
    case 'chat': {
      const other = pick(agents.filter((o) => o !== a && atDesk(o) && !busy('visit:' + o.id, a) && !(o === budi && agents.some((x) => x.mode === 'briefing'))));
      if (!other) return;
      claim('visit:' + other.id);
      plan.push(() => {
        go(a, { gx: other.seat.gx - 0.2, gy: other.seat.gy + 0.8, dir: 'ne' }, `Ngobrol dengan ${other.name}`);
        act(a, { pose: 'talk', dur: 3, status: `Diskusi dengan ${other.name}`, bubble: pick(['Bisa bantu cek ini?', 'Gimana progresnya?', 'Nanti makan bareng ya', 'Ada ide nih 💡']) });
        call(a, () => say(other, pick(['Boleh! 👍', 'Aman, lancar', 'Siap!', 'Wah menarik']), 2));
      });
      release();
      break;
    }
    case 'printer':
      claim(SPOTS.printer);
      plan.push(() => { go(a, SPOTS.printer, 'Ambil hasil print'); act(a, { pose: 'stand', dur: 1.5, hold: 'paper', status: 'Di printer' }); });
      release();
      plan.push(() => goDesk(a, 'Bawa hasil print ke meja'));
      break;
    case 'kanban':
      claim(SPOTS.kanban);
      plan.push(() => { go(a, SPOTS.kanban, 'Update papan kanban'); act(a, { pose: 'present', dur: 2, status: 'Update kanban', bubble: 'Pindah ke DONE ✅' }); });
      release();
      break;
    case 'scroll': plan.push(() => deskAct(a, { pose: 'scroll', dur: rand(0.8, 1.6), status: 'Cek HP sebentar', bubble: pick(['📱 Cek chat grup', '📱 Notif email', '📱 Balas chat', '📱 Ada promo ojol']) })); break;
    case 'sip': plan.push(() => deskAct(a, { pose: 'drink', dur: 0.9, hold: P.cup, status: P.sip, bubble: chance(0.5) ? pick(P.sipBubble) : null })); break;
    case 'think': plan.push(() => deskAct(a, { pose: 'think', dur: rand(1, 1.8), status: 'Mikir dulu… buntu sebentar', bubble: pick(['🤔', 'Hmm… 🤔', 'Kok error ya? 🤔']) })); break;
    case 'rub': plan.push(() => deskAct(a, { pose: 'rub_eyes', dur: 1, emotion: 'tired', status: 'Mengucek mata, istirahat 20-20-20', bubble: pick(['Mata perih 😵', '20-20-20 👀']) })); break;
    case 'laugh': plan.push(() => deskAct(a, { pose: 'type', dur: 0.8, emotion: 'happy', status: 'Ketawa lihat meme di grup', bubble: pick(['😂', 'Wkwkwk 😂', 'Hahaha']) })); break;
    case 'tidy': plan.push(() => deskAct(a, { pose: 'tidy', dur: 1, status: 'Merapikan kertas di meja' })); break;
    case 'yawn': plan.push(() => deskAct(a, { pose: 'yawn', dur: 1.1, emotion: 'tired', status: 'Mengantuk setelah makan siang', bubble: chance(0.4) ? pick(['Hoaam… 🥱', 'Ngantuk berat 😪']) : null })); break;
    case 'snack': {
      const mates = agents.filter((o) => o !== a && atDesk(o) && !busy('visit:' + o.id, a)).slice(0, 3);
      if (!mates.length) return;
      state.snackShared = true;
      plan.push(() => deskAct(a, { pose: 'sit', dur: 0.6, hold: 'food', status: 'Buka kotak kue dari rumah', bubble: 'Aku bawa kue lapis! 🍰' }));
      for (const o of mates) {
        claim('visit:' + o.id);
        plan.push(() => {
          go(a, { gx: o.seat.gx - 0.2, gy: o.seat.gy + 0.8, dir: 'ne' }, `Bagi kue ke ${o.name}`);
          act(a, { pose: 'talk', dur: 1, hold: 'food', status: 'Bagi-bagi kue ke tim', bubble: pick(['Ambil satu ya 🍰', 'Cobain, bikinan ibu 😄']) });
          call(a, () => { if (atDesk(o)) { say(o, pick(['Wah makasih! 😋', 'Enak nih 🤤', 'Makasih, Haiku!']), 2); deskHabit(o, { pose: 'eat', dur: 1.5, hold: 'food', emotion: 'happy', status: 'Makan kue dari Haiku' }); } });
        });
        release();
      }
      plan.push(() => call(a, () => log(`🍰 <b>${a.name}</b> membagikan kue ke tim`, 'break')));
      break;
    }
    default: return;
  }
  reset(a);
  plan.forEach((f) => f());
  workLoop(a);
}

// Budi: bagi tugas, keliling melihat layar tim, telepon, minum teh, cek email, lirik jam
function leadMicro() {
  const a = budi;
  reset(a);
  const r = Math.random();
  const req = state.userTasks.shift();
  if (req || r < 0.42) {
    let target = req ? byId[req.by] : null;
    if (!target || !target.present || target.mode !== 'work') target = pick(agents.filter((o) => o !== a && o.present && o.mode === 'work' && !o.task));
    if (target && (busy('visit:budi', a) || agents.some((x) => x.mode === 'report'))) target = null;   // ada yang sedang di meja Budi, panggil nanti
    if (target) {
      const task = newTask(target, req && req.t);
      log(`📋 <b>Budi</b> memanggil <b>${target.name}</b>: <i>"${esc(task.title)}"</i>${req ? ' (tugas darimu)' : ''}`, 'assign');
      say(a, `${target.name}, ke meja saya ya`, 3);
      reset(target); target.mode = 'briefing'; target.leisure = 'visit:budi';
      go(target, { gx: 13.6, gy: 13.8, dir: 'ne' }, 'Dipanggil Budi');
      act(target, { pose: 'talk', dur: 3, status: 'Menerima tugas dari Budi', bubble: 'Siap, Pak Budi! 🫡' });
      call(target, () => { target.task = task; say(budi, `📋 ${task.title}`, 3); });
      call(target, () => setWork(target));
    } else if (req) state.userTasks.unshift(req);
  } else if (r < 0.66) {
    // keliling: berdiri di belakang kursi, melihat layar satu-dua anggota tim
    const team = agents.filter((o) => o !== a && atDesk(o) && !busy('visit:' + o.id, a)).sort(() => Math.random() - 0.5).slice(0, chance(0.5) ? 2 : 1);
    for (const t of team) {
      call(a, () => { a.leisure = 'visit:' + t.id; });
      go(a, { gx: t.seat.gx - 0.62, gy: t.seat.gy + 0.55, dir: 'se' }, `Keliling, melihat layar ${t.name}`);
      act(a, { pose: 'stand', dur: 1, status: `Melihat layar ${t.name}` });
      act(a, { pose: 'talk', dur: 1.6, status: 'Memantau tim', bubble: pick([`Mantap, ${t.name}! 👍`, 'Ada kendala?', 'Lanjutkan ya 💪', 'Rapi nih 👌']) });
      call(a, () => { a.leisure = null; if (t.present && t.mode === 'work') say(t, pick(['Siap, Pak!', 'Aman, Pak 👍', 'Sedikit lagi, Pak']), 2); });
    }
  } else if (r < 0.74) act(a, { pose: 'phone', dur: 4, status: 'Telepon klien penting', bubble: 'Halo, Pak Direktur 📞' });
  else if (r < 0.84) deskAct(a, { pose: 'drink', dur: 1, hold: 'mug', status: 'Menyeruput teh hangat', bubble: chance(0.4) ? '🍵 Teh dulu' : null });
  else if (r < 0.93) deskAct(a, { pose: 'scroll', dur: 1.4, status: 'Membaca email di HP', bubble: chance(0.5) ? '📧 Email klien' : null });
  else deskAct(a, { pose: 'check_watch', dur: 0.6, status: 'Melirik jam tangan' });
  a.mode = 'work';
  workLoop(a);
}

// lirik jam menjelang sholat / pulang: tidak semua orang, Budi selalu (tepat waktu)
function glanceClock(bubbleText) {
  for (const a of agents) {
    if (!atDesk(a) || (a !== budi && !chance(0.55))) continue;
    deskHabit(a, { pose: 'check_watch', dur: 0.7, status: 'Melirik jam', bubble: a === budi || chance(0.5) ? bubbleText : null });
  }
}

// berpapasan di jalan: saling sapa singkat (sekali per pasangan tiap 40 menit)
const LINES_PASS = [['Eh, mau ke mana?', 'Ke sana bentar 😄'], ['Mari… 🙏', 'Monggo 🙏'], ['Udah makan?', 'Udah dong 😋'], ['Semangat!', 'Kamu juga 💪'], ['Duluan ya', 'Oke!']];
function passingChat() {
  const walking = agents.filter((a) => a.present && !a.hidden && a.cur && a.cur.type === 'go' && a.route.length > 0 && a.mode !== 'pray' && a.mode !== 'meeting');
  for (let i = 0; i < walking.length; i++) for (let j = i + 1; j < walking.length; j++) {
    const p = walking[i], q = walking[j];
    if (Math.hypot(p.gx - q.gx, p.gy - q.gy) > 1.3 || p.bubble || q.bubble) continue;
    const key = p.id + q.id;
    if ((state.passed[key] ?? -99) > state.clock - 40) continue;
    state.passed[key] = state.clock;
    const [l1, l2] = pick(LINES_PASS);
    say(p, l1, 1.4); say(q, l2, 1.4);
  }
}

// ---------- Agenda ----------
function arrive(a) {
  a.present = true; a.hidden = false; a.gx = ENTRANCE.gx; a.gy = ENTRANCE.gy; a.dir = 'ne';
  a.mode = 'arrive'; a.emotion = 'happy'; reset(a);
  log(`🚪 <b>${a.name}</b> tiba di kantor`, 'arrive');
  const P = persona(a);
  useSpot(a, [ABSEN], () => {
    go(a, ABSEN, 'Absen masuk', chance(0.3) ? { walkPose: 'scroll' } : {});
    act(a, { pose: 'stand', dur: 1.2, status: 'Absen sidik jari', bubble: pick(['Absen dulu ✅', 'Pagi, Pak Satpam!', 'Assalamualaikum, Pak! 🙂']) });
  }, 'Antre absen');
  if (chance(P.arriveCoffee)) {
    useSpot(a, COFFEE, (sp) => {
      go(a, sp, 'Ambil kopi pagi');
      act(a, { pose: 'drink', dur: 3, hold: 'coffee', status: 'Ngopi pagi di pantry', bubble: '☕ Kopi dulu' });
      call(a, () => { state.coffee++; });
    }, 'Antre mesin kopi', 0, true);
  } else if (P.cup === 'bottle') {
    // Sonnet: isi tumbler dulu di dispenser kantor
    go(a, SPOTS.dispenser, 'Isi tumbler dulu');
    act(a, { pose: 'stand', dur: 1, hold: 'bottle', status: 'Mengisi tumbler pagi', bubble: '💧 Tumbler penuh!' });
  }
  goDesk(a, 'Menuju meja kerja');
  deskAct(a, { pose: 'sit', dur: 0.6, status: 'Menaruh tas di kursi' });
  call(a, () => {
    // salam ke rekan yang sudah datang; yang di meja menjawab
    if (a.mode !== 'arrive') return;
    say(a, P.greet, 2);
    const reply = agents.find((o) => o !== a && atDesk(o) && !o.bubble);
    if (reply) say(reply, P.greet.startsWith('Assalamualaikum') ? 'Waalaikumsalam 🙂' : pick(['Pagi juga!', 'Pagi! ☀️', 'Pagi, semangat!']), 2);
  });
  deskAct(a, { pose: 'type', dur: 1, status: 'Menyalakan komputer & cek email' });
  call(a, () => { if (a.mode === 'arrive') setWork(a); });
}

function meeting(label, endMin, lines) {
  state.agenda = label; state.meeting = true;
  log(`📣 <b>${label}</b> di Ruang Rapat`, 'meeting');
  const seats = [...MEETING_SEATS];
  for (const a of present()) {
    reset(a); a.mode = 'meeting';
    if (a === budi) { go(a, PRESENTER, 'Memimpin rapat'); until(a, { pose: 'present', status: `Memimpin ${label.toLowerCase()}`, cond: () => state.clock >= endMin }); }
    else {
      const s = seats.shift();
      go(a, s, 'Menuju ruang rapat');
      until(a, { pose: 'sit', dir: s.dir, depthBias: s.dir === 'nw' ? 2.5 : 0, status: label, cond: () => state.clock >= endMin });
    }
    call(a, () => setWork(a));
  }
  schedule(endMin, () => { state.meeting = false; });
  lines.forEach(([id, text], i) => schedule(endMin - lines.length * 2.6 - 1 + i * 2.6, () => byId[id].present && byId[id].mode === 'meeting' && say(byId[id], text, 2.4)));
}

function breakTime(kind) {
  const coffee = kind === 'coffee';
  state.agenda = coffee ? 'Coffee break pagi' : 'Ngopi & ngemil sore';
  log(coffee ? '☕ <b>Coffee break</b> di kantin' : '🍪 <b>Ngopi sore</b> di kantin', 'break');
  const seats = [...DINING].sort(() => Math.random() - 0.5);
  const breakEnd = state.clock + 16;   // selesai sebelum agenda kerja berikutnya
  for (const a of present()) {
    if (a.mode !== 'work') continue;
    reset(a); a.mode = 'break';
    const bottle = coffee && persona(a).cup === 'bottle';
    // mesin kopi + dua meja prasmanan (teh, air, camilan) supaya antrean tidak kepanjangan
    useSpot(a, coffee ? COFFEE.concat(BUFFET) : BUFFET.concat(COFFEE), (sp) => {
      go(a, sp, coffee ? 'Ambil minum' : 'Ambil camilan');
      act(a, { pose: coffee ? 'drink' : 'stand', dur: 0.9, hold: coffee ? (bottle ? 'bottle' : 'coffee') : 'food', status: coffee ? persona(a).breakDrink : 'Ambil gorengan' });
    }, coffee ? 'Antre mesin kopi' : 'Antre camilan');
    if (coffee && !bottle) call(a, () => { state.coffee++; });
    const s = seats.shift();
    go(a, s, 'Duduk di kantin');
    until(a, {
      pose: 'sit', dir: s.dir, hold: coffee ? (bottle ? 'bottle' : 'coffee') : 'food', emotion: 'happy', status: coffee ? 'Ngopi bareng tim' : 'Ngemil sore', dur: 12, cond: () => state.clock >= breakEnd,
      tick: (ag) => { if (!ag.bubble && chance(0.02)) say(ag, pick(['Weekend ke mana? 😄', 'Kopinya enak 👌', 'Gorengan habis 😅', 'Haha iya bener', 'Proyek lancar?']), 1.5); },
    });
    call(a, () => setWork(a));
  }
}

// ---------- Sholat berjamaah ----------
function prayerSteps(rakaat) {
  const s = [];
  for (let r = 1; r <= rakaat; r++) {
    s.push(['pray_qiyam', r === 1 ? 1.2 : 0.8], ['pray_ruku', 0.35], ['pray_qiyam', 0.25], ['pray_sujud', 0.35], ['pray_duduk', 0.25], ['pray_sujud', 0.35]);
    if (r === 2 && rakaat > 2) s.push(['pray_duduk', 0.7]);
  }
  s.push(['pray_duduk', 0.9], ['pray_salam', 0.5]);
  return s;
}
function prayerPose() {
  const p = state.prayer;
  if (!p) return 'stand';
  const c = state.clock;
  if (c < p.iqamah || c >= p.end) return 'pray_duduk';
  let t = p.iqamah;
  for (const [pose, d] of p.steps) { if (c < t + d) return pose; t += d; }
  return 'pray_duduk';
}
// tempat lepas/pakai sepatu di depan rak sandal (satu orang satu titik)
// dekat rak sandal & pintu mushola supaya tidak bolak-balik
const SHOE_SPOTS = [27.0, 27.8, 28.6, 29.4, 30.2].map((gx) => ({ gx, gy: 15.3, dir: 'ne' }));
const TAPS_BY_DOOR = [...WUDHU].sort((p, q) => q.gx - p.gx);   // keran terdekat pintu dipakai dulu
function startPrayer(name, adzan, rakaat) {
  const label = { dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib' }[name];
  const people = present();
  if (!people.length) return;
  state.agenda = `Bersiap sholat ${label}: wudhu`;
  log(`🕌 Menjelang <b>${label}</b> (${hhmm(adzan)}): tim bersiap wudhu`, 'pray');
  const steps = prayerSteps(rakaat);
  const iqamah = adzan + 7;
  const total = steps.reduce((t, s) => t + s[1], 0);
  state.prayer = { name, label, adzan, iqamah, steps, end: iqamah + total, dzikirEnd: iqamah + total + 3 };
  schedule(adzan, () => { state.agenda = `Adzan ${label}`; log(`📢 Adzan <b>${label}</b> berkumandang`, 'pray'); });
  schedule(iqamah, () => {
    const imam = budi.present ? 'Budi' : people[0].name;
    state.agenda = `Sholat ${label} berjamaah`; log(`🤲 Sholat <b>${label}</b> berjamaah, imam <b>${imam}</b>`, 'pray');
  });
  schedule(state.prayer.end, () => { state.agenda = `Dzikir & doa setelah ${label}`; });
  const imamA = budi.present ? budi : people[0];
  let slot = 0;
  for (const a of people) {
    reset(a); a.mode = 'pray';
    // lepas sepatu di rak sandal, gulung lengan, wudhu, turunkan lengan, lalu ke shaf tanpa alas kaki
    const shoe = SHOE_SPOTS[a.idx % SHOE_SPOTS.length];
    go(a, shoe, 'Menuju tempat wudhu');
    act(a, { pose: 'shoes', dur: 0.3, dir: shoe.dir, status: 'Melepas sepatu' });
    call(a, () => { a.barefoot = true; });
    useSpot(a, TAPS_BY_DOOR, (tap) => {
      go(a, tap, 'Menuju keran wudhu');
      act(a, { pose: 'sleeve', dur: 0.3, dir: 'ne', status: 'Menggulung lengan baju' });
      act(a, { pose: 'wudhu', dur: 2.5, dir: 'ne', status: 'Berwudhu' });
      act(a, { pose: 'sleeve', dur: 0.3, dir: 'ne', status: 'Menurunkan lengan baju' });
    }, 'Antre keran wudhu');
    const spot = a === imamA ? IMAM : MAKMUM[slot++ % MAKMUM.length];
    go(a, spot, 'Menuju shaf');
    until(a, { status: `Sholat ${label} berjamaah`, dir: 'nw', poseFn: prayerPose, cond: () => state.clock >= state.prayer.dzikirEnd });
    go(a, shoe, 'Ke rak sepatu');
    act(a, { pose: 'shoes', dur: 0.6, dir: shoe.dir, status: 'Memakai sepatu lagi' });
    call(a, () => { a.barefoot = false; });
    call(a, () => {
      if (name === 'dzuhur') lunch(a);
      else if (name === 'maghrib') goHome(a, 0, true);
      else setWork(a);
    });
  }
}

function lunch(a) {
  a.mode = 'lunch';
  state.agenda = 'Istirahat makan siang';
  useSpot(a, BUFFET, (b) => {
    go(a, b, 'Ambil makan siang');
    act(a, { pose: 'stand', dur: 2.5, hold: 'food', status: 'Ambil lauk di prasmanan', bubble: pick(['Menu apa hari ini? 🍛', 'Soto ayam! 😋', 'Nasi goreng aja', 'Sambelnya mana? 🌶️']) });
  }, 'Antre prasmanan');
  const taken = new Set(agents.map((o) => o.lunchSeat).filter(Boolean));
  const s = pick(DINING.filter((d) => !taken.has(d)));
  a.lunchSeat = s;
  go(a, s, 'Cari tempat duduk');
  act(a, { pose: 'sit', dir: s.dir, dur: 0.5, hold: 'food', status: 'Berdoa sebelum makan', bubble: 'Bismillah… 🤲' });
  until(a, {
    pose: 'eat', dir: s.dir, emotion: 'happy', status: 'Makan siang bareng tim', dur: rand(18, 24), cond: () => state.clock >= 13 * 60 - 7,
    tick: (ag) => { if (!ag.bubble && chance(0.015)) say(ag, pick(['Enak banget 😋', 'Habis ini badminton?', 'Sambelnya pedes 🌶️', 'Ceritanya lucu 😂', 'Weekend ke mana?']), 1.5); },
  });
  act(a, { pose: 'sit', dir: s.dir, dur: 0.5, status: 'Selesai makan', bubble: pick(['Alhamdulillah, kenyang 😌', 'Alhamdulillah 🤲']) });
  call(a, () => { a.lunchSeat = null; afterLunch(a); });
}

function afterLunch(a) {
  if (state.clock >= 12 * 60 + 54) { setWork(a); return; }
  const endAt = () => state.clock >= 13 * 60 - 3;
  const usedBy = (s) => agents.some((o) => o.leisure === s);
  const r = Math.random();
  const court = COURT.find((s) => !usedBy(s));
  if (court && r < 0.3) { a.leisure = court; go(a, court, 'Main bulu tangkis'); until(a, { pose: 'badminton', dir: court.dir, emotion: 'happy', status: 'Main bulu tangkis 🏸', cond: endAt }); }
  else if (r < 0.55) { const g = GAZEBO.find((s) => !usedBy(s)) || GAZEBO[0]; a.leisure = g; go(a, g, 'Santai di gazebo'); until(a, { pose: 'sit', dir: g.dir, status: 'Ngobrol di gazebo', cond: endAt }); }
  else if (r < 0.7) { const b = BENCHES.find((s) => !usedBy(s)) || BENCHES[0]; a.leisure = b; go(a, b, 'Duduk di taman'); until(a, { pose: 'read', dir: b.dir, hold: 'book', status: 'Membaca di taman', cond: endAt }); }
  else if (r < 0.85) { goDesk(a, 'Kembali ke meja'); deskAct(a, { pose: 'scroll', dur: 1.2, status: 'Baca chat sebelum tidur siang', bubble: chance(0.5) ? '📱 Cek grup keluarga' : null }); until(a, { pose: 'sleep', dir: a.seat.dir, emotion: 'tired', status: 'Tidur siang sebentar 😴', cond: () => state.clock >= 13 * 60 - 1 }); }
  else { go(a, SPOTS.pond, 'Lihat ikan di kolam'); until(a, { pose: 'phone', status: 'Telepon keluarga di tepi kolam', cond: endAt }); }
  call(a, () => { a.leisure = null; setWork(a); });
}

const REPORT_SPOT = { gx: 13.3, gy: 13.85, dir: 'ne' };
function wrapUp() {
  state.agenda = 'Wrap-up & laporan ke Budi';
  log('📝 <b>Wrap-up</b>: laporan harian ke Budi', 'meeting');
  let i = 0;
  for (const a of present()) {
    if (a.mode !== 'work' || a === budi) continue;
    reset(a); a.mode = 'report';
    const k = i++;
    // siapkan laporan di meja sendiri, lalu bergiliran melapor di depan meja Budi (antre kalau ada yang sedang lapor)
    goDesk(a, 'Kembali ke meja');
    deskAct(a, { pose: 'type', dur: 0.8 + k * 1.2, status: 'Menyiapkan laporan' });
    useSpot(a, [REPORT_SPOT], (sp) => {
      go(a, sp, 'Lapor ke Budi');
      act(a, { pose: 'talk', dur: 1.8, status: 'Laporan harian ke Budi', bubble: 'Laporan hari ini, Pak 📋' });
      call(a, () => say(budi, pick(['Mantap, terima kasih! 🙌', 'Kerja bagus!', 'Oke, lanjut besok ya']), 2));
    }, 'Antre lapor ke Budi');
    call(a, () => setWork(a));
  }
}

// sebelum meninggalkan meja: tutup tab, rapikan kertas, matikan komputer, dorong kursi masuk
function tidyDesk(a) {
  goDesk(a, 'Kembali ke meja');
  deskAct(a, { pose: 'type', dur: 0.6, status: 'Menutup tab & cek to-do besok' });
  deskAct(a, { pose: 'tidy', dur: 1.1, status: 'Merapikan meja & mematikan komputer' });
  act(a, { pose: 'stand', dur: 0.4, dir: a.seat.dir, status: 'Mendorong kursi ke bawah meja' });
}
function sayBye(a) {
  call(a, () => {
    say(a, pick(['Duluan ya! 👋', 'Duluan, semua! 🙏', 'Pamit dulu ya 👋']), 2);
    const o = agents.find((x) => x !== a && x.present && !x.bubble && x.mode !== 'leaving' && Math.hypot(x.gx - a.gx, x.gy - a.gy) < 9);
    if (o) say(o, pick(['Hati-hati di jalan!', 'Iya, sampai besok!', 'Ati-ati 👋']), 2);
  });
}
function goHome(a, delay = 0, tidy = false) {
  reset(a); a.mode = 'leaving';
  if (tidy) goDesk(a, 'Kembali ke meja');
  if (delay) act(a, { pose: 'type', dur: delay, status: 'Menyelesaikan pekerjaan', seated: true, dir: a.seat.dir });
  if (tidy) { tidyDesk(a); sayBye(a); }
  useSpot(a, [ABSEN], () => {
    go(a, ABSEN, chance(0.4) ? 'Pesan ojol sambil jalan' : 'Absen pulang', chance(0.4) ? { walkPose: 'scroll' } : {});
    act(a, { pose: 'stand', dur: 1, status: 'Absen pulang' });
  }, 'Antre absen pulang');
  go(a, { gx: ENTRANCE.gx + (a.idx - 2) * 0.55, gy: ENTRANCE.gy }, 'Pulang');
  act(a, { pose: 'wave', dur: 0.8, bubble: 'Sampai besok! 👋', status: 'Pulang' });
  call(a, () => { a.present = false; a.hidden = true; a.mode = 'home'; a.status = 'Sudah pulang'; log(`🏠 <b>${a.name}</b> pulang`, 'home'); });
}

function pulang() {
  state.agenda = 'Jam pulang kantor';
  log('🔔 <b>17:00</b>: jam kerja selesai', 'meeting');
  const pool = present().filter((a) => !a.lembur);
  const players = pool.slice().sort(() => Math.random() - 0.5).slice(0, 2);
  for (const a of pool) {
    if (players.includes(a)) {
      reset(a); a.mode = 'sport';
      const s = COURT[players.indexOf(a)];
      tidyDesk(a);
      go(a, s, 'Olahraga sore');
      act(a, { pose: 'badminton', dir: s.dir, dur: rand(20, 28), status: 'Main bulu tangkis sore 🏸', emotion: 'happy', bubble: '🏸 Ayo main!' });
      call(a, () => goHome(a));
    } else goHome(a, rand(0, 13), true);
  }
  const l = agents.filter((a) => a.lembur && a.present);
  if (l.length) log(`🌙 Lembur hari ini: ${l.map((a) => `<b>${a.name}</b>`).join(', ')}`, 'meeting');
}

// ---------- Penjadwal ----------
// menit sebelum adzan tim mulai bersiap (jalan ke mushola, lepas sepatu, wudhu)
const PREP = { dzuhur: 16, ashar: 15, maghrib: 15 };
function schedule(t, fn, label) {
  const e = { t, fn, label };
  const i = state.events.findIndex((x) => x.t > t);
  if (i < 0) state.events.push(e); else state.events.splice(i, 0, e);
}
function planDay() {
  state.events = [];
  state.pt = prayerTimes(state.date);
  const pt = state.pt;
  for (const a of agents) {
    a.present = false; a.hidden = true; a.mode = 'home'; a.task = null; a.lembur = false; reset(a);
    const t = a === budi ? 7 * 60 + 28 : 7 * 60 + 30 + rand(0, 26);
    schedule(t, () => arrive(a));
  }
  budi.lembur = true; byId.opus.lembur = true;
  state.passed = {}; state.snackShared = false;
  // lirik jam tangan menjelang sholat dan jam pulang
  schedule(pt.dzuhur - PREP.dzuhur - 3, () => glanceClock('Bentar lagi Dzuhur 🕌'));
  schedule(pt.ashar - PREP.ashar - 3, () => glanceClock('Udah mau Ashar 🕌'));
  schedule(16 * 60 + 41, () => glanceClock('Wah, udah sore ⏰'));
  state.agenda = 'Karyawan mulai berdatangan';
  schedule(7 * 60 + 25, () => { state.agenda = 'Karyawan berdatangan & absen'; });
  schedule(8 * 60, () => { state.agenda = 'Jam kerja dimulai'; log('🕗 <b>08:00</b>: jam kerja dimulai', 'meeting'); });
  schedule(8 * 60 + 12, () => meeting('Briefing pagi', 8 * 60 + 33, [['budi', 'Selamat pagi tim! Target hari ini 🎯'], ['fable', 'Prioritas: fitur baru 🚀'], ['opus', 'Arsitektur aman 👍'], ['sonnet', 'Desain siap review 🎨'], ['haiku', 'Ada 3 email klien 📬'], ['budi', 'Semangat semua! 💪']]), 'Briefing pagi');
  schedule(8 * 60 + 35, () => { state.agenda = 'Kerja fokus'; });
  schedule(10 * 60, () => breakTime('coffee'), 'Coffee break');
  schedule(10 * 60 + 18, () => { state.agenda = 'Kerja fokus'; });
  // berangkat sedikit lebih awal: lepas sepatu, antre keran, gulung lengan baju butuh waktu
  schedule(pt.dzuhur - PREP.dzuhur, () => startPrayer('dzuhur', pt.dzuhur, 4), 'Sholat Dzuhur');
  schedule(13 * 60, () => { state.agenda = 'Kerja sesi siang'; log('🕐 <b>13:00</b>: kembali bekerja', 'meeting'); });
  schedule(14 * 60, () => meeting('Rapat progres tim', 14 * 60 + 22, [['budi', 'Gimana progres hari ini?'], ['opus', 'Backend 80% ✅'], ['sonnet', '2 fitur selesai'], ['haiku', 'Klien puas 😊'], ['budi', 'Bagus, lanjutkan!']]), 'Rapat progres');
  schedule(14 * 60 + 24, () => { state.agenda = 'Kerja sesi siang'; });
  schedule(pt.ashar - PREP.ashar, () => startPrayer('ashar', pt.ashar, 4), 'Sholat Ashar');
  schedule(pt.ashar + 25, () => { state.agenda = 'Kerja sesi sore'; });
  schedule(16 * 60 + 20, () => breakTime('snack'), 'Ngopi sore');
  schedule(16 * 60 + 36, () => { state.agenda = 'Kerja sesi sore'; });
  schedule(16 * 60 + 45, wrapUp, 'Wrap-up');
  schedule(17 * 60, pulang, 'Pulang');
  schedule(17 * 60 + 25, () => { state.agenda = 'Lembur'; });
  schedule(pt.maghrib - PREP.maghrib, () => startPrayer('maghrib', pt.maghrib, 3), 'Sholat Maghrib');
  renderSchedule();
}
const AGENDA = () => {
  const pt = state.pt;
  return [
    ['07:30', 'Datang, absen di gerbang, ngopi pagi'], ['08:00', 'Jam kerja dimulai'], ['08:12', 'Briefing pagi dipimpin Budi'],
    ['08:35', 'Kerja fokus'], ['10:00', 'Coffee break di kantin'], ['10:18', 'Kerja fokus'],
    [hhmm(pt.dzuhur - PREP.dzuhur), 'Wudhu, lalu sholat Dzuhur berjamaah'], ['±12:15', 'Makan siang, lalu bulu tangkis / gazebo / tidur siang'],
    ['13:00', 'Kerja sesi siang'], ['14:00', 'Rapat progres tim'], [hhmm(pt.ashar - PREP.ashar), 'Wudhu, lalu sholat Ashar berjamaah'],
    ['16:20', 'Ngopi & ngemil sore'], ['16:45', 'Wrap-up, laporan ke Budi'], ['17:00', 'Pulang (dua orang main bulu tangkis dulu)'],
    [hhmm(pt.maghrib - PREP.maghrib), 'Yang lembur sholat Maghrib, lalu pulang'],
  ];
};

function tick(dm) {
  state.clock += dm;
  while (state.events.length && state.events[0].t <= state.clock) state.events.shift().fn();
  if (state.prayer && state.clock > state.prayer.dzikirEnd + 1) state.prayer = null;
  for (const a of agents) step(a, dm);
  passingChat();
  const anyone = agents.some((a) => a.present);
  state.night = !anyone && (state.clock > 18 * 60 || state.clock < 7 * 60 + 15);
  if (state.clock >= 24 * 60) {
    state.clock -= 24 * 60;
    state.date = new Date(state.date.getTime() + 86400000);
    log(`🌅 Hari baru: ${dateStr()}`, 'meeting');
  }
  if (!anyone && state.clock >= 7 * 60 + 10 && state.clock < 7 * 60 + 20 && !state.events.length) planDay();
}
const dateStr = () => { const d = state.date; return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; };
function nextPrayer() {
  const list = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].map((n) => ({ name: n, t: state.pt[n] }));
  return list.find((p) => p.t > state.clock) || list[0];
}

// ---------- Kamera & tampilan ----------
const wrap = $('.canvas-wrap');
const canvas = document.createElement('canvas');
wrap.prepend(canvas);
const ctx = canvas.getContext('2d');
const world = createWorld();
const overlay = new Overlay(wrap);
const hud = new ClockHud(wrap);
agents.forEach((a) => overlay.add(a.id, { name: a.name, color: a.color }));
let drawables = null;

const cam = { x: 0, y: 0, zoom: 1, dpr: 1, cw: 0, ch: 0 };
const B = world.bounds;
function resize() {
  const r = wrap.getBoundingClientRect();
  cam.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * cam.dpr); canvas.height = Math.round(r.height * cam.dpr);
  canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
  cam.cw = r.width; cam.ch = r.height;
  clampCam();
}
const minZoom = () => Math.min(cam.cw / B.w, cam.ch / B.h) * 0.95;
function clampCam() {
  cam.zoom = Math.max(minZoom(), Math.min(3, cam.zoom));
  cam.x = Math.max(B.x, Math.min(B.x + B.w, cam.x));
  cam.y = Math.max(B.y, Math.min(B.y + B.h, cam.y));
}
const toView = (sx, sy) => ({ x: (sx - cam.x) * cam.zoom + cam.cw / 2, y: (sy - cam.y) * cam.zoom + cam.ch / 2 });
const fromView = (vx, vy) => ({ x: (vx - cam.cw / 2) / cam.zoom + cam.x, y: (vy - cam.ch / 2) / cam.zoom + cam.y });
function focusZone(id) {
  const z = ZONES.find((zz) => zz.id === id);
  const c = toScreen((z.x1 + z.x2) / 2, (z.y1 + z.y2) / 2);
  camTarget = { x: c.x, y: c.y - 20, zoom: 1.6 };
  follow = null;
}
new ResizeObserver(resize).observe(wrap);
resize();
{ const c = toScreen(16, 16); cam.x = c.x; cam.y = c.y; cam.zoom = 0.95; clampCam(); }

let hoverAgent = null, selected = null, follow = null, camTarget = null;
const pointers = new Map();
let drag = null, pinch = null;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
function zoomAt(f, vx, vy) {
  const before = fromView(vx, vy);
  cam.zoom *= f; clampCam();
  const after = fromView(vx, vy);
  cam.x += before.x - after.x; cam.y += before.y - after.y; clampCam();
  camTarget = null;
}
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { const [p1, p2] = [...pointers.values()]; pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: cam.zoom }; drag = null; }
  else drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [p1, p2] = [...pointers.values()];
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const f = (pinch.zoom * d / pinch.d) / cam.zoom;
    zoomAt(f, (p1.x + p2.x) / 2 - r.left, (p1.y + p2.y) / 2 - r.top);
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) { cam.x = drag.cx - dx / cam.zoom; cam.y = drag.cy - dy / cam.zoom; clampCam(); follow = null; camTarget = null; canvas.style.cursor = 'grabbing'; }
    return;
  }
  hoverAgent = agentAt(e.clientX - r.left, e.clientY - r.top);
  canvas.style.cursor = hoverAgent ? 'pointer' : 'grab';
  const tip = $('#tooltip');
  const z = hoverAgent ? null : zoneAtView(e.clientX - r.left, e.clientY - r.top);
  if (z) {
    tip.hidden = false;
    tip.innerHTML = `<b>${z.icon} ${z.name}</b><span>${z.desc}</span>`;
    tip.style.left = Math.min(e.clientX - r.left + 14, cam.cw - 250) + 'px';
    tip.style.top = Math.min(e.clientY - r.top + 14, cam.ch - 80) + 'px';
  } else tip.hidden = true;
});
canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  const was = drag; drag = null;
  canvas.style.cursor = 'grab';
  if (!was || was.moved) return;
  const r = canvas.getBoundingClientRect();
  const a = agentAt(e.clientX - r.left, e.clientY - r.top);
  selectAgent(a);
  if (a) follow = a;
});
canvas.addEventListener('pointerleave', () => { hoverAgent = null; $('#tooltip').hidden = true; });
canvas.addEventListener('dblclick', () => { cam.zoom = minZoom(); const c = toScreen(20, 20); camTarget = { x: c.x, y: c.y, zoom: minZoom() }; follow = null; });

function agentScreen(a) { return toScreen(a.gx, a.gy); }
function agentAt(vx, vy) {
  const p = fromView(vx, vy);
  let best = null;
  for (const a of agents) {
    if (!a.present || a.hidden) continue;
    const s = agentScreen(a), top = s.y + a.ch.headTop(a.pose);
    if (p.x > s.x - 14 && p.x < s.x + 14 && p.y > top && p.y < s.y + 4) best = a;
  }
  return best;
}
function zoneAtView(vx, vy) {
  const p = fromView(vx, vy);
  const gx = p.y / 32 + p.x / 64, gy = p.y / 32 - p.x / 64;
  return ZONES.find((z) => gx >= z.x1 && gx < z.x2 && gy >= z.y1 && gy < z.y2) || null;
}

function draw(t) {
  if (!drawables) drawables = world.objects();
  const { dpr, zoom } = cam;
  const tint = world.tint(state.clock);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // latar pegunungan di luar dataran tinggi kampus, ikut jam dan kamera
  backdrop.draw(ctx, cam.cw, cam.ch, { camX: cam.x, camY: cam.y, zoom, clock: state.clock, night: tint.night, t });
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (cam.cw / 2 - cam.x * zoom), dpr * (cam.ch / 2 - cam.y * zoom));
  world.drawGround(ctx, t, state.clock);
  const info = {
    prayer: Object.fromEntries(['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].map((n) => [n, hhmm(state.pt[n])])),
    meeting: state.meeting,
    // meja yang cangkirnya sedang diangkat pemiliknya (supaya tidak tampak dua cangkir)
    mugAway: new Set(agents.filter((a) => a.present && !a.hidden && a.hold === 'mug').map((a) => a.desk === 'lead' ? '14,12' : `${Math.round(a.seat.gx + 0.15)},${Math.round(a.seat.gy - 0.5)}`)),
  };
  const list = drawables.slice();
  for (const a of agents) {
    if (!a.present || a.hidden) continue;
    list.push({ depth: a.gx + a.gy + a.depthBias, layer: 0.5, agent: a });
    // duduk di meja sendiri (mengetik / tidur): tangan digambar ulang tepat setelah meja
    const st = a.seat;
    if (st && st.overDepth != null && (a.pose === 'type' || a.pose === 'sleep' || a.seated) && Math.abs(a.gx - st.gx) + Math.abs(a.gy - st.gy) < 0.05) {
      list.push({ depth: st.overDepth, layer: 0.5, agent: a, overDesk: true });
    }
  }
  list.sort((p, q) => p.depth - q.depth || p.layer - q.layer);
  for (const d of list) {
    if (d.agent) {
      const a = d.agent, s = agentScreen(a);
      const moving = a.cur && a.cur.type === 'go' && a.route.length > 0;
      const wp = moving && a.walkPose;   // mis. jalan sambil membaca chat
      a.ch.draw(ctx, s.x, s.y, a.dir, moving ? (wp || 'walk') : a.pose, t, {
        talking: !!a.bubble, moving, speed: Math.min(2.5, 0.8 + state.speed * 0.2), selected: a === selected,
        hold: wp ? null : a.hold, emotion: a.emotion, overDesk: !!d.overDesk,
        sitting: a.seated && !moving ? true : undefined, barefoot: a.barefoot,
      });
    } else d.draw(ctx, t, state.clock, info);
  }
  world.drawOverlay(ctx, t, state.clock);
  // label nama & balon chat
  for (const a of agents) {
    const praying = a.mode === 'pray' && a.cur && a.cur.type === 'until' && a !== selected && a !== hoverAgent;
    if (!a.present || a.hidden || praying) { overlay.update(a.id, { visible: false }); continue; }
    const s = agentScreen(a);
    const moving = a.cur && a.cur.type === 'go' && a.route.length > 0;
    const v = toView(s.x, s.y + a.ch.headTop(moving ? 'walk' : a.seated ? 'sit' : a.pose) - 6);
    overlay.update(a.id, {
      x: v.x, y: v.y, visible: true, bubble: a.bubble ? a.bubble.text : null,
      progress: a.task && a.pose === 'type' ? a.task.progress : null,
      working: a.pose === 'type' && !a.bubble && !moving, selected: a === selected,
      scale: Math.max(0.6, Math.min(1.1, zoom)),
    });
    overlay.setZ(a.id, a === selected ? 999 : Math.round(a.gx + a.gy));
  }
}

// ---------- UI ----------
function updateHud() {
  const np = nextPrayer();
  let mins = np.t - state.clock; if (mins < 0) mins += 1440;
  const L = { subuh: 'Subuh', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' };
  hud.update(state.clock, {
    dateLabel: dateStr(), agenda: state.night ? 'Kantor tutup, malam hari' : state.agenda,
    next: { name: L[np.name], time: hhmm(np.t), minsLeft: Math.ceil(mins) }, speed: state.night ? 60 : state.speed,
  });
}
function updateStats() {
  $('#stat-present').textContent = `${present().length}/5`;
  $('#stat-done').textContent = state.done;
  $('#stat-coffee').textContent = state.coffee;
}
function statusOf(a) { return a.present ? a.status : a.status === 'Sudah pulang' ? 'Sudah pulang' : 'Belum datang'; }
function renderTeam() {
  const row = (a) => `<button class="member ${a === selected ? 'sel' : ''}" data-id="${a.id}">
    <span class="dot" style="background:${a.color}"></span>
    <span class="mname">${a.name}<small>${esc(a.role)} · ${esc(statusOf(a))}</small></span>
    <span class="badge ${a.present ? 'busy' : ''}">${a.present ? (a.mode === 'pray' ? 'Sholat' : a.task ? 'Bertugas' : 'Di kantor') : 'Di luar'}</span></button>`;
  $('#team').innerHTML = `<div class="chief">${row(budi)}</div><div class="sub">${agents.filter((a) => a !== budi).map(row).join('')}</div>`;
}
$('#team').addEventListener('click', (e) => { const b = e.target.closest('.member'); if (b) { const a = byId[b.dataset.id]; selectAgent(a); if (a.present) { follow = a; } } });

function renderSchedule() {
  const pt = state.pt;
  const L = { subuh: 'Subuh', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' };
  $('#schedule').innerHTML = `
    <div class="pt-card"><h4>🕌 Waktu sholat Jakarta · ${dateStr()}</h4>
      <div class="pt-grid">${Object.keys(L).map((n) => `<div data-p="${n}"><small>${L[n]}</small><b>${hhmm(pt[n])}</b></div>`).join('')}</div>
      <p class="note">Metode Kemenag RI (Subuh 20°, Isya 18°, Ashar Syafi'i, ihtiyath 2 menit).</p></div>
    <h4 class="sch-h">Jadwal harian (WIB)</h4>
    <ol class="sch">${AGENDA().map(([t, d]) => `<li data-t="${t}"><time>${t}</time><span>${d}</span></li>`).join('')}</ol>
    <p class="note">Disusun dari riset kebiasaan karyawan kantor Jakarta (docs/riset-kebiasaan-kantor.md).</p>`;
}
function highlightSchedule() {
  const lis = [...document.querySelectorAll('.sch li')];
  let cur = null;
  for (const li of lis) { const [h, m] = li.dataset.t.replace('±', '').split(':').map(Number); if (h * 60 + m <= state.clock) cur = li; }
  lis.forEach((li) => li.classList.toggle('now', li === cur && !state.night));
  const np = nextPrayer().name;
  document.querySelectorAll('.pt-grid div').forEach((d) => d.classList.toggle('next', d.dataset.p === np));
}
function renderLog() {
  if (!logDirty) return;
  logDirty = false;
  $('#log').innerHTML = state.log.map((l) => `<li class="${l.kind}"><time>${l.time}</time><p>${l.text}</p></li>`).join('');
}
function renderRooms() {
  $('#rooms').innerHTML = ZONES.map((z) => `<button class="room" data-id="${z.id}"><span class="ricon">${z.icon}</span><span><b>${z.name}</b><small>${z.desc}</small></span></button>`).join('');
  $('#rooms').addEventListener('click', (e) => { const b = e.target.closest('.room'); if (b) focusZone(b.dataset.id); });
}
function selectAgent(a) {
  selected = a;
  $('#profile').hidden = !a;
  if (a) renderProfile();
}
function renderProfile() {
  const a = selected;
  if (!a) return;
  const z = a.present ? ZONES.find((zz) => a.gx >= zz.x1 && a.gx < zz.x2 && a.gy >= zz.y1 && a.gy < zz.y2) : null;
  $('#profile').innerHTML = `
    <button class="close" aria-label="Tutup">×</button>
    <div class="phead"><span class="avatar" style="background:${a.color}">${a.name[0]}</span>
      <div><h3>${a.name}</h3><p class="model">${a.model}</p></div></div>
    <p class="role">${a.role}</p>
    <dl><dt>Atasan</dt><dd>${a.lead ? byId[a.lead].name : '— (Lead of Team)'}</dd><dt>Status</dt><dd>${esc(statusOf(a))}</dd>
    <dt>Lokasi</dt><dd>${a.present ? (z ? z.name : 'Di jalan kampus') : '-'}</dd>
    ${a.task ? `<dt>Tugas</dt><dd>${esc(a.task.title)}<div class="bar"><i style="width:${Math.round(a.task.progress * 100)}%;background:${a.color}"></i></div></dd>` : ''}</dl>
    <p class="bio">${a.bio}</p>
    <div class="skills">${a.skills.map((s) => `<span>${s}</span>`).join('')}</div>`;
  $('#profile .close').onclick = () => { selectAgent(null); follow = null; };
}
const sheet = $('#sheet');
const TAB_TITLES = { team: '👥 Tim', schedule: '📅 Jadwal', log: '📝 Aktivitas', rooms: '🏢 Fasilitas', zones: '🗺️ Lokasi', task: '✍️ Tugas untuk Budi' };
function openTab(tab) {
  const open = !!tab;
  sheet.hidden = !open;
  wrap.classList.toggle('sheet-open', open);
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + tab; });
  if (open) $('#sheet-title').textContent = TAB_TITLES[tab] || '';
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  openTab(!sheet.hidden && b.classList.contains('on') ? null : b.dataset.tab);
}));
$('#sheet-close').addEventListener('click', () => openTab(null));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') openTab(null); });
document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => {
  state.speed = Number(b.dataset.speed);
  document.querySelectorAll('.speed button').forEach((x) => x.classList.toggle('on', x === b));
}));
document.querySelectorAll('.zones button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.id === 'all') { const c = toScreen(20, 20); camTarget = { x: c.x, y: c.y, zoom: minZoom() }; follow = null; }
  else focusZone(b.dataset.id);
  openTab(null);
}));
$('#btn-skip').addEventListener('click', () => {
  const next = state.events.find((e) => e.label);
  fastForward(next ? next.t - 1 : state.clock + 30);
});
function fastForward(target) { let g = 0; while (state.clock < target && g++ < 8000) tick(0.25); }
$('#task-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#task-input');
  const text = input.value.trim();
  if (!text) return;
  const low = text.toLowerCase();
  const kw = KEYWORDS.find((k) => k.words.some((w) => low.includes(w)));
  state.userTasks.push({ t: text, by: kw ? (TASK_OWNER[kw.by] || 'sonnet') : pick(['opus', 'sonnet']) });
  log(`📥 Tugas darimu masuk ke meja Budi: <i>"${esc(text)}"</i>`, 'user');
  if (budi.mode === 'work') budi.nextMicro = state.clock;
  input.value = '';
});

// ---------- Mulai ----------
planDay();
renderRooms();
renderTeam();
log(`🏢 ${dateStr()}: kampus Kantor AI siap. Dzuhur ${hhmm(state.pt.dzuhur)}, Ashar ${hhmm(state.pt.ashar)}, Maghrib ${hhmm(state.pt.maghrib)} WIB.`, 'meeting');

let last = performance.now(), uiT = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  let dm = (real / REAL_SEC_PER_MIN) * (state.night ? 60 : state.speed);
  const pr = state.prayer;
  if (pr && state.clock >= pr.iqamah - 0.5 && state.clock < pr.end) {
    // sholat tidak ikut dipercepat: 1 menit = 9 detik nyata (5x/10x tetap sedikit lebih cepat)
    dm = Math.min(dm, real / (PRAY_SEC_PER_MIN / Math.max(1, state.speed / 2)));
  }
  while (dm > 0) { const d = Math.min(dm, 0.25); tick(d); dm -= d; }
  if (camTarget) {
    cam.x += (camTarget.x - cam.x) * 0.12; cam.y += (camTarget.y - cam.y) * 0.12; cam.zoom += (camTarget.zoom - cam.zoom) * 0.12; clampCam();
    if (Math.abs(camTarget.x - cam.x) < 1 && Math.abs(camTarget.zoom - cam.zoom) < 0.01) camTarget = null;
  } else if (follow && follow.present && !follow.hidden) {
    const s = agentScreen(follow);
    cam.x += (s.x - cam.x) * 0.08; cam.y += (s.y - 30 - cam.y) * 0.08;
    if (cam.zoom < 1.5) cam.zoom += (1.5 - cam.zoom) * 0.08;
    clampCam();
  }
  draw(now / 1000);
  updateHud();
  uiT += real;
  if (uiT > 0.3) { uiT = 0; updateStats(); renderTeam(); renderLog(); renderProfile(); highlightSchedule(); }
  requestAnimationFrame(frame);
}
document.fonts.ready.then(() => requestAnimationFrame(frame));

window.kantor = { state, agents, fastForward, cam, focusZone };
