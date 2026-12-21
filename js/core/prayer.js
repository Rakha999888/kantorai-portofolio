// Perhitungan waktu sholat (algoritma PrayTimes) dengan parameter Kemenag RI:
// Subuh 20°, Isya 18°, Ashar mazhab Syafi'i (bayangan 1x), ihtiyath +2 menit.
const D2R = Math.PI / 180;
const sin = (d) => Math.sin(d * D2R);
const cos = (d) => Math.cos(d * D2R);
const tan = (d) => Math.tan(d * D2R);
const arcsin = (x) => Math.asin(x) / D2R;
const arccos = (x) => Math.acos(x) / D2R;
const arctan2 = (y, x) => Math.atan2(y, x) / D2R;
const arccot = (x) => Math.atan(1 / x) / D2R;
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(arctan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: arcsin(sin(e) * sin(L)), eqt: q / 15 - RA };
}

export function prayerTimes(date, lat = -6.2088, lng = 106.8456, tz = 7) {
  const jDate = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const midDay = (t) => fix(12 - sunPosition(jDate + t).eqt, 24);
  const angleTime = (angle, t, ccw) => {
    const decl = sunPosition(jDate + t).decl;
    const T = arccos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return midDay(t) + (ccw ? -T : T);
  };
  const asr = (factor, t) => {
    const decl = sunPosition(jDate + t).decl;
    return angleTime(-arccot(factor + tan(Math.abs(lat - decl))), t);
  };
  const raw = {
    subuh: angleTime(20, 5 / 24, true),
    dzuhur: midDay(12 / 24),
    ashar: asr(1, 13 / 24),
    maghrib: angleTime(0.833, 18 / 24),
    isya: angleTime(18, 18 / 24),
  };
  const out = {};
  for (const [k, h] of Object.entries(raw)) {
    // jam lokal + ihtiyath 2 menit, dibulatkan ke menit
    out[k] = Math.ceil((h + tz - lng / 15) * 60 + 2);
  }
  return out; // menit sejak tengah malam
}

export const hhmm = (m) => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
