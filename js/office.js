// Kantor AI: simulasi hari kerja di gedung 4 lantai (WIB), lengkap dengan jadwal istirahat dan sholat.
import { TEAM, TASKS, KEYWORDS } from './data.js';
import { W, H, FLOORS, CORE, ROOMS, DESKS, SPOTS } from './building/layout.js';
import { createBuilding } from './building/building.js';
import { createCharacter } from './building/characters.js';
import { Overlay } from './building/overlay.js';
import { prayerTimes, hhmm } from './building/prayer.js';

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Waktu ----------
const REAL_SEC_PER_MIN = 1.5;   // 1 menit kantor = 1,5 detik nyata pada kecepatan 1x
const WALK = 90;                // unit per menit kantor
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function jakartaToday() {
  const s = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  return new Date(s + 'T00:00:00');
}

const state = {
  date: jakartaToday(), clock: 7 * 60 + 15, speed: 2, day: 1,
  prayer: null, pt: null, events: [], agenda: 'Kantor belum buka',
  done: 0, coffee: 0, prayers: 0, meals: 0, log: [], night: false,
  userTasks: [],
};

// ---------- Agen ----------
const LEADS = ['opus', 'sonnet', 'haiku'];
const DESK_OF = { fable: 'ketua', security: 'server', haiku: 'resepsionis', opus: 'd0', plan: 'd1', sonnet: 'd4', dev: 'd5', design: 'd6', review: 'd7', explore: 'd2', docs: 'd3' };
const deskById = Object.fromEntries(DESKS.map((d) => [d.id, d]));
const FY = (level) => FLOORS[level].floorY;

const agents = TEAM.map((m, i) => {
  const d = deskById[DESK_OF[m.id]];
  return {
    ...m, idx: i, desk: d, ch: createCharacter(m),
    level: 0, x: SPOTS.entrance.x, y: FY(0), face: 1, pose: 'stand',
    present: false, hidden: true, queue: [], cur: null, route: [],
    hold: null, seat: null, emotion: 'neutral', bubble: null,
    task: null, mode: 'home', status: 'Belum datang', lembur: false,
    arrive: 0, nextMicro: 0,
  };
});
const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
const fable = byId.fable;

// ---------- Log ----------
function log(text, kind = '') {
  state.log.unshift({ time: hhmm(state.clock), text, kind });
  if (state.log.length > 120) state.log.pop();
  logDirty = true;
}
let logDirty = true;

function say(a, text, mins = 2) { a.bubble = { text, until: state.clock + mins }; }

// ---------- Rute antar lantai lewat tangga ----------
function buildRoute(a, level, x) {
  const pts = [];
  let l = a.level;
  while (l < level) { pts.push({ x: CORE.stairBottomX, y: FY(l), level: l }); pts.push({ x: CORE.stairTopX, y: FY(l + 1), level: l + 1 }); l++; }
  while (l > level) { pts.push({ x: CORE.stairTopX, y: FY(l), level: l }); pts.push({ x: CORE.stairBottomX, y: FY(l - 1), level: l - 1 }); l--; }
  pts.push({ x, y: FY(level), level });
  return pts;
}

// ---------- Aksi ----------
// go: {type:'go', level, x, face, status}
// do: {type:'do', pose, dur, face, hold, bubble, talk, emotion, seat, status, hide}
// until: {type:'until', cond, pose, poseFn, status, seat, hold}
// call: {type:'call', fn}
const go = (a, spot, status) => a.queue.push({ type: 'go', level: spot.level, x: spot.x + (spot.jitter ? rand(-spot.jitter, spot.jitter) : 0), face: spot.face, status });
const act = (a, o) => a.queue.push({ type: 'do', ...o });
const until = (a, o) => a.queue.push({ type: 'until', ...o });
const call = (a, fn) => a.queue.push({ type: 'call', fn });
function reset(a) { a.queue = []; a.cur = null; a.route = []; a.seat = null; a.hold = null; }

function deskSpot(a) { return { level: a.desk.level, x: a.desk.chairX, face: a.desk.face }; }
function goDesk(a, status = 'Kembali ke meja') { go(a, deskSpot(a), status); }

function startAction(a, c) {
  a.cur = c;
  if (c.status) a.status = c.status;
  if (c.type === 'go') {
    a.route = buildRoute(a, c.level, c.x);
    a.seat = null; a.pose = 'walk';
  } else if (c.type === 'do') {
    c.end = state.clock + c.dur;
    a.pose = c.pose; a.hold = c.hold ?? null; a.seat = c.seat ?? null;
    if (c.face) a.face = c.face;
    if (c.bubble) say(a, c.bubble, Math.min(c.dur, 3));
    if (c.emotion) a.emotion = c.emotion;
    if (c.hide) a.hidden = true;
  } else if (c.type === 'until') {
    if (c.dur) c.end = state.clock + c.dur;
    a.pose = c.pose || a.pose; a.seat = c.seat ?? null; a.hold = c.hold ?? null;
    if (c.face) a.face = c.face;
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
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.5) a.face = dx > 0 ? 1 : -1;
      if (d <= remain) { a.x = p.x; a.y = p.y; a.level = p.level; remain -= d; a.route.shift(); }
      else { a.x += (dx / d) * remain; a.y += (dy / d) * remain; remain = 0; }
    }
    if (!a.route.length) {
      if (c.face) a.face = c.face;
      a.pose = 'stand'; a.cur = null;
    }
  } else if (c.type === 'do') {
    if (state.clock >= c.end) { if (c.hide) a.hidden = false; a.cur = null; }
  } else if (c.type === 'until') {
    if (c.poseFn) a.pose = c.poseFn(a);
    if (c.tick) c.tick(a, dm);
    if ((c.end && state.clock >= c.end) || (c.cond && c.cond())) a.cur = null;
  }
}

// ---------- Tugas ----------
function newTask(a, title) {
  const pool = TASKS.filter((t) => t.by === a.id);
  return { title: title || (pool.length ? pick(pool).t : 'Membantu tim'), progress: 0, dur: rand(35, 80) };
}

// ---------- Mode kerja ----------
function workLoop(a) {
  // Duduk di meja dan mengetik sampai ada agenda lain
  goDesk(a, 'Menuju meja kerja');
  until(a, {
    pose: 'type', seat: 40, emotion: 'focused', status: 'Bekerja di meja',
    cond: () => false,
    tick: (ag, dm) => {
      if (ag.task) {
        ag.task.progress += dm / ag.task.dur;
        ag.status = `Mengerjakan: ${ag.task.title}`;
        if (ag.task.progress >= 1) finishTask(ag);
      }
      if (state.clock >= ag.nextMicro) { ag.nextMicro = state.clock + rand(18, 45); micro(ag); }
    },
  });
}

function setWork(a) {
  a.mode = 'work';
  reset(a);
  a.emotion = state.clock > 13 * 60 && state.clock < 14 * 60 ? 'tired' : 'focused';
  a.nextMicro = state.clock + rand(10, 40);
  workLoop(a);
}

function finishTask(a) {
  state.done++;
  log(`✅ <b>${a.name}</b> menyelesaikan <i>"${esc(a.task.title)}"</i>`, 'done');
  say(a, 'Selesai! ✅', 3);
  a.task = null;
}

// Kebiasaan kecil yang membuat karakter hidup (berdasarkan riset)
function micro(a) {
  if (a.mode !== 'work') return;
  const afternoon = state.clock > 13 * 60 && state.clock < 14.5 * 60;
  const r = Math.random();
  const plan = [];
  if (a === fable) { fableMicro(); return; }
  if (afternoon && r < 0.25) { plan.push(() => act(a, { pose: 'yawn', dur: 1.2, emotion: 'tired', status: 'Mengantuk setelah makan siang' })); }
  else if (r < 0.14) {
    const t = a.level >= 2 ? SPOTS.toilet3 : SPOTS.toilet0;
    plan.push(() => { go(a, { ...t, jitter: 6 }, 'Ke toilet'); act(a, { pose: 'stand', dur: 4, hide: true, status: 'Di toilet' }); });
  } else if (r < 0.28) {
    plan.push(() => act(a, { pose: 'stretch', dur: 1.5, emotion: 'happy', status: 'Peregangan', bubble: pick(['Pegel juga 🙆', 'Stretching dulu', '20-20-20 👀']) }));
  } else if (r < 0.42) {
    plan.push(() => act(a, { pose: 'drink', dur: 1.2, status: 'Minum air', hold: 'bottle', bubble: '💧 Minum dulu' }));
  } else if (r < 0.52) {
    plan.push(() => { go(a, { ...pick(SPOTS.window), jitter: 10 }, 'Telepon klien'); act(a, { pose: 'phone', dur: 4, status: 'Telepon klien', bubble: pick(['Halo, iya Pak…', 'Baik Bu, siap!', 'Oke, nanti saya kirim']) }); });
  } else if (r < 0.62 && a.desk.level === 2) {
    const other = pick(agents.filter((o) => o !== a && o.present && o.mode === 'work' && o.desk.level === 2 && o.level === 2));
    if (other) {
      plan.push(() => {
        go(a, { level: 2, x: other.desk.chairX - 30 * other.desk.face, face: other.desk.face }, `Ngobrol dengan ${other.name}`);
        act(a, { pose: 'talk', dur: 3, talk: true, status: `Diskusi dengan ${other.name}`, bubble: pick(['Bisa bantu cek ini?', 'Gimana progresnya?', 'Nanti makan bareng ya', 'Ada ide nih 💡']) });
        call(a, () => say(other, pick(['Boleh! 👍', 'Aman, lancar', 'Siap!', 'Wah menarik']), 2));
      });
    }
  } else if (r < 0.7 && a.desk.level === 2) {
    plan.push(() => { go(a, SPOTS.printer, 'Ambil hasil print'); act(a, { pose: 'stand', dur: 1.5, hold: 'paper', status: 'Di printer' }); });
  } else if (r < 0.76 && a.desk.level === 2) {
    plan.push(() => { go(a, SPOTS.kanban, 'Update papan kanban'); act(a, { pose: 'present', dur: 2, status: 'Update kanban', bubble: 'Pindah ke DONE ✅' }); });
  } else if (r < 0.84) {
    plan.push(() => act(a, { pose: 'phone', dur: 1, status: 'Cek HP', bubble: pick(['📱 Cek chat grup', '📱 Notif email']) }));
  } else return;
  reset(a);
  plan.forEach((f) => f());
  workLoop(a);
}

function fableMicro() {
  const a = fable;
  const r = Math.random();
  reset(a);
  if (state.userTasks.length || r < 0.45) {
    // Panggil anggota ke ruang ketua untuk memberi tugas
    const req = state.userTasks.shift();
    let target = null;
    if (req) target = byId[req.by];
    if (!target || !target.present || target.mode !== 'work') target = pick(agents.filter((o) => o !== a && o.present && o.mode === 'work' && !o.task && o.id !== 'haiku'));
    if (target) {
      const task = newTask(target, req && req.t);
      log(`📋 <b>Fable 5.2</b> memanggil <b>${target.name}</b> untuk tugas <i>"${esc(task.title)}"</i>${req ? ' (tugas darimu)' : ''}`, 'assign');
      say(a, `${target.name}, ke ruangan saya ya`, 3);
      reset(target);
      go(target, { ...pick(SPOTS.ketuaGuest), face: 1 }, 'Dipanggil Ketua');
      act(target, { pose: 'stand', dur: 3, talk: true, status: 'Menerima briefing', bubble: 'Siap, Ketua! 🫡' });
      call(target, () => { target.task = task; say(fable, `📋 ${task.title}`, 3); });
      call(target, () => { target.mode = 'work'; workLoop(target); });
      target.mode = 'briefing';
    }
  } else if (r < 0.7) {
    const t = pick(agents.filter((o) => o !== a && o.present && o.mode === 'work' && o.level === 2));
    if (t) {
      go(a, { level: 2, x: t.desk.chairX - 30 * t.desk.face, face: t.desk.face }, `Inspeksi ke ${t.name}`);
      act(a, { pose: 'talk', dur: 3, talk: true, status: 'Memantau tim', bubble: pick([`Mantap, ${t.name}! 👍`, 'Ada kendala?', 'Lanjutkan ya 💪']) });
      call(a, () => say(t, 'Siap, Ketua!', 2));
    }
  } else {
    act(a, { pose: 'phone', dur: 4, status: 'Telepon investor', bubble: 'Halo, Pak Investor 📞' });
  }
  a.mode = 'work';
  workLoop(a);
}

// ---------- Agenda harian ----------
function seatOnSpot(spot) { return { level: spot.level, x: spot.x, face: spot.face }; }

function arrive(a) {
  a.present = true; a.hidden = false; a.level = 0; a.x = SPOTS.entrance.x - 20; a.y = FY(0);
  a.mode = 'arrive'; a.emotion = 'happy'; reset(a);
  log(`🚪 <b>${a.name}</b> tiba di kantor`, 'arrive');
  go(a, SPOTS.absen, 'Absen masuk');
  act(a, { pose: 'stand', dur: 1.2, face: -1, status: 'Absen sidik jari', bubble: pick(['Absen dulu ✅', 'Pagi semua! ☀️']) });
  if (chance(0.45) && a.id !== 'haiku') {
    go(a, { ...pick(SPOTS.coffee), jitter: 8 }, 'Ambil kopi pagi');
    act(a, { pose: 'drink', dur: 3, hold: 'coffee', status: 'Ngopi pagi di pantry', bubble: '☕ Kopi dulu' });
    call(a, () => { state.coffee++; });
  }
  call(a, () => {
    if (a.mode !== 'arrive') return;
    a.mode = 'work';
    a.nextMicro = state.clock + rand(15, 40);
    workLoop(a);
  });
}

function briefing() {
  state.agenda = 'Briefing pagi di Ruang Rapat';
  log('📣 <b>Briefing pagi</b> dimulai di Ruang Rapat', 'meeting');
  const seats = [...SPOTS.rapatSeats], stands = [...SPOTS.rapatStand];
  for (const a of present()) {
    reset(a); a.mode = 'meeting';
    if (a === fable) {
      go(a, SPOTS.presenter, 'Memimpin briefing');
      until(a, { pose: 'present', status: 'Memimpin briefing', cond: () => state.clock >= 8 * 60 + 33, talk: true });
    } else {
      const s = seats.length ? seats.shift() : stands.shift() || SPOTS.rapatStand[0];
      go(a, seatOnSpot(s), 'Menuju briefing');
      until(a, { pose: s.pose === 'sit' ? 'sit' : 'stand', seat: s.pose === 'sit' ? 40 : null, status: 'Ikut briefing pagi', cond: () => state.clock >= 8 * 60 + 33 });
    }
    call(a, () => setWork(a));
  }
  const lines = [['fable', 'Selamat pagi tim! Target hari ini 🎯'], ['opus', 'Arsitektur aman 👍'], ['sonnet', 'Fitur baru siap rilis 🚀'], ['haiku', 'Ada 3 klien baru 📬'], ['security', 'Server stabil 🔒'], ['fable', 'Semangat semuanya! 💪']];
  lines.forEach(([id, text], i) => schedule(8 * 60 + 17 + i * 2.5, () => byId[id].present && say(byId[id], text, 2.3)));
}

function breakTime(kind) {
  const coffee = kind === 'coffee';
  state.agenda = coffee ? 'Coffee break pagi' : 'Ngopi & ngemil sore';
  log(coffee ? '☕ <b>Coffee break</b>: tim turun ke pantry' : '🍪 <b>Ngopi sore</b> di pantry', 'break');
  const seats = [...SPOTS.dining].sort(() => Math.random() - 0.5);
  for (const a of present()) {
    if (a.id === 'haiku' && chance(0.5)) continue; // resepsionis kadang tetap jaga
    if (a.mode !== 'work') continue;
    reset(a); a.mode = 'break';
    go(a, { ...pick(SPOTS.coffee), jitter: 10 }, 'Ambil kopi');
    act(a, { pose: 'drink', dur: 2, hold: 'coffee', status: 'Bikin kopi' });
    call(a, () => { state.coffee++; });
    const s = seats.shift();
    go(a, seatOnSpot(s), 'Duduk di kantin');
    const end = state.clock + (coffee ? 14 : 16);
    until(a, {
      pose: 'sit', seat: 40, hold: coffee ? 'coffee' : 'food', emotion: 'happy', status: coffee ? 'Ngopi bareng tim' : 'Ngemil sore', cond: () => state.clock >= end,
      tick: (ag) => { if (!ag.bubble && chance(0.02)) say(ag, pick(['Weekend ke mana? 😄', 'Kopinya enak 👌', 'Gorengan habis 😅', 'Haha iya bener', 'Proyek lancar?']), 1.5); },
    });
    call(a, () => setWork(a));
  }
}

// ---------- Sholat berjamaah ----------
function prayerSteps(rakaat) {
  const s = [];
  for (let r = 1; r <= rakaat; r++) {
    s.push(['pray_qiyam', r === 1 ? 1.2 : 0.8], ['pray_ruku', 0.3], ['pray_qiyam', 0.2], ['pray_sujud', 0.3], ['pray_duduk', 0.2], ['pray_sujud', 0.3]);
    if (r === 2 && rakaat > 2) s.push(['pray_duduk', 0.7]);
  }
  s.push(['pray_duduk', 0.9], ['pray_salam', 0.4]);
  return s;
}

function startPrayer(name, adzan, rakaat) {
  const label = { dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib' }[name];
  state.agenda = `Bersiap sholat ${label}: wudhu`;
  log(`🕌 Menjelang <b>${label}</b> (${hhmm(adzan)}): tim bersiap wudhu`, 'pray');
  const steps = prayerSteps(rakaat);
  const iqamah = adzan + 7;
  const total = steps.reduce((t, s) => t + s[1], 0);
  state.prayer = { name, label, adzan, iqamah, steps, end: iqamah + total, dzikirEnd: iqamah + total + 3 };
  schedule(adzan, () => { state.agenda = `Adzan ${label}`; log(`📢 Adzan <b>${label}</b> berkumandang`, 'pray'); });
  schedule(iqamah, () => { state.agenda = `Sholat ${label} berjamaah`; log(`🤲 Sholat <b>${label}</b> berjamaah dimulai, imam <b>Fable 5.2</b>`, 'pray'); });
  schedule(state.prayer.end, () => { state.agenda = `Dzikir & doa setelah ${label}`; state.prayers++; });
  let slot = 0;
  const people = present().sort((a, b) => (a === fable ? -1 : b === fable ? 1 : 0));
  for (const a of people) {
    reset(a); a.mode = 'pray'; a.task && (a.taskPaused = true);
    const tap = SPOTS.wudhu[slot % SPOTS.wudhu.length];
    go(a, { ...tap, jitter: 5 }, 'Menuju tempat wudhu');
    act(a, { pose: 'wudhu', dur: 2.5, status: 'Berwudhu', face: 1 });
    const spot = a === fable ? SPOTS.imam : { level: 3, x: 945 + (slot - (fable.present ? 0 : 0)) * 32, face: -1 };
    if (a !== fable) slot++;
    go(a, spot, 'Menuju shaf');
    until(a, {
      status: `Sholat ${label} berjamaah`, face: -1,
      poseFn: () => prayerPose(),
      cond: () => state.clock >= state.prayer.dzikirEnd,
    });
    call(a, () => afterPrayer(a, name));
  }
}

function prayerPose() {
  const p = state.prayer;
  if (!p) return 'stand';
  const c = state.clock;
  if (c < p.iqamah) return 'pray_duduk';
  if (c >= p.end) return 'pray_duduk';
  let t = p.iqamah;
  for (const [pose, d] of p.steps) { if (c < t + d) return pose; t += d; }
  return 'pray_duduk';
}

function afterPrayer(a, name) {
  if (name === 'dzuhur') lunch(a);
  else if (name === 'maghrib') goHome(a);
  else setWork(a);
}

function lunch(a) {
  a.mode = 'lunch';
  state.agenda = 'Istirahat makan siang';
  go(a, { ...pick(SPOTS.buffet), jitter: 8 }, 'Ambil makan siang');
  act(a, { pose: 'stand', dur: 2.5, hold: 'food', status: 'Antre prasmanan', bubble: pick(['Menu apa hari ini? 🍛', 'Soto ayam! 😋', 'Nasi goreng aja']) });
  const free = SPOTS.dining.filter((s) => !agents.some((o) => o.lunchSeat === s));
  const s = pick(free.length ? free : SPOTS.dining);
  a.lunchSeat = s;
  go(a, seatOnSpot(s), 'Cari tempat duduk');
  until(a, {
    pose: 'eat', seat: 40, emotion: 'happy', status: 'Makan siang bareng tim', dur: rand(18, 24), cond: () => state.clock >= 13 * 60 - 6,
    tick: (ag) => { if (!ag.bubble && chance(0.015)) say(ag, pick(['Enak banget 😋', 'Habis ini pingpong?', 'Kenyang…', 'Ceritanya lucu 😂']), 1.5); },
  });
  call(a, () => { a.lunchSeat = null; state.meals++; afterLunch(a); });
}

function afterLunch(a) {
  if (state.clock >= 12 * 60 + 55) { setWork(a); return; }
  const r = Math.random();
  const ping = SPOTS.pingpong.find((s) => !agents.some((o) => o.leisure === s));
  if (ping && r < 0.3) {
    a.leisure = ping;
    go(a, seatOnSpot(ping), 'Main pingpong');
    until(a, { pose: 'pingpong', emotion: 'happy', status: 'Main pingpong 🏓', cond: () => state.clock >= 13 * 60 - 3 });
  } else if (r < 0.5) {
    const s = SPOTS.lounge.find((sp) => !agents.some((o) => o.leisure === sp));
    if (s) { a.leisure = s; go(a, seatOnSpot(s), 'Santai di lounge'); until(a, { pose: 'sit', seat: 34, status: 'Rebahan di lounge', cond: () => state.clock >= 13 * 60 - 3 }); }
  } else if (r < 0.68) {
    const s = pick(SPOTS.perpus);
    a.leisure = s;
    go(a, { ...seatOnSpot(s), jitter: 10 }, 'Ke perpustakaan');
    until(a, { pose: 'read', hold: 'book', status: 'Membaca buku', cond: () => state.clock >= 13 * 60 - 3 });
  } else if (r < 0.85 && a.desk.level === 2) {
    goDesk(a, 'Kembali ke meja');
    until(a, { pose: 'sleep', seat: 40, emotion: 'tired', status: 'Tidur siang sebentar 😴', cond: () => state.clock >= 13 * 60 - 1 });
  } else {
    go(a, { ...pick(SPOTS.window), jitter: 12 }, 'Telepon keluarga');
    until(a, { pose: 'phone', status: 'Telepon keluarga', cond: () => state.clock >= 13 * 60 - 3 });
  }
  call(a, () => { a.leisure = null; setWork(a); });
}

function teamMeeting() {
  state.agenda = 'Rapat ketua tim (14:00)';
  log('📊 <b>Rapat ketua tim</b>: Fable 5.2 bersama Opus, Sonnet, dan Haiku', 'meeting');
  const group = [fable, ...LEADS.map((id) => byId[id])].filter((a) => a.present);
  const seats = [...SPOTS.rapatSeats];
  for (const a of group) {
    reset(a); a.mode = 'meeting';
    if (a === fable) { go(a, SPOTS.presenter, 'Memimpin rapat'); until(a, { pose: 'present', status: 'Memimpin rapat ketua tim', cond: () => state.clock >= 14 * 60 + 30 }); }
    else { const s = seats.shift(); go(a, seatOnSpot(s), 'Menuju rapat'); until(a, { pose: 'sit', seat: 40, status: 'Rapat ketua tim', cond: () => state.clock >= 14 * 60 + 30 }); }
    call(a, () => setWork(a));
  }
  [['fable', 'Progres per divisi?'], ['opus', 'Arsitektur 80% ✅'], ['sonnet', '2 fitur sudah review'], ['haiku', 'Klien puas 😊'], ['fable', 'Bagus, lanjutkan!']]
    .forEach(([id, text], i) => schedule(14 * 60 + 8 + i * 3, () => byId[id].present && byId[id].mode === 'meeting' && say(byId[id], text, 2.5)));
}

function wrapUp() {
  state.agenda = 'Wrap-up & laporan harian';
  log('📝 <b>Wrap-up</b>: rapikan meja dan kirim laporan harian', 'meeting');
  for (const a of present()) {
    if (a.mode !== 'work') continue;
    reset(a);
    if (LEADS.includes(a.id)) {
      a.mode = 'report';
      go(a, { ...pick(SPOTS.ketuaGuest), jitter: 6 }, 'Lapor ke Ketua');
      act(a, { pose: 'talk', dur: 4, talk: true, status: 'Laporan harian ke Ketua', bubble: 'Laporan hari ini, Ketua 📋' });
      call(a, () => say(fable, 'Terima kasih, kerja bagus! 🙌', 2.5));
      call(a, () => setWork(a));
    } else if (a !== fable) {
      a.mode = 'work';
      goDesk(a);
      act(a, { pose: 'stand', dur: 3, status: 'Merapikan meja', bubble: pick(['Rapikan meja dulu 🧹', 'Kirim laporan harian 📨']) });
      workLoop(a);
    } else setWork(a);
  }
}

function goHome(a, delay = 0) {
  reset(a); a.mode = 'leaving';
  if (delay) act(a, { pose: 'type', seat: 40, dur: delay, status: 'Menyelesaikan pekerjaan' });
  go(a, SPOTS.absen, 'Absen pulang');
  act(a, { pose: 'stand', dur: 1, face: -1, status: 'Absen pulang' });
  go(a, { level: 0, x: SPOTS.entrance.x - 10 }, 'Pulang');
  act(a, { pose: 'wave', dur: 1, face: -1, bubble: 'Sampai besok! 👋', status: 'Pulang' });
  call(a, () => { a.present = false; a.hidden = true; a.mode = 'home'; a.status = 'Sudah pulang'; log(`🏠 <b>${a.name}</b> pulang`, 'home'); });
}

function pulang() {
  state.agenda = 'Jam pulang kantor';
  log('🔔 <b>17:00</b>: jam kerja selesai', 'meeting');
  const pool = agents.filter((a) => a.present && !a.lembur);
  const gymGoers = pool.filter((a) => a !== fable).sort(() => Math.random() - 0.5).slice(0, 2);
  for (const a of pool) {
    if (gymGoers.includes(a)) {
      reset(a); a.mode = 'gym';
      const s = SPOTS.gym[gymGoers.indexOf(a)];
      go(a, seatOnSpot(s), 'Olahraga sore');
      act(a, { pose: s.pose, dur: rand(20, 30), status: 'Olahraga di Pojok Olahraga', emotion: 'happy', bubble: '🏃 Biar sehat!', seat: s.pose === 'cycle' ? 40 : null });
      call(a, () => goHome(a));
    } else goHome(a, rand(0, 18));
  }
  const lembur = agents.filter((a) => a.lembur && a.present);
  if (lembur.length) log(`🌙 Lembur hari ini: ${lembur.map((a) => `<b>${a.name}</b>`).join(', ')}`, 'meeting');
}

// ---------- Penjadwal ----------
function schedule(t, fn, label) {
  const e = { t, fn, label };
  const i = state.events.findIndex((x) => x.t > t);
  if (i < 0) state.events.push(e); else state.events.splice(i, 0, e);
}
const present = () => agents.filter((a) => a.present);

function planDay() {
  state.events = [];
  state.pt = prayerTimes(state.date);
  const pt = state.pt;
  for (const a of agents) {
    a.present = false; a.hidden = true; a.mode = 'home'; a.task = null; a.lembur = false; reset(a);
    a.arrive = a.id === 'haiku' ? 7 * 60 + 25 : a.id === 'security' ? 7 * 60 + 28 : 7 * 60 + 30 + rand(0, 27);
    schedule(a.arrive, () => arrive(a));
  }
  ['security', 'dev', 'fable'].forEach((id) => { byId[id].lembur = true; });
  state.agenda = 'Karyawan mulai berdatangan';
  schedule(7 * 60 + 25, () => { state.agenda = 'Karyawan berdatangan & absen'; });
  schedule(8 * 60, () => { state.agenda = 'Jam kerja dimulai'; log('🕗 <b>08:00</b>: jam kerja dimulai', 'meeting'); });
  schedule(8 * 60 + 12, briefing, 'Briefing pagi');
  schedule(8 * 60 + 35, () => { state.agenda = 'Kerja fokus'; });
  schedule(10 * 60, () => breakTime('coffee'), 'Coffee break');
  schedule(10 * 60 + 18, () => { state.agenda = 'Kerja fokus'; });
  schedule(pt.dzuhur - 12, () => startPrayer('dzuhur', pt.dzuhur, 4), 'Sholat Dzuhur');
  schedule(13 * 60, () => { state.agenda = 'Kerja sesi siang'; log('🕐 <b>13:00</b>: kembali bekerja', 'meeting'); });
  schedule(14 * 60, teamMeeting, 'Rapat ketua tim');
  schedule(14 * 60 + 30, () => { state.agenda = 'Kerja sesi siang'; });
  schedule(pt.ashar - 10, () => startPrayer('ashar', pt.ashar, 4), 'Sholat Ashar');
  schedule(pt.ashar + 25, () => { state.agenda = 'Kerja sesi sore'; });
  schedule(16 * 60 + 20, () => breakTime('snack'), 'Ngopi sore');
  schedule(16 * 60 + 38, () => { state.agenda = 'Kerja sesi sore'; });
  schedule(16 * 60 + 45, wrapUp, 'Wrap-up');
  schedule(17 * 60, pulang, 'Pulang');
  schedule(17 * 60 + 25, () => { state.agenda = 'Lembur'; });
  schedule(pt.maghrib - 12, () => {
    const p = present();
    if (p.length) startPrayer('maghrib', pt.maghrib, 3);
  }, 'Sholat Maghrib (lembur)');
  state.events.sort((a, b) => a.t - b.t);
  renderSchedule();
}

const AGENDA = () => {
  const pt = state.pt;
  return [
    ['07:30', 'Datang, absen sidik jari, ngopi pagi'],
    ['08:00', 'Jam kerja dimulai'],
    ['08:15', 'Briefing pagi di Ruang Rapat'],
    ['08:35', 'Kerja fokus'],
    ['10:00', 'Coffee break di pantry'],
    ['10:18', 'Kerja fokus'],
    [hhmm(pt.dzuhur - 12), 'Wudhu, lalu sholat Dzuhur berjamaah'],
    ['±12:15', 'Makan siang di kantin, lalu santai'],
    ['13:00', 'Kerja sesi siang'],
    ['14:00', 'Rapat ketua tim'],
    [hhmm(pt.ashar - 10), 'Wudhu, lalu sholat Ashar berjamaah'],
    ['16:20', 'Ngopi & ngemil sore'],
    ['16:45', 'Wrap-up, laporan ke Ketua'],
    ['17:00', 'Pulang (sebagian olahraga dulu)'],
    [hhmm(pt.maghrib - 12), 'Tim lembur sholat Maghrib, lalu pulang'],
  ];
};

function runEvents() {
  while (state.events.length && state.events[0].t <= state.clock) {
    const e = state.events.shift();
    e.fn();
  }
}

// ---------- Simulasi ----------
function tick(dm) {
  state.clock += dm;
  runEvents();
  if (state.prayer && state.clock > state.prayer.dzikirEnd + 1) state.prayer = null;
  for (const a of agents) step(a, dm);
  // Malam: kalau semua sudah pulang, percepat ke pagi berikutnya
  const anyone = agents.some((a) => a.present);
  state.night = !anyone && (state.clock > 18 * 60 || state.clock < 7 * 60 + 15);
  if (state.clock >= 24 * 60) {
    state.clock -= 24 * 60;
    state.date = new Date(state.date.getTime() + 86400000);
    state.day++;
    log(`🌅 Hari baru: ${dateStr()}`, 'meeting');
  }
  if (!anyone && state.clock >= 7 * 60 + 10 && state.clock < 7 * 60 + 20 && !state.events.length) planDay();
}

function dateStr() {
  const d = state.date;
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

// ---------- Tampilan ----------
const wrap = $('.canvas-wrap');
const canvas = document.createElement('canvas');
canvas.id = 'office';
wrap.prepend(canvas);
const ctx = canvas.getContext('2d');
const building = createBuilding();
const overlay = new Overlay(wrap);
agents.forEach((a) => overlay.add(a.id, { name: a.name, color: a.color }));

const CACHE = 2.5;
const staticCanvas = document.createElement('canvas');
staticCanvas.width = W * CACHE; staticCanvas.height = H * CACHE;
{ const sc = staticCanvas.getContext('2d'); sc.scale(CACHE, CACHE); building.drawStatic(sc); }

let view = { zoom: 1, px: 0, py: 0, s: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0 };
function resize() {
  const r = wrap.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
  view.dpr = dpr; view.cw = r.width; view.ch = r.height;
  updateView();
}
function updateView() {
  const base = Math.min(view.cw / W, view.ch / H);
  view.s = base * view.zoom;
  const ww = W * view.s, hh = H * view.s;
  // batasi geser agar gedung tetap terlihat
  const maxX = Math.max(0, (ww - view.cw) / 2), maxY = Math.max(0, (hh - view.ch) / 2);
  view.px = Math.max(-maxX, Math.min(maxX, view.px));
  view.py = Math.max(-maxY, Math.min(maxY, view.py));
  view.ox = (view.cw - ww) / 2 + view.px;
  view.oy = (view.ch - hh) / 2 + view.py;
}
new ResizeObserver(resize).observe(wrap);
resize();

function zoomAt(f, cx, cy) {
  const wx = (cx - view.ox) / view.s, wy = (cy - view.oy) / view.s;
  view.zoom = Math.max(1, Math.min(4, view.zoom * f));
  const base = Math.min(view.cw / W, view.ch / H);
  view.s = base * view.zoom;
  view.px = cx - wx * view.s - (view.cw - W * view.s) / 2;
  view.py = cy - wy * view.s - (view.ch - H * view.s) / 2;
  updateView();
}
function focusFloor(level) {
  const y = FY(level) - 114;
  view.zoom = 2.2; updateView();
  view.px = 0;
  view.py = -(y * view.s - H * view.s / 2);
  updateView();
}

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, px: view.px, py: view.py, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) { view.px = drag.px + dx; view.py = drag.py + dy; updateView(); follow = null; }
    return;
  }
  hoverAgent = agentAt(mx, my);
  const room = hoverAgent ? null : roomAt(mx, my);
  canvas.style.cursor = hoverAgent ? 'pointer' : 'grab';
  const tip = $('#tooltip');
  if (room) {
    tip.hidden = false;
    tip.innerHTML = `<b>${room.icon} ${room.name}</b><span>${room.desc}</span>`;
    tip.style.left = Math.min(mx + 14, view.cw - 250) + 'px';
    tip.style.top = Math.min(my + 14, view.ch - 80) + 'px';
  } else tip.hidden = true;
});
canvas.addEventListener('pointerup', (e) => {
  const was = drag; drag = null;
  if (was && was.moved) return;
  const r = canvas.getBoundingClientRect();
  const a = agentAt(e.clientX - r.left, e.clientY - r.top);
  selectAgent(a);
});
canvas.addEventListener('pointerleave', () => { hoverAgent = null; $('#tooltip').hidden = true; });
canvas.addEventListener('dblclick', () => { view.zoom = 1; view.px = view.py = 0; updateView(); follow = null; });

let hoverAgent = null, selected = null, follow = null;
function agentAt(mx, my) {
  const wx = (mx - view.ox) / view.s, wy = (my - view.oy) / view.s;
  let best = null;
  for (const a of agents) {
    if (a.hidden || !a.present) continue;
    const top = a.y + a.ch.headTop(a.pose);
    if (wx > a.x - 18 && wx < a.x + 18 && wy > top && wy < a.y + 4) best = a;
  }
  return best;
}
function roomAt(mx, my) {
  const wx = (mx - view.ox) / view.s, wy = (my - view.oy) / view.s;
  return ROOMS.find((r) => wx >= r.x1 && wx <= r.x2 && wy <= FY(r.level) && wy >= FY(r.level) - 228) || null;
}

function draw(t) {
  const { dpr, s, ox, oy } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, view.cw, view.ch);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  building.drawBackground(ctx, state.clock);
  ctx.drawImage(staticCanvas, 0, 0, W, H);
  const pt = state.pt;
  const info = {
    prayer: { subuh: hhmm(pt.subuh), dzuhur: hhmm(pt.dzuhur), ashar: hhmm(pt.ashar), maghrib: hhmm(pt.maghrib), isya: hhmm(pt.isya) },
    nextPrayer: nextPrayer().name,
  };
  building.drawLive(ctx, t, state.clock, info);
  const vis = agents.filter((a) => a.present && !a.hidden).sort((a, b) => a.idx - b.idx);
  for (const a of vis) {
    const moving = a.cur && a.cur.type === 'go' && a.route.length > 0;
    const talking = !!a.bubble || (a.cur && a.cur.talk);
    a.ch.draw(ctx, a.x, a.y, a.face, moving ? 'walk' : a.pose, t, {
      talking, moving, speed: Math.min(3, state.speed * 0.75), selected: a === selected,
      hold: a.hold, emotion: a.emotion, seat: a.seat ?? undefined,
    });
  }
  building.drawForeground(ctx, t, state.clock);
  ctx.restore();
  // label HTML
  for (const a of agents) {
    const praying = a.mode === 'pray' && a.cur && a.cur.type === 'until' && a !== selected && a !== hoverAgent;
    const visible = a.present && !a.hidden && !praying;
    if (!visible) { overlay.update(a.id, { visible: false }); continue; }
    const moving = a.cur && a.cur.type === 'go' && a.route.length > 0;
    const top = a.y + a.ch.headTop(moving ? 'walk' : a.pose) - 4;
    overlay.update(a.id, {
      x: ox + a.x * s, y: oy + top * s, visible: true,
      bubble: a.bubble ? a.bubble.text : null,
      progress: a.task && a.pose === 'type' ? a.task.progress : null,
      working: a.pose === 'type' && !a.bubble && !moving,
      selected: a === selected,
      scale: Math.max(0.6, Math.min(1.1, s / 0.9)),
    });
    overlay.setZ(a.id, a === selected ? 999 : a.idx);
  }
}

function nextPrayer() {
  const pt = state.pt;
  const list = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].map((n) => ({ name: n, t: pt[n] }));
  return list.find((p) => p.t > state.clock) || list[0];
}

// ---------- UI ----------
const PRAYER_LABEL = { subuh: 'Subuh', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' };
function updateStats() {
  $('#stat-clock').textContent = hhmm(state.clock);
  $('#stat-date').textContent = dateStr();
  $('#stat-agenda').textContent = state.night ? 'Kantor tutup, malam hari' : state.agenda;
  const np = nextPrayer();
  let mins = np.t - state.clock; if (mins < 0) mins += 1440;
  $('#stat-prayer').textContent = `${PRAYER_LABEL[np.name]} ${hhmm(np.t)}`;
  $('#stat-prayer-in').textContent = mins < 60 ? `${Math.ceil(mins)} menit lagi` : `${Math.floor(mins / 60)} jam ${Math.ceil(mins % 60)} menit lagi`;
  $('#stat-done').textContent = state.done;
  $('#stat-present').textContent = `${present().length}/11`;
  $('#stat-coffee').textContent = state.coffee;
}

function renderTeam() {
  const row = (a) => `<button class="member ${a === selected ? 'sel' : ''}" data-id="${a.id}">
    <span class="dot" style="background:${a.color}"></span>
    <span class="mname">${a.name}<small>${esc(a.present ? a.status : a.status === 'Sudah pulang' ? 'Sudah pulang' : 'Belum datang')}</small></span>
    <span class="badge ${a.present ? 'busy' : ''}">${a.present ? (a.mode === 'pray' ? 'Sholat' : a.task ? 'Bertugas' : 'Di kantor') : 'Di luar'}</span></button>`;
  const div = (lead, name) => `<div class="division"><h4>${name}</h4>${row(lead)}<div class="sub">${agents.filter((a) => a.lead === lead.id).map(row).join('')}</div></div>`;
  $('#team').innerHTML = `<div class="chief">${row(fable)}</div>${div(byId.opus, 'Divisi Arsitektur')}${div(byId.sonnet, 'Divisi Engineering')}${div(byId.haiku, 'Divisi Operasional')}`;
}
$('#team').addEventListener('click', (e) => { const b = e.target.closest('.member'); if (b) { const a = byId[b.dataset.id]; selectAgent(a); if (a.present) followAgent(a); } });

function renderSchedule() {
  const pt = state.pt;
  const items = AGENDA();
  $('#schedule').innerHTML = `
    <div class="pt-card"><h4>🕌 Waktu sholat Jakarta · ${dateStr()}</h4>
      <div class="pt-grid">${['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].map((n) => `<div data-p="${n}"><small>${PRAYER_LABEL[n]}</small><b>${hhmm(pt[n])}</b></div>`).join('')}</div>
      <p class="note">Dihitung dengan metode Kemenag RI (Subuh 20°, Isya 18°, Ashar Syafi'i, ihtiyath 2 menit).</p></div>
    <h4 class="sch-h">Jadwal harian (WIB)</h4>
    <ol class="sch">${items.map(([t, d]) => `<li data-t="${t}"><time>${t}</time><span>${d}</span></li>`).join('')}</ol>
    <p class="note">Disusun dari riset kebiasaan karyawan kantor Jakarta dan aturan jam kerja. Lihat <code>docs/riset-kebiasaan-kantor.md</code>.</p>`;
}
function highlightSchedule() {
  const lis = [...document.querySelectorAll('.sch li')];
  let cur = null;
  for (const li of lis) {
    const t = li.dataset.t.replace('±', '');
    const [h, m] = t.split(':').map(Number);
    if (h * 60 + m <= state.clock) cur = li;
  }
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
  $('#rooms').innerHTML = [3, 2, 1, 0].map((lv) => `<h4 class="sch-h">${FLOORS[lv].name}</h4>` + ROOMS.filter((r) => r.level === lv).map((r) =>
    `<button class="room" data-level="${r.level}"><span class="ricon">${r.icon}</span><span><b>${r.name}</b><small>${r.desc}</small></span></button>`).join('')).join('');
  $('#rooms').addEventListener('click', (e) => { const b = e.target.closest('.room'); if (b) focusFloor(Number(b.dataset.level)); });
}

function selectAgent(a) {
  selected = a;
  const card = $('#profile');
  if (!a) { card.hidden = true; return; }
  card.hidden = false;
  renderProfile();
}
function followAgent(a) { follow = a; view.zoom = Math.max(view.zoom, 2.2); updateView(); }
function renderProfile() {
  const a = selected;
  if (!a) return;
  const lead = a.lead ? byId[a.lead].name : '— (pimpinan tertinggi)';
  $('#profile').innerHTML = `
    <button class="close" aria-label="Tutup">×</button>
    <div class="phead"><span class="avatar" style="background:${a.color}">${a.name[0]}</span>
      <div><h3>${a.name}</h3><p class="model">${a.model}</p></div></div>
    <p class="role">${a.role}</p>
    <dl><dt>Atasan</dt><dd>${lead}</dd><dt>Status</dt><dd>${esc(a.present ? a.status : a.status === 'Sudah pulang' ? 'Sudah pulang' : 'Belum datang')}</dd>
    <dt>Lokasi</dt><dd>${a.present ? FLOORS[a.level].name : '-'}</dd>
    ${a.task ? `<dt>Tugas</dt><dd>${esc(a.task.title)}<div class="bar"><i style="width:${Math.round(a.task.progress * 100)}%;background:${a.color}"></i></div></dd>` : ''}</dl>
    <p class="bio">${a.bio}</p>
    <div class="skills">${a.skills.map((s) => `<span>${s}</span>`).join('')}</div>`;
  $('#profile .close').onclick = () => { selectAgent(null); follow = null; };
}

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + b.dataset.tab; });
}));
document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => {
  state.speed = Number(b.dataset.speed);
  document.querySelectorAll('.speed button').forEach((x) => x.classList.toggle('on', x === b));
}));
document.querySelectorAll('.floors button').forEach((b) => b.addEventListener('click', () => {
  follow = null;
  if (b.dataset.level === 'all') { view.zoom = 1; view.px = view.py = 0; updateView(); }
  else focusFloor(Number(b.dataset.level));
}));
$('#btn-skip').addEventListener('click', () => {
  const next = state.events.find((e) => e.label);
  const target = next ? next.t - 1 : state.clock + 30;
  fastForward(target);
});
function fastForward(target) {
  let guard = 0;
  while (state.clock < target && guard++ < 6000) tick(0.25);
}

$('#task-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#task-input');
  const text = input.value.trim();
  if (!text) return;
  const low = text.toLowerCase();
  const kw = KEYWORDS.find((k) => k.words.some((w) => low.includes(w)));
  state.userTasks.push({ t: text, by: kw ? kw.by : pick(['dev', 'sonnet']) });
  log(`📥 Tugas darimu masuk ke meja Ketua: <i>"${esc(text)}"</i>`, 'user');
  if (fable.mode === 'work') fable.nextMicro = state.clock;
  input.value = '';
});

// ---------- Mulai ----------
planDay();
renderRooms();
renderTeam();
log(`🏢 ${dateStr()}: Kantor AI siap dibuka. Sholat Dzuhur ${hhmm(state.pt.dzuhur)}, Ashar ${hhmm(state.pt.ashar)}, Maghrib ${hhmm(state.pt.maghrib)} WIB.`, 'meeting');

let last = performance.now(), uiT = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  const speed = state.night ? 60 : state.speed;
  let dm = (real / REAL_SEC_PER_MIN) * speed;
  while (dm > 0) { const d = Math.min(dm, 0.25); tick(d); dm -= d; }
  if (follow && follow.present && !follow.hidden) {
    const tx = view.cw / 2 - (follow.x * view.s + (view.cw - W * view.s) / 2);
    const ty = view.ch / 2 - ((follow.y - 50) * view.s + (view.ch - H * view.s) / 2);
    view.px += (tx - view.px) * 0.08; view.py += (ty - view.py) * 0.08; updateView();
  }
  draw(now / 1000);
  uiT += real;
  if (uiT > 0.3) { uiT = 0; updateStats(); renderTeam(); renderLog(); renderProfile(); highlightSchedule(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.kantor = { state, agents, fastForward, view, focusFloor };
