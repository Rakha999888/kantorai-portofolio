import { TEAM, ROOMS, TASKS, KEYWORDS } from './data.js';
import { W, H, seats, meetingSeats, spots, trainSeats, podSeats, findPath } from './world.js';
import * as THREE from 'three';
import { createScene, X, Z, toPx } from './3d/scene.js';
import { createCharacter } from './3d/characters.js';
import { Overlay } from './3d/overlay.js';

// ---------- Utilitas ----------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const $ = (s) => document.querySelector(s);
const FACE_FROM_BACK = { n: 'down', s: 'up', w: 'right', e: 'left' };

// ---------- State ----------
const state = {
  time: 0, speed: 1, completed: 0, coffee: 0, meetings: 0,
  meeting: false, meetingStart: 0, meetingTalk: -1, nextMeeting: 75,
  nextAssign: 3, userQueue: [], log: [],
};

const agents = TEAM.map((m, i) => {
  const seat = seats[m.seat];
  return {
    ...m, seatPos: seat, x: seat.x, y: seat.y, queue: [], path: [], moving: false,
    seated: true, face: FACE_FROM_BACK[seat.back] || 'down', walkT: 0, phase: i * 1.7,
    bubble: null, task: null, pending: null, reserved: false, working: false,
    nextIdle: rand(6, 18), status: 'Di meja kerja',
  };
});
const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
const fable = byId.fable;

// ---------- Log aktivitas ----------
function clockStr(t = state.time) {
  const m = Math.floor(8 * 60 + t) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function log(text, kind = '') {
  state.log.unshift({ time: clockStr(), text, kind });
  if (state.log.length > 80) state.log.pop();
  renderLog();
}

// ---------- Aksi agen ----------
function say(a, text, d = 2.5) { a.bubble = { text, until: state.time + d }; }
function go(a, p, status, seat = false) { a.queue.push({ type: 'go', x: p.x, y: p.y, status, seat: seat ? p : null }); }
function wait(a, d, bubble, status) { a.queue.push({ type: 'wait', d, bubble, status }); }
function call(a, fn) { a.queue.push({ type: 'call', fn }); }
function goSeat(a, status = 'Kembali ke meja') { go(a, a.seatPos, status, true); }
function work(a) { a.queue.push({ type: 'work' }); }

function startAction(a, act) {
  a.cur = act;
  if (act.status) a.status = act.status;
  if (act.type === 'go') {
    a.path = findPath(a.x, a.y, act.x, act.y);
    a.moving = true; a.seated = false; a.working = false;
  } else if (act.type === 'wait') {
    act.end = state.time + act.d;
    if (act.bubble) say(a, act.bubble, act.d);
  } else if (act.type === 'work') {
    a.working = true;
    a.status = `Mengerjakan: ${a.task ? a.task.title : '-'}`;
  }
}

function updateAgent(a, dt) {
  if (a.bubble && state.time > a.bubble.until) a.bubble = null;
  if (!a.cur && a.queue.length) startAction(a, a.queue.shift());
  const act = a.cur;
  if (!act) return;
  switch (act.type) {
    case 'go': {
      let remain = 78 * dt;
      while (remain > 0 && a.path.length) {
        const p = a.path[0];
        const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.5) a.heading = Math.atan2(dx, dy);
        if (d <= remain) { a.x = p.x; a.y = p.y; remain -= d; a.path.shift(); }
        else { a.x += (dx / d) * remain; a.y += (dy / d) * remain; remain = 0; }
      }
      a.walkT += dt;
      if (!a.path.length) {
        a.moving = false;
        if (act.seat) { a.seated = true; a.heading = HEADING_FROM_BACK[act.seat.back] ?? 0; }
        a.cur = null;
      }
      break;
    }
    case 'wait':
      if (state.time >= act.end) a.cur = null;
      break;
    case 'hold':
      if (act.until()) a.cur = null;
      break;
    case 'call':
      a.cur = null; act.fn();
      break;
    case 'work': {
      if (!a.task) { a.cur = null; a.working = false; break; }
      a.task.progress += dt / a.task.dur;
      if (a.task.progress >= 1) {
        const t = a.task; a.task = null; a.working = false; a.cur = null;
        finishTask(a, t);
      }
      break;
    }
  }
}

// ---------- Ketua membagi tugas ----------
const isFree = (a) => !a.task && !a.pending && !a.reserved && a.id !== 'fable';

function chooseMember(by) {
  const want = byId[by];
  if (want && isFree(want)) return want;
  const team = agents.filter((a) => isFree(a) && (a.lead === want?.lead || a.id === want?.lead || a.lead === want?.id));
  return team.length ? pick(team) : null;
}

function assignTask() {
  let tpl = state.userQueue[0];
  let m = null;
  if (tpl) {
    m = chooseMember(tpl.by) || pick(agents.filter(isFree));
    if (!m) return;
    state.userQueue.shift();
  } else {
    const options = TASKS.filter((t) => isFree(byId[t.by]));
    if (!options.length) return;
    tpl = pick(options);
    m = byId[tpl.by];
  }
  const task = { title: tpl.t, progress: 0, dur: rand(14, 26), fromUser: !!tpl.user };
  m.pending = task;
  const lead = m.lead && m.lead !== 'fable' ? byId[m.lead] : null;
  const leadFree = lead && !lead.reserved && !lead.task && lead.queue.length === 0 && !lead.cur;
  say(fable, `📋 ${task.title}`, 3);

  if (leadFree) {
    lead.reserved = true;
    log(`<b>Fable 5.2</b> memberi tugas <i>"${task.title}"</i> ke ketua tim <b>${lead.name}</b>`, 'assign');
    go(lead, pick(spots.briefing), 'Dipanggil Ketua');
    wait(lead, 2, 'Siap, Ketua! 🫡', 'Menerima briefing');
    call(lead, () => log(`<b>${lead.name}</b> mendelegasikan <i>"${task.title}"</i> ke <b>${m.name}</b>`, 'delegate'));
    goSeat(lead);
    call(lead, () => {
      lead.reserved = false;
      if (m.pending !== task) return; // sudah diambil alih rapat
      go(m, { x: lead.seatPos.x + (lead.seatPos.back === 's' ? 0 : 0), y: lead.seatPos.y + (lead.seatPos.back === 'n' ? -26 : 26) }, `Dipanggil ${lead.name}`);
      call(m, () => say(lead, `Tolong kerjakan ini ya 🙏`, 2));
      wait(m, 2, 'Oke, siap! 👍', 'Menerima tugas');
      call(m, () => { if (m.pending === task) { m.task = task; m.pending = null; } });
      goSeat(m, 'Menuju meja');
      work(m);
    });
  } else {
    log(`<b>Fable 5.2</b> memberi tugas <i>"${task.title}"</i> langsung ke <b>${m.name}</b>`, 'assign');
    go(m, pick(spots.briefing), 'Dipanggil Ketua');
    wait(m, 2, 'Siap, Ketua! 🫡', 'Menerima briefing');
    call(m, () => { if (m.pending === task) { m.task = task; m.pending = null; } });
    goSeat(m, 'Menuju meja');
    work(m);
  }
  renderTeam();
}

function finishTask(a, t) {
  state.completed++;
  say(a, 'Selesai! ✅', 2.5);
  log(`✅ <b>${a.name}</b> menyelesaikan <i>"${t.title}"</i>${t.fromUser ? ' (tugas darimu)' : ''}`, 'done');
  a.status = 'Tugas selesai';
  const review = byId.review;
  if (['dev', 'sonnet', 'design', 'opus'].includes(a.id) && isFree(review) && Math.random() < 0.6) {
    const rt = { title: `Review: ${t.title}`, progress: 0, dur: rand(8, 12) };
    review.pending = rt;
    go(a, { x: review.seatPos.x, y: review.seatPos.y + (review.seatPos.back === 'n' ? -26 : 26) }, 'Minta review');
    wait(a, 2, 'Tolong di-review ya 🙏', 'Minta review');
    call(a, () => {
      if (review.pending !== rt) return;
      review.task = rt; review.pending = null;
      say(review, 'Siap, aku cek! 🔍', 2);
      log(`🔍 <b>Reviewer</b> mulai memeriksa hasil kerja <b>${a.name}</b>`, 'delegate');
      if (!review.queue.length && !review.cur) { goSeat(review); work(review); }
      else { work(review); }
    });
    goSeat(a);
  }
  renderTeam();
}

// ---------- Perilaku santai ----------
const THOUGHTS = ['Hmm… 🤔', 'Ide bagus! 💡', 'Lagi mikir…', 'Ngopi dulu? ☕', 'Semangat! 💪', 'Cek email 📧'];
function idleBehavior(a) {
  const r = Math.random();
  if (a.id === 'security' || a.id === 'haiku') {
    if (r < 0.6) { say(a, a.id === 'security' ? 'Server aman 🔒' : 'Selamat datang! 👋', 2.5); return; }
  }
  if (r < 0.4) { say(a, pick(THOUGHTS), 2.5); return; }
  if (r < 0.6) {
    go(a, pick(spots.coffee), 'Ambil kopi di pantry');
    wait(a, 3, '☕', 'Membuat kopi');
    call(a, () => { state.coffee++; updateStats(); });
    go(a, pick(spots.pantry), 'Ngopi di pantry');
    wait(a, rand(3, 6), pick(['Enak nih ☕', 'Ngobrol santai 😄', 'Rehat sebentar']), 'Istirahat di pantry');
  } else if (r < 0.7) {
    const sp = Math.random() < 0.5 ? spots.pingpong : spots.lounge;
    go(a, pick(sp), 'Ke lounge');
    wait(a, rand(4, 7), sp === spots.pingpong ? '🏓 Main pingpong!' : '🛋️ Rebahan sebentar', 'Santai di lounge');
  } else if (r < 0.82) {
    go(a, pick(trainSeats), 'Ke perpustakaan', true);
    wait(a, rand(5, 8), '📖 Belajar hal baru', 'Belajar di perpustakaan');
  } else if (r < 0.9) {
    go(a, pick(podSeats), 'Ke ruang fokus', true);
    wait(a, rand(5, 8), '🎧 Fokus mode', 'Kerja di ruang fokus');
  } else {
    const other = pick(agents.filter((o) => o !== a && o.seated && !o.moving));
    if (other) {
      go(a, { x: other.x + 24, y: other.y + 4 }, `Ngobrol dengan ${other.name}`);
      wait(a, 3, `Halo ${other.name}! 👋`, `Ngobrol dengan ${other.name}`);
      call(a, () => say(other, pick(['Halo juga! 😄', 'Ada apa nih?', 'Yuk ngopi!']), 2.5));
      wait(a, 2.5);
    }
  }
  goSeat(a);
}

function fableBehavior() {
  const r = Math.random();
  if (r < 0.5) { say(fable, pick(['Target hari ini aman 📈', 'Tim hebat! 🙌', 'Cek progres…', 'Siapa butuh bantuan?']), 2.5); return; }
  const target = pick(agents.filter((a) => a.working && !a.moving));
  if (target) {
    go(fable, { x: target.x + 26, y: target.y + 2 }, `Inspeksi ke ${target.name}`);
    wait(fable, 2.5, `Bagus, ${target.name}! Lanjutkan 👍`, 'Memantau tim');
    goSeat(fable, 'Kembali ke ruang ketua');
  } else {
    go(fable, spots.kanban[0], 'Cek papan kanban');
    wait(fable, 2.5, 'Update papan kanban 🗂️', 'Cek papan kanban');
    goSeat(fable, 'Kembali ke ruang ketua');
  }
}

// ---------- Rapat harian ----------
const MEETING_LINES = [
  ['fable', 'Selamat pagi tim! Rapat dimulai ☀️'],
  ['opus', 'Arsitektur stabil, aman 👍'],
  ['sonnet', 'Fitur baru siap rilis 🚀'],
  ['haiku', 'Ada 3 klien baru hari ini 📬'],
  ['security', 'Tidak ada ancaman 🔒'],
  ['docs', 'Notulen sudah kucatat ✍️'],
  ['fable', 'Kerja bagus semua! Lanjut 💪'],
];

function startMeeting() {
  if (state.meeting) return;
  state.meeting = true; state.meetingStart = state.time; state.meetingTalk = -1;
  state.meetings++; updateStats();
  log('📣 <b>Fable 5.2</b> memanggil seluruh tim ke <b>Ruang Rapat</b>', 'meeting');
  say(fable, 'Semua ke ruang rapat! 📣', 3);
  let i = 0;
  for (const a of agents) {
    a.queue = []; a.cur = null; a.working = false;
    if (a.pending && !a.task) { a.task = a.pending; a.pending = null; }
    a.reserved = false;
    if (a === fable) go(a, spots.presenter, 'Memimpin rapat');
    else go(a, meetingSeats[i++ % meetingSeats.length], 'Menuju rapat', true);
    a.queue.push({ type: 'hold', until: () => !state.meeting, status: 'Rapat harian' });
    goSeat(a);
    call(a, () => { if (a.task) work(a); });
  }
  renderTeam();
}

function updateMeeting() {
  if (!state.meeting) return;
  const arrived = agents.every((a) => a.cur && a.cur.type === 'hold');
  const el = state.time - state.meetingStart;
  if (state.meetingTalk < 0 && (arrived || el > 25)) { state.meetingTalk = 0; state.talkAt = state.time; }
  if (state.meetingTalk >= 0 && state.time >= state.talkAt) {
    if (state.meetingTalk < MEETING_LINES.length) {
      const [id, text] = MEETING_LINES[state.meetingTalk++];
      say(byId[id], text, 2.6);
      state.talkAt = state.time + 2.8;
    } else {
      state.meeting = false;
      log('✅ Rapat harian selesai, semua kembali bekerja', 'meeting');
    }
  }
}

// ---------- Loop simulasi ----------
function tick(dt) {
  state.time += dt;
  if (!state.meeting) {
    if (state.time >= state.nextMeeting) { startMeeting(); state.nextMeeting = state.time + 150; }
    if (state.time >= state.nextAssign && !fable.cur && !fable.queue.length) {
      assignTask();
      state.nextAssign = state.time + (state.userQueue.length ? 1.5 : rand(3, 6));
    }
    for (const a of agents) {
      if (a.cur || a.queue.length || a.task || a.pending || a.reserved) continue;
      if (state.time >= a.nextIdle) {
        a.nextIdle = state.time + rand(10, 22);
        if (a === fable) fableBehavior(); else idleBehavior(a);
      } else if (a.seated) a.status = a === fable ? 'Mengawasi kantor' : 'Di meja kerja';
    }
  }
  updateMeeting();
  for (const a of agents) updateAgent(a, dt);
}

// ---------- Scene 3D ----------
const container = $('.canvas-wrap');
const view = createScene(container);
const { camera, renderer, controls } = view;
const overlay = new Overlay(container);
const HEADING_FROM_BACK = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
for (const a of agents) {
  a.char = createCharacter(a);
  a.char.group.traverse((o) => { o.userData.agent = a; });
  a.rot = HEADING_FROM_BACK[a.seatPos.back] ?? 0;
  a.heading = a.rot;
  view.world.add(a.char.group);
  overlay.add(a.id, { name: a.name, color: a.color });
}
let hoverAgent = null, hoverRoom = null, selected = null, flashRoom = null;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();
const charMeshes = () => agents.map((a) => a.char.group);
const roomAt = (p) => ROOMS.find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) || null;
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function pickAt(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(charMeshes(), true)[0];
  let room = null;
  if (!hit && ray.ray.intersectPlane(floorPlane, tmp)) room = roomAt(toPx(tmp.x, tmp.z));
  return { agent: hit ? hit.object.userData.agent : null, room, cx: e.clientX - r.left, cy: e.clientY - r.top, w: r.width, h: r.height };
}

let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.buttons) return;
  const p = pickAt(e);
  hoverAgent = p.agent; hoverRoom = p.room;
  renderer.domElement.style.cursor = hoverAgent ? 'pointer' : 'grab';
  const tip = $('#tooltip');
  if (hoverRoom && !hoverAgent) {
    tip.hidden = false;
    tip.innerHTML = `<b>${hoverRoom.icon} ${hoverRoom.name}</b><span>${hoverRoom.desc}</span>`;
    tip.style.left = Math.min(p.cx + 14, p.w - 250) + 'px';
    tip.style.top = Math.min(p.cy + 14, p.h - 80) + 'px';
  } else tip.hidden = true;
});
renderer.domElement.addEventListener('pointerleave', () => { hoverAgent = null; hoverRoom = null; $('#tooltip').hidden = true; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
  const p = pickAt(e);
  selectAgent(p.agent);
  if (p.agent) followAgent(p.agent);
});

let follow = null;
function followAgent(a) { follow = { a, until: performance.now() + 1200 }; }

function angleLerp(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
}

function draw(t, realDt) {
  const fr = flashRoom && performance.now() < flashRoom.until ? flashRoom.room : null;
  view.highlight(fr || (hoverAgent ? null : hoverRoom));
  view.furniture.update(t, state.meeting);
  for (const a of agents) {
    const g = a.char.group;
    g.position.set(X(a.x), 0, Z(a.y));
    a.rot = angleLerp(a.rot, a.heading, Math.min(1, realDt * 10));
    g.rotation.y = a.rot;
    a.char.update(realDt, t, { moving: a.moving, seated: a.seated && !a.moving, working: a.working && !a.moving, talking: !!a.bubble });
  }
  if (follow && performance.now() < follow.until) {
    const k = 0.08;
    const tx = X(follow.a.x), tz = Z(follow.a.y);
    const dx = (tx - controls.target.x) * k, dz = (tz - controls.target.z) * k;
    controls.target.x += dx; controls.target.z += dz;
    camera.position.x += dx; camera.position.z += dz;
  }
  controls.update();
  view.ceiling.visible = camera.position.y > 6;
  renderer.render(view.scene, camera);
  // label HTML
  const rect = renderer.domElement.getBoundingClientRect();
  for (const a of agents) {
    const g = a.char.group;
    const seatedDrop = a.seated && !a.moving ? 0.38 : 0;
    tmp.set(g.position.x, a.char.headHeight - seatedDrop + 0.12, g.position.z);
    const dist = camera.position.distanceTo(tmp);
    tmp.project(camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
    overlay.update(a.id, {
      x: (tmp.x + 1) / 2 * rect.width, y: (1 - tmp.y) / 2 * rect.height, visible: vis,
      bubble: a.bubble ? a.bubble.text : null,
      progress: a.task && a.working ? a.task.progress : null,
      working: a.working && !a.moving, selected: a === selected,
      scale: THREE.MathUtils.clamp(14 / dist, 0.6, 1.2),
    });
    overlay.setZ(a.id, Math.round(1000 - dist * 10));
  }
}

// ---------- UI ----------
function updateStats() {
  $('#stat-clock').textContent = clockStr();
  $('#stat-done').textContent = state.completed;
  $('#stat-active').textContent = agents.filter((a) => a.task || a.pending).length;
  $('#stat-meet').textContent = state.meetings;
  $('#stat-coffee').textContent = state.coffee;
}

function renderLog() {
  $('#log').innerHTML = state.log.map((l) => `<li class="${l.kind}"><time>${l.time}</time><p>${l.text}</p></li>`).join('');
}

function memberRow(a) {
  const busy = a.task || a.pending;
  return `<button class="member ${a === selected ? 'sel' : ''}" data-id="${a.id}">
    <span class="dot" style="background:${a.color}"></span>
    <span class="mname">${a.name}<small>${a.role}</small></span>
    <span class="badge ${busy ? 'busy' : ''}">${busy ? 'Bertugas' : 'Siaga'}</span>
  </button>`;
}

function renderTeam() {
  const divisions = agents.filter((a) => a.lead === 'fable');
  $('#team').innerHTML = `
    <div class="chief">${memberRow(fable)}</div>
    ${divisions.map((lead) => `
      <div class="division">
        <h4>Divisi ${lead.id === 'opus' ? 'Arsitektur' : lead.id === 'sonnet' ? 'Engineering' : 'Operasional'}</h4>
        ${memberRow(lead)}
        <div class="sub">${agents.filter((a) => a.lead === lead.id).map(memberRow).join('')}</div>
      </div>`).join('')}`;
  updateStats();
}
$('#team').addEventListener('click', (e) => {
  const b = e.target.closest('.member');
  if (b) selectAgent(byId[b.dataset.id]);
});

function selectAgent(a) {
  selected = a;
  const card = $('#profile');
  if (!a) { card.hidden = true; renderTeam(); return; }
  card.hidden = false;
  renderProfile();
  renderTeam();
}
function renderProfile() {
  const a = selected;
  if (!a) return;
  const lead = a.lead ? byId[a.lead].name : '— (pimpinan tertinggi)';
  const task = a.task || a.pending;
  $('#profile').innerHTML = `
    <button class="close" aria-label="Tutup">×</button>
    <div class="phead"><span class="avatar" style="background:${a.color}">${a.name[0]}</span>
      <div><h3>${a.name}</h3><p class="model">${a.model}</p></div></div>
    <p class="role">${a.role}</p>
    <dl><dt>Atasan</dt><dd>${lead}</dd><dt>Status</dt><dd>${a.status}</dd>
    ${task ? `<dt>Tugas</dt><dd>${task.title}<div class="bar"><i style="width:${Math.round(task.progress * 100)}%;background:${a.color}"></i></div></dd>` : ''}</dl>
    <p class="bio">${a.bio}</p>
    <div class="skills">${a.skills.map((s) => `<span>${s}</span>`).join('')}</div>`;
  $('#profile .close').onclick = () => selectAgent(null);
}

function renderRooms() {
  $('#rooms').innerHTML = ROOMS.map((r) => `
    <button class="room" data-id="${r.id}"><span class="ricon">${r.icon}</span>
    <span><b>${r.name}</b><small>${r.desc}</small></span></button>`).join('');
  $('#rooms').addEventListener('click', (e) => {
    const b = e.target.closest('.room');
    if (b) flashRoom = { room: ROOMS.find((r) => r.id === b.dataset.id), until: performance.now() + 2500 };
  });
}

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + b.dataset.tab; });
}));

document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => {
  state.speed = Number(b.dataset.speed);
  document.querySelectorAll('.speed button').forEach((x) => x.classList.toggle('on', x === b));
}));
$('#btn-meeting').addEventListener('click', () => { startMeeting(); state.nextMeeting = state.time + 150; });

$('#task-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#task-input');
  const text = input.value.trim();
  if (!text) return;
  const low = text.toLowerCase();
  const kw = KEYWORDS.find((k) => k.words.some((w) => low.includes(w)));
  state.userQueue.push({ t: text, by: kw ? kw.by : pick(['dev', 'sonnet']), user: true });
  log(`📥 Tugas darimu masuk ke meja Ketua: <i>"${text.replace(/</g, '&lt;')}"</i>`, 'user');
  if (!state.meeting) state.nextAssign = Math.min(state.nextAssign, state.time + 0.5);
  input.value = '';
});

// ---------- Mulai ----------
renderRooms();
renderTeam();
log('🏢 Kantor AI dibuka. <b>Fable 5.2</b> siap memimpin 10 anggota tim.', 'meeting');

let last = performance.now(), uiTimer = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = real * state.speed;
  // langkah kecil agar jalan tetap mulus di kecepatan tinggi
  const steps = Math.ceil(state.speed);
  for (let i = 0; i < steps; i++) tick(dt / steps);
  draw(now / 1000, real);
  uiTimer += real;
  if (uiTimer > 0.25) { uiTimer = 0; updateStats(); renderProfile(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// untuk debugging di konsol
window.kantor = { state, agents, startMeeting, camera, controls };
