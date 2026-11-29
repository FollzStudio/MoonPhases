// ===== Matematika orbit & fase (murni angka, tanpa Three.js agar mudah diuji) =====
// Sistem koordinat: Y = atas (utara), bidang ekliptika = bidang X-Z.
// Matahari di sumbu +X. Dilihat dari atas (+Y), Bulan bergerak BERLAWANAN arah jarum jam
// (arah revolusi sebenarnya): posisi sudut phi=0 searah Matahari, lalu menuju -Z.
const SYNODIC_DAYS = 29.53;                 // Bulan Baru -> Bulan Baru berikutnya
const ORBIT = { a: 4.0, b: 3.5, inclDeg: 5 };
const ORBIT_E = Math.sqrt(1 - (ORBIT.b / ORBIT.a) ** 2);   // eksentrisitas (sengaja dibesarkan)
const ORBIT_P = (ORBIT.b * ORBIT.b) / ORBIT.a;             // semi-latus rectum
const INCL = ORBIT.inclDeg * Math.PI / 180;
const SUN_POS = [12.5, 0, 0];
const EARTH_POS = [0, 0, 0];
const TAU = Math.PI * 2;

const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vLen = (a) => Math.sqrt(vDot(a, a));
const vNorm = (a) => { const l = vLen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Elips dengan Bumi di salah satu fokus (Hukum Kepler I). phi = sudut Bulan dilihat dari Bumi.
// Bidang orbit dimiringkan 5 derajat terhadap ekliptika dengan sumbu simpul = sumbu Z
// (tegak lurus arah Matahari), sehingga Bulan tidak pernah tepat segaris dengan Matahari-Bumi.
function moonPositionAtAngle(phi) {
  const r = ORBIT_P / (1 + ORBIT_E * Math.cos(phi));
  const x = r * Math.cos(phi), z = -r * Math.sin(phi);
  return [x * Math.cos(INCL), x * Math.sin(INCL), z];
}
const dayToAngle = (day) => ((((day % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS) / SYNODIC_DAYS) * TAU;
const angleToDay = (phi) => ((((phi % TAU) + TAU) % TAU) / TAU) * SYNODIC_DAYS;

const PHASE_NAMES = ['Bulan Baru', 'Sabit Awal', 'Kuartal Awal', 'Cembung Awal',
                     'Purnama', 'Cembung Akhir', 'Kuartal Akhir', 'Sabit Akhir'];

// Fase dihitung dari VEKTOR posisi relatif Matahari, Bumi, dan Bulan.
//  - elongasi  = sudut antara arah Bumi->Matahari dan Bumi->Bulan
//  - terang    = (1 - cos(elongasi)) / 2   (bagian wajah Bulan yang terlihat terang dari Bumi)
//  - membesar  = apakah elongasi sedang bertambah, dilihat dari arah GERAK Bulan
//                (moonPosNext = posisi Bulan sesaat kemudian pada orbitnya)
function computePhase(sunPos, earthPos, moonPos, moonPosNext) {
  const sunDir = vNorm(vSub(sunPos, earthPos));
  const moonDir = vNorm(vSub(moonPos, earthPos));
  const nextDir = vNorm(vSub(moonPosNext, earthPos));
  const cosE = Math.max(-1, Math.min(1, vDot(sunDir, moonDir)));
  const elong = Math.acos(cosE) * 180 / Math.PI;
  const lit = (1 - cosE) / 2;
  const waxing = vDot(sunDir, nextDir) < cosE;
  const angle360 = waxing ? elong : 360 - elong;
  const index = Math.round(angle360 / 45) % 8;
  return { elong, lit, waxing, angle360, index, name: PHASE_NAMES[index] };
}

// Kerangka pengamat di Bumi yang menatap Bulan (arah atas = utara/+Y).
// Kembalikan sumbu kanan r, atas u, belakang b (b = dari Bulan ke pengamat).
function observerFrame(moonDir) {
  const b = vNorm([-moonDir[0], -moonDir[1], -moonDir[2]]);
  const r = vNorm(vCross([0, 1, 0], b));
  const u = vCross(b, r);
  return { r, u, b };
}
// Arah cahaya Matahari (dari Bulan menuju Matahari) dinyatakan dalam kerangka pengamat.
function lightInObserverFrame(sunDir, moonDir) {
  const f = observerFrame(moonDir);
  return [vDot(sunDir, f.r), vDot(sunDir, f.u), vDot(sunDir, f.b)];
}
