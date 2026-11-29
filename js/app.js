/* app.js — Moon Phases
   Logika aplikasi: pemuatan bertahap, scene Three.js, fisika fase Bulan (dari math.js),
   dua renderer (utama + jarak dekat Bulan), UI, interaksi drag, kuis, dan eksplorasi. */
(function(){
"use strict";

/* ============================= 1. LAYAR MUAT ============================= */
var LD = {
  steps: ["engine","three","tex","model","scene","ui","frame"],
  idx: -1,
  el: {
    bar: document.getElementById("ldBar"),
    status: document.getElementById("ldStatus"),
    list: document.getElementById("ldSteps"),
    err: document.getElementById("ldError"),
    errMsg: document.getElementById("ldErrorMsg"),
    errTips: document.getElementById("ldErrorTips"),
    retry: document.getElementById("ldRetry"),
    root: document.getElementById("loader")
  }
};
function ldLi(step){ return LD.el.list.querySelector('[data-step="'+step+'"]'); }
function ldStart(step, label){
  var li = ldLi(step); if(!li) return;
  LD.idx = LD.steps.indexOf(step);
  LD.el.list.querySelectorAll("li").forEach(function(l){ l.classList.remove("run"); });
  li.classList.add("run");
  LD.el.status.textContent = label || (li.textContent + "…");
  LD.el.bar.style.width = Math.round(((LD.idx) / LD.steps.length) * 100) + "%";
}
function ldDone(step){
  var li = ldLi(step); if(!li) return;
  li.classList.remove("run"); li.classList.add("ok");
  var done = LD.steps.indexOf(step) + 1;
  LD.el.bar.style.width = Math.round((done / LD.steps.length) * 100) + "%";
}
function ldFail(step, message, tips){
  var li = ldLi(step);
  if(li){ li.classList.remove("run"); li.classList.add("err"); }
  LD.el.status.textContent = "Gagal memuat.";
  LD.el.err.hidden = false;
  LD.el.errMsg.textContent = message;
  LD.el.errTips.innerHTML = "";
  (tips||[]).forEach(function(t){ var li2=document.createElement("li"); li2.textContent=t; LD.el.errTips.appendChild(li2); });
}
var LD_T0 = performance.now(), LD_MIN_MS = 2400;   // layar muat tampil minimal ±2,4 detik agar sempat terbaca
function ldFinish(){
  LD.el.bar.style.width = "100%";
  LD.el.status.textContent = "Siap! Membuka Moon Phases…";
  window.__simReady = true;
  if(window.__routeRefresh) window.__routeRefresh();
  var wait = Math.max(0, LD_MIN_MS - (performance.now() - LD_T0));
  setTimeout(function(){
    requestAnimationFrame(function(){
      LD.el.root.classList.add("done");
      setTimeout(function(){ LD.el.root.hidden = true; }, 480);
    });
  }, wait);
}
LD.el.retry.addEventListener("click", function(){ location.reload(); });

/* ------- Pengecekan WebGL ------- */
function hasWebGL(){
  try{
    var c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  }catch(e){ return false; }
}

/* ------- Pemuatan Three.js dengan beberapa sumber cadangan ------- */
function loadThreeJS(onOk, onFail){
  var list = (window.__THREE_SRC_LIST__ || []).slice();
  function tryNext(){
    if(window.THREE){ onOk(); return; }
    if(!list.length){ onFail(); return; }
    var src = list.shift();
    var s = document.createElement("script");
    s.src = src;
    s.onload = function(){ window.THREE ? onOk() : tryNext(); };
    s.onerror = tryNext;
    document.head.appendChild(s);
  }
  tryNext();
}

/* Skrip tambahan (mis. GLTFLoader) dimuat setelah Three.js; bila gagal, simulasi tetap jalan dengan bentuk bawaan. */
function loadExtras(done){
  var list = (window.__EXTRA_SRC_LIST__ || []).slice();
  (function next(){
    if(!list.length){
      // Bundel pasca-pemrosesan (bloom) yang disematkan di halaman (versi satu file)
      var inl = document.getElementById("postBundle");
      if(inl && !window.THREE.UnrealBloomPass){
        try{ var sc = document.createElement("script"); sc.text = inl.textContent; document.head.appendChild(sc); }catch(e){ console.warn("Bloom tidak dapat dimuat", e); }
      }
      done(); return;
    }
    var s = document.createElement("script");
    s.src = list.shift(); s.onload = next; s.onerror = next;
    document.head.appendChild(s);
  })();
}

/* ============================= 2. MULAI ============================= */
ldStart("engine", "Memeriksa dukungan WebGL…");
if(!hasWebGL()){
  ldFail("engine", "Peramban atau perangkat ini tidak mendukung WebGL, sehingga grafis 3D tidak dapat ditampilkan.",
    ["Coba gunakan peramban modern seperti Chrome, Edge, atau Firefox versi terbaru.",
     "Pastikan akselerasi perangkat keras (hardware acceleration) aktif di pengaturan peramban.",
     "Jika memakai perangkat lama, grafis 3D mungkin tidak didukung."]);
}else{
  ldDone("engine");
  ldStart("three", "Memuat mesin grafis 3D…");
  loadThreeJS(function(){
    loadExtras(function(){
      ldDone("three");
      try{ boot(); }
      catch(e){
        console.error(e);
        ldFail("scene", "Terjadi kesalahan saat menyiapkan adegan 3D: " + (e && e.message ? e.message : e),
          ["Muat ulang halaman.", "Jika masalah berlanjut, coba peramban lain."]);
      }
    });
  }, function(){
    ldFail("three", "Mesin grafis 3D (Three.js) gagal dimuat dari jaringan.",
      ["Periksa koneksi internet Anda.", "Coba muat ulang halaman."]);
  });
}

/* ============================= 3. APLIKASI UTAMA ============================= */
function boot(){
var THREE = window.THREE;

/* ---- Util kecil ---- */
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function lerp(a,b,t){ return a + (b-a)*t; }
function fmt1(n){ return n.toFixed(1).replace(".", ","); }

/* ---- Geometri skala tampilan (bukan skala astronomi asli, demi kejelasan) ---- */
var SUN_R = 2.0, EARTH_R = 1.0, MOON_R = 0.27;
var SUN_X = SUN_POS[0]; // dari math.js

/* ========================= RENDERER UTAMA ========================= */
var stage = document.getElementById("stage");
var canvas = document.getElementById("mainCanvas");
var renderer;
try{
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
}catch(e){
  ldFail("scene", "Tidak dapat membuat konteks WebGL.", ["Coba muat ulang halaman atau gunakan perangkat lain."]);
  return;
}
renderer.setClearColor(0x03050f, 1);
var pr = clamp(window.devicePixelRatio || 1, 1, 2);
renderer.setPixelRatio(pr);

canvas.addEventListener("webglcontextlost", function(ev){
  ev.preventDefault();
  ldFail("scene", "Konteks grafis hilang (kemungkinan memori GPU habis).", ["Muat ulang halaman untuk mencoba lagi."]);
  window.__simReady = false;
  document.getElementById("app").hidden = true;
  document.getElementById("loader").hidden = false;
  document.getElementById("loader").classList.remove("done");
});

var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(48, 1, 0.05, 400);

/* ---- Latar bintang ---- */
(function buildStars(){
  var N = 2200, pos = new Float32Array(N*3), col = new Float32Array(N*3);
  for(var i=0;i<N;i++){
    var r = 90 + Math.random()*120;
    var th = Math.random()*Math.PI*2, ph = Math.acos(2*Math.random()-1);
    pos[i*3] = r*Math.sin(ph)*Math.cos(th);
    pos[i*3+1] = r*Math.cos(ph);
    pos[i*3+2] = r*Math.sin(ph)*Math.sin(th);
    var b = 0.55 + Math.random()*0.45;
    col[i*3]=b; col[i*3+1]=b; col[i*3+2]=b + Math.random()*0.08;
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos,3));
  g.setAttribute("color", new THREE.BufferAttribute(col,3));
  var m = new THREE.PointsMaterial({ size: 0.55, vertexColors: THREE.VertexColors, sizeAttenuation: true, transparent:true, opacity:0.9 });
  scene.add(new THREE.Points(g,m));
})();

/* ---- Pencahayaan ---- */
var sunLight = new THREE.PointLight(0xfff3d6, 2.1, 0, 0);
sunLight.position.set(SUN_X, 0, 0);
scene.add(sunLight);
var ambient = new THREE.AmbientLight(0x404868, 0.55);
scene.add(ambient);
var rim = new THREE.HemisphereLight(0x33406e, 0x0a0a16, 0.25);
scene.add(rim);

/* ---- Tekstur ---- */
var texLoader = new THREE.TextureLoader();
function loadTex(url){
  var t = texLoader.load(url);
  t.anisotropy = 4;
  if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  return t;
}
var earthTex = loadTex(window.EARTH_TEX_URL);
var moonTex = loadTex(window.MOON_TEX_URL);
var sunTex = loadTex(window.SUN_TEX_URL);
var nightTex = window.EARTH_NIGHT_URL ? loadTex(window.EARTH_NIGHT_URL) : null;   // lampu kota di sisi malam Bumi
var cloudTex = window.EARTH_CLOUDS_URL ? loadTex(window.EARTH_CLOUDS_URL) : null; // peta awan (terang = awan)
var roughTex = window.EARTH_ROUGH_URL ? loadTex(window.EARTH_ROUGH_URL) : null;   // laut licin (berkilau), darat kasar
var earthNormalTex = window.EARTH_NORMAL_URL ? loadTex(window.EARTH_NORMAL_URL) : null;  // PBR: peta normal (relief pegunungan)
var moonNormalTex = window.MOON_NORMAL_URL ? loadTex(window.MOON_NORMAL_URL) : null;     // PBR: peta normal kawah
if(THREE.LinearEncoding){
  [roughTex, earthNormalTex, moonNormalTex].forEach(function(t){ if(t) t.encoding = THREE.LinearEncoding; });
}
var EARTH_NORMAL_STRENGTH = 1.0, MOON_NORMAL_STRENGTH = 0.9;

/* ---- Matahari (memiliki tekstur permukaan sendiri; MeshBasicMaterial dipakai karena
   Matahari adalah sumber cahaya, bukan benda yang disinari, jadi tidak perlu shading) ---- */
var sunGroup = new THREE.Group();
var sun = new THREE.Mesh(
  new THREE.SphereGeometry(SUN_R, 48, 32),
  new THREE.MeshBasicMaterial({ map: sunTex })
);
sunGroup.add(sun);
var sunGlow = new THREE.Mesh(
  new THREE.SphereGeometry(SUN_R*1.28, 32, 24),
  new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent:true, opacity:0.14, side: THREE.BackSide })
);
sunGroup.add(sunGlow);
/* Korona: lingkaran cahaya lembut yang selalu menghadap kamera */
var coronaTex = (function(){
  var c = document.createElement("canvas"); c.width = c.height = 256;
  var g = c.getContext("2d"), gr = g.createRadialGradient(128,128,0,128,128,128);
  gr.addColorStop(0.00,"rgba(255,244,214,1)");
  gr.addColorStop(0.22,"rgba(255,222,140,0.75)");
  gr.addColorStop(0.45,"rgba(255,186,90,0.28)");
  gr.addColorStop(0.72,"rgba(255,150,60,0.07)");
  gr.addColorStop(1.00,"rgba(255,140,50,0)");
  g.fillStyle = gr; g.fillRect(0,0,256,256);
  var t = new THREE.CanvasTexture(c); return t;
})();
var corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: coronaTex, blending: THREE.AdditiveBlending, depthWrite:false, transparent:true }));
corona.scale.set(SUN_R*5.2, SUN_R*5.2, 1);
corona.material.opacity = 0.7;
sunGroup.add(corona);
sun.layers.enable(1); sunGlow.layers.enable(1); corona.layers.enable(1);   // lapisan 1 = ikut efek bloom
sunGroup.position.set(SUN_X,0,0);
scene.add(sunGroup);

/* ---- Bumi ---- */
var earthMat = new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.92, metalness: 0.0 });
if(roughTex){ earthMat.roughnessMap = roughTex; earthMat.roughness = 1.0; }
if(nightTex){ earthMat.emissiveMap = nightTex; earthMat.emissive = new THREE.Color(0xffd9a0); earthMat.emissiveIntensity = 1.0; }
if(earthNormalTex){ earthMat.normalMap = earthNormalTex; earthMat.normalScale = new THREE.Vector2(EARTH_NORMAL_STRENGTH, EARTH_NORMAL_STRENGTH); }
var earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), earthMat);
earth.rotation.z = 23.4 * Math.PI/180;
scene.add(earth);
var cloudsMat = new THREE.MeshStandardMaterial({ color:0xffffff, transparent:true, opacity:0.14, roughness:1, depthWrite:false });
if(cloudTex){ cloudsMat.alphaMap = cloudTex; cloudsMat.opacity = 0.8; }
var clouds = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R*1.012, 96, 64), cloudsMat);
earth.add(clouds);
// Tekstur PBR Bumi sudah memuat awan pada warna dasarnya, jadi lapisan awan terpisah dimatikan bila peta PBR ada.
if(earthNormalTex) clouds.visible = false;

/* ---- Atmosfer Bumi: cahaya biru tipis di tepi (Fresnel), terang di sisi siang, jingga di sekitar senja ---- */
var ATMO_VERT = "varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position,1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";
var ATMO_COMMON = "uniform vec3 uSun; varying vec3 vN; varying vec3 vP; " +
  "vec3 atmoColor(float sd){ vec3 c = mix(vec3(0.20,0.50,1.0), vec3(0.50,0.78,1.0), clamp(sd,0.0,1.0)); " +
  "float twi = smoothstep(-0.28,0.0,sd) * (1.0 - smoothstep(0.0,0.38,sd)); return mix(c, vec3(1.0,0.52,0.22), twi*0.5); } ";
var atmoSun = new THREE.Vector3(SUN_X,0,0).normalize();
var atmoInner = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R*1.022, 96, 64), new THREE.ShaderMaterial({
  uniforms:{ uSun:{ value: atmoSun } }, vertexShader: ATMO_VERT, transparent:true, depthWrite:false, blending: THREE.AdditiveBlending,
  fragmentShader: ATMO_COMMON + "void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vP); " +
    "float rim = pow(1.0 - max(dot(N,V),0.0), 2.4); float sd = dot(normalize(vP), uSun); " +
    "float lit = smoothstep(-0.2,0.5,sd); gl_FragColor = vec4(atmoColor(sd), rim * (lit*0.95 + 0.05)); }"
}));
var atmoOuter = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R*1.2, 96, 64), new THREE.ShaderMaterial({
  uniforms:{ uSun:{ value: atmoSun } }, vertexShader: ATMO_VERT, transparent:true, depthWrite:false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  fragmentShader: ATMO_COMMON + "void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vP); " +
    "float k = clamp(-dot(N,V) / 0.56, 0.0, 1.0); float g = pow(k, 3.0); float sd = dot(normalize(vP), uSun); " +
    "float lit = smoothstep(-0.3,0.55,sd); gl_FragColor = vec4(atmoColor(sd), g * (lit*0.85 + 0.03)); }"
}));
var atmosphere = new THREE.Group(); atmosphere.add(atmoInner); atmosphere.add(atmoOuter);
scene.add(atmosphere);

/* ---- Bulan (grup utama berisi mesh bertekstur) ---- */
var moonMat = new THREE.MeshStandardMaterial({ map: moonTex, roughness: 1, metalness: 0 });
if(moonNormalTex){ moonMat.normalMap = moonNormalTex; moonMat.normalScale = new THREE.Vector2(MOON_NORMAL_STRENGTH, MOON_NORMAL_STRENGTH); }
var moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 40, 28), moonMat);
scene.add(moon);

/* ---- Garis orbit Bulan (dihitung sekali, tidak dibangun ulang tiap frame) ---- */
var orbitPts = [];
for(var oi=0; oi<=180; oi++){
  var p = moonPositionAtAngle((oi/180)*TAU);
  orbitPts.push(new THREE.Vector3(p[0],p[1],p[2]));
}
var orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
var orbitLine = new THREE.LineLoop(orbitGeo, new THREE.LineBasicMaterial({ color:0x6f8dd6, transparent:true, opacity:0.55 }));
scene.add(orbitLine);
/* tabung tak-terlihat di sepanjang orbit, untuk menangkap drag Bulan dengan presisi */
var dragTube = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orbitPts, true), 180, 0.22, 6, true),
  new THREE.MeshBasicMaterial({ visible:false })
);
scene.add(dragTube);

/* ---- Panah arah cahaya Matahari→Bumi/Bulan ---- */
var arrowSun2Earth = new THREE.ArrowHelper(new THREE.Vector3(-1,0,0), new THREE.Vector3(SUN_X-SUN_R-0.3,0,0), SUN_X-EARTH_R-0.6, 0xffd36b, 0.5, 0.28);
scene.add(arrowSun2Earth);

/* ---- Label nama 3D→2D ---- */
var labelsEl = document.getElementById("labels");
function makeLabel(text, cls){
  var d = document.createElement("div");
  d.className = "lbl " + cls; d.textContent = text;
  labelsEl.appendChild(d); return d;
}
var lblSun = makeLabel("Matahari","sun"), lblEarth = makeLabel("Bumi","earth"), lblMoon = makeLabel("Bulan","moon");

/* ========================= KAMERA: putar / pan / zoom / fokus ========================= */
var cam = {
  target: new THREE.Vector3(0,0,0),
  spherical: new THREE.Spherical(11, 1.15, 0.78), // radius, phi(dari atas), theta
  dragging: false, panning: false, lastX:0, lastY:0,
  animT: 1, animFrom:null, animTo:null
};
var DEFAULT_CAM = { target:new THREE.Vector3(0,0,0), radius:11, phi:1.15, theta:0.78 };

function applyCamera(){
  var s = cam.spherical;
  var dir = new THREE.Vector3().setFromSpherical(s);
  camera.position.copy(cam.target).add(dir);
  camera.up.set(0,1,0);
  camera.lookAt(cam.target);
}
function focusOn(targetVec, radius){
  cam.animFrom = { target: cam.target.clone(), radius: cam.spherical.radius };
  cam.animTo = { target: targetVec.clone(), radius: radius };
  cam.animT = 0;
}
applyCamera();

/* ---- Interaksi pointer pada canvas ---- */
var raycaster = new THREE.Raycaster();
var ndc = new THREE.Vector2();
var draggingMoon = false;
var pickables = [sun, earth, moon];

function toNDC(ev, out){
  var r = canvas.getBoundingClientRect();
  out.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  out.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  return out;
}
function pickAt(ev){
  toNDC(ev, ndc);
  raycaster.setFromCamera(ndc, camera);
  var hit = raycaster.intersectObjects(pickables, false);
  return hit.length ? hit[0] : null;
}
canvas.addEventListener("contextmenu", function(ev){ ev.preventDefault(); });
canvas.addEventListener("pointerdown", function(ev){
  canvas.setPointerCapture(ev.pointerId);
  cam.lastX = ev.clientX; cam.lastY = ev.clientY;
  if(ev.button === 2){ cam.panning = true; return; }
  // coba tangkap drag Bulan dulu (hanya jika panel Eksplorasi aktif atau selalu diizinkan)
  toNDC(ev, ndc); raycaster.setFromCamera(ndc, camera);
  var hitMoon = raycaster.intersectObject(moon, false);
  if(hitMoon.length){
    draggingMoon = true; setPlaying(false);
    canvas.classList.add("grabbing");
    return;
  }
  cam.dragging = true;
  canvas.classList.add("grabbing");
});
window.addEventListener("pointerup", function(ev){
  cam.dragging = false; cam.panning = false; draggingMoon = false;
  canvas.classList.remove("grabbing");
});
canvas.addEventListener("pointermove", function(ev){
  if(draggingMoon){
    toNDC(ev, ndc); raycaster.setFromCamera(ndc, camera);
    var hit = raycaster.intersectObject(dragTube, false);
    if(hit.length){
      var ang = nearestOrbitAngle(hit[0].point);
      setDayFromAngle(ang);
    }
    return;
  }
  if(cam.dragging){
    var dx = ev.clientX - cam.lastX, dy = ev.clientY - cam.lastY;
    cam.lastX = ev.clientX; cam.lastY = ev.clientY;
    cam.spherical.theta -= dx * 0.0055;
    cam.spherical.phi = clamp(cam.spherical.phi - dy * 0.0045, 0.18, Math.PI-0.18);
  } else if(cam.panning){
    var dx2 = ev.clientX - cam.lastX, dy2 = ev.clientY - cam.lastY;
    cam.lastX = ev.clientX; cam.lastY = ev.clientY;
    var right = new THREE.Vector3(); camera.getWorldDirection(right);
    var camRight = new THREE.Vector3().crossVectors(camera.up, right).normalize();
    var camUp = new THREE.Vector3().crossVectors(right, camRight).normalize();
    var scale = cam.spherical.radius * 0.0015;
    cam.target.addScaledVector(camRight, dx2*scale);
    cam.target.addScaledVector(camUp, dy2*scale);
  } else {
    var hit = pickAt(ev);
    canvas.classList.toggle("over", !!hit);
    showTooltip(ev, hit);
  }
});
canvas.addEventListener("wheel", function(ev){
  ev.preventDefault();
  cam.spherical.radius = clamp(cam.spherical.radius * (1 + ev.deltaY*0.0012), 2.6, 40);
}, { passive:false });
canvas.addEventListener("dblclick", function(ev){
  var hit = pickAt(ev);
  if(!hit) return;
  if(hit.object === sun) focusOn(sunGroup.position.clone(), SUN_R*3.2);
  else if(hit.object === earth) focusOn(earth.position.clone(), EARTH_R*4.2);
  else if(hit.object === moon) focusOn(moon.position.clone(), MOON_R*6.5);
});
document.getElementById("btnReframe").addEventListener("click", function(){
  focusOn(DEFAULT_CAM.target.clone(), DEFAULT_CAM.radius);
  cam.spherical.phi = DEFAULT_CAM.phi; cam.spherical.theta = DEFAULT_CAM.theta;
});

/* ---- Tooltip ---- */
var tooltip = document.getElementById("tooltip");
var TT = { sun:"Matahari — sumber cahaya. Posisinya tetap di simulasi ini.",
  earth:"Bumi — tempat kita berdiri mengamati Bulan.",
  moon:"Bulan — mengelilingi Bumi sambil memantulkan cahaya Matahari." };
function showTooltip(ev, hit){
  if(!hit){ tooltip.hidden = true; return; }
  var name = hit.object===sun?"sun":hit.object===earth?"earth":"moon";
  tooltip.hidden = false;
  tooltip.textContent = TT[name];
  tooltip.style.left = (ev.clientX + 16) + "px";
  tooltip.style.top = (ev.clientY + 12) + "px";
}
canvas.addEventListener("pointerleave", function(){ tooltip.hidden = true; });

/* ---- Cari sudut orbit terdekat dari sebuah titik 3D (pencarian kasar + halus) ---- */
function nearestOrbitAngle(point){
  var best = 0, bestD = Infinity;
  for(var i=0;i<orbitPts.length;i++){
    var d = orbitPts[i].distanceToSquared(point);
    if(d<bestD){ bestD=d; best=i; }
  }
  var a0 = (best/180)*TAU;
  // pemolesan lokal
  var lo = a0 - (TAU/180), hi = a0 + (TAU/180), bestA = a0, bestD2 = Infinity;
  for(var t=0;t<=24;t++){
    var a = lo + (hi-lo)*(t/24);
    var p = moonPositionAtAngle(a);
    var dx=p[0]-point.x, dy=p[1]-point.y, dz=p[2]-point.z;
    var d2 = dx*dx+dy*dy+dz*dz;
    if(d2<bestD2){ bestD2=d2; bestA=a; }
  }
  return bestA;
}

/* ========================= WAKTU, FASE, SINKRONISASI UI ========================= */
var state = { dayX10: 0, playing:false, speed:1.0, view:"space" };

function setDayFromAngle(angle){
  var day = angleToDay(angle);
  state.dayX10 = Math.round(day*100);
  document.getElementById("daySlider").value = state.dayX10;
  refreshAll();
}
function setDay(dayX10){
  state.dayX10 = ((dayX10 % 2953) + 2953) % 2953;
  document.getElementById("daySlider").value = state.dayX10;
  refreshAll();
}
function currentDay(){ return state.dayX10/100; }

var phaseGlyphCache = {};
function phaseGlyphPath(litFraction, waxing){
  // Sapuan bulan sabit/cembung melalui dua busur elips (garis terminator + tepi piringan)
  var R = 42, cx=50, cy=50;
  var f = clamp(litFraction,0,1);
  var k = 1 - 2*f; // -1..1 : rx tanda & arah sapuan terminator
  var rx = Math.abs(k) * R;
  var sweepOuter = waxing ? 1 : 0;
  var sweepTerm = (k>=0) ? (waxing?0:1) : (waxing?1:0);
  var top = cx+","+(cy-R), bot = cx+","+(cy+R);
  var d = "M"+top+" A"+R+" "+R+" 0 0 "+sweepOuter+" "+bot+" A"+rx+" "+R+" 0 0 "+sweepTerm+" "+top+" Z";
  return d;
}
function buildPhaseGlyph(svgEl, litFraction, waxing){
  while(svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
  var ns = "http://www.w3.org/2000/svg";
  var rim = document.createElementNS(ns,"circle");
  rim.setAttribute("cx",50); rim.setAttribute("cy",50); rim.setAttribute("r",42);
  rim.setAttribute("class","moon-dark");
  svgEl.appendChild(rim);
  var lit = document.createElementNS(ns,"path");
  lit.setAttribute("d", phaseGlyphPath(litFraction, waxing));
  lit.setAttribute("class","moon-lit");
  svgEl.appendChild(lit);
  var rimO = document.createElementNS(ns,"circle");
  rimO.setAttribute("cx",50); rimO.setAttribute("cy",50); rimO.setAttribute("r",42);
  rimO.setAttribute("class","moon-rim");
  svgEl.appendChild(rimO);
}
function svgNode(){
  var ns="http://www.w3.org/2000/svg";
  var s = document.createElementNS(ns,"svg"); s.setAttribute("viewBox","0 0 100 100");
  return s;
}

/* ---- Strip 8 fase (dibuat sekali) ---- */
var PHASE_BINS = [
  {lit:0.02, waxing:true}, {lit:0.18, waxing:true}, {lit:0.5, waxing:true}, {lit:0.82, waxing:true},
  {lit:0.98, waxing:true}, {lit:0.82, waxing:false}, {lit:0.5, waxing:false}, {lit:0.18, waxing:false}
];
var stripEl = document.getElementById("phaseStrip");
PHASE_BINS.forEach(function(b, i){
  var btn = document.createElement("button");
  btn.type = "button"; btn.setAttribute("aria-current","false");
  btn.title = PHASE_NAMES[i]; btn.setAttribute("aria-label", PHASE_NAMES[i]);
  var sv = svgNode(); buildPhaseGlyph(sv, b.lit, b.waxing);
  btn.appendChild(sv);
  btn.addEventListener("click", function(){ setDay(Math.round(i * (SYNODIC_DAYS/8) * 100)); });
  stripEl.appendChild(btn);
});

var PHASE_DESC = [
  "Bulan ada di antara Matahari dan Bumi. Sisi Bulan yang menghadap kita gelap, jadi Bulan hampir tidak kelihatan.",
  "Sedikit cahaya mulai muncul di sisi kanan Bulan. Bulan baru saja mulai bergerak dari posisi gelap tadi.",
  "Separuh Bulan (sisi kanan) sudah terang. Orang sering menyebutnya Kuartal Awal.",
  "Lebih dari separuh Bulan sudah terang, dan terus bertambah terang menuju Purnama.",
  "Seluruh sisi Bulan yang menghadap Bumi terang penuh kena sinar Matahari.",
  "Bagian terang mulai berkurang dari sisi kiri, setelah Purnama.",
  "Separuh Bulan (sisi kiri) terang. Orang sering menyebutnya Kuartal Akhir.",
  "Tinggal sedikit cahaya tipis di sisi kiri Bulan, sebelum kembali gelap total (Bulan Baru lagi)."
];

/* ---- Elemen UI terkait fase ---- */
var UI = {
  dayBig: document.getElementById("dayBig"), dayLabel: document.getElementById("dayLabel"),
  phaseName: document.getElementById("phaseName"), litPct: document.getElementById("litPct"),
  trendTxt: document.getElementById("trendTxt"), chipTrend: document.getElementById("chipTrend"),
  phaseDesc: document.getElementById("phaseDesc")
};

function refreshAll(){
  var day = currentDay();
  var angle = dayToAngle(day);
  var mp = moonPositionAtAngle(angle);
  var mpNext = moonPositionAtAngle(dayToAngle(day + 0.05));
  moon.position.set(mp[0],mp[1],mp[2]);

  var info = computePhase(SUN_POS, EARTH_POS, mp, mpNext);

  UI.dayBig.textContent = fmt1(day);
  UI.dayLabel.textContent = fmt1(day);
  UI.phaseName.textContent = info.name;
  UI.litPct.textContent = Math.round(info.lit*100) + "%";
  UI.trendTxt.textContent = info.waxing ? "Membesar" : "Mengecil";
  UI.chipTrend.classList.toggle("up", info.waxing);
  UI.chipTrend.classList.toggle("down", !info.waxing);
  UI.phaseDesc.textContent = PHASE_DESC[info.index];

  stripEl.querySelectorAll("button").forEach(function(b,i){ b.setAttribute("aria-current", i===info.index ? "true":"false"); });

  updateMoonPanel(info, mp);
  updateMisi(info, day);
  return info;
}

/* ========================= RENDERER PANEL BULAN (jarak dekat) ========================= */
var moonCanvas = document.getElementById("moonCanvas");
var moonRenderer = new THREE.WebGLRenderer({ canvas: moonCanvas, antialias:true, alpha:true });
moonRenderer.setPixelRatio(pr);
moonRenderer.setClearColor(0x000000, 0);
var moonScene = new THREE.Scene();
var moonCam = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
moonCam.position.set(0,0,4.1);
var moonCloseLight = new THREE.DirectionalLight(0xffffff, 2.1);
moonScene.add(moonCloseLight);
moonScene.add(new THREE.AmbientLight(0x10131f, 0.18));
var moonCloseMat = new THREE.MeshStandardMaterial({ map: moonTex, roughness:1 });
if(moonNormalTex){ moonCloseMat.normalMap = moonNormalTex; moonCloseMat.normalScale = new THREE.Vector2(MOON_NORMAL_STRENGTH, MOON_NORMAL_STRENGTH); }
var moonClose = new THREE.Mesh(new THREE.SphereGeometry(1.35, 96, 64), moonCloseMat);
moonClose.rotation.y = -Math.PI/2;   // sisi dekat Bulan (bujur 0) menghadap pengamat
moonScene.add(moonClose);

/* Kamera panel ini DIAM di (0,0,4.1) melihat ke pusat — merepresentasikan "mata" pengamat di Bumi.
   Supaya bagian terang bergerak sesuai fase sungguhan, arah cahaya Matahari dihitung dalam kerangka
   pengamat tersebut (kanan/atas/ke-arah-penonton) lewat lightInObserverFrame dari math.js — BUKAN
   dari arah Matahari-Bumi yang tetap (itu sebabnya versi sebelumnya terlihat tidak pernah berubah). */
function updateMoonPanel(info, moonPos){
  var sunDirFromEarth = normVec(subVec(SUN_POS, EARTH_POS));
  var moonDirFromEarth = normVec(subVec(moonPos, EARTH_POS));
  var L = lightInObserverFrame(sunDirFromEarth, moonDirFromEarth); // [kanan, atas, ke arah penonton]
  moonCloseLight.position.set(L[0]*5, L[1]*5, L[2]*5);
}
function subVec(a,b){ return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
function normVec(a){ var l=Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; }

/* Bulan utama (di scene 3D besar) juga dikunci-pasang-surut agar sisi yang sama selalu menghadap Bumi */
function tidalLock(){
  var dir = new THREE.Vector3(-moon.position.x, -moon.position.y, -moon.position.z);
  var heading = Math.atan2(dir.x, dir.z);
  moon.rotation.y = heading - Math.PI/2;   // bujur 0 pada tekstur (+X) selalu menghadap Bumi
}

/* ========================= EKSPLORASI (misi) ========================= */
var MISI = [
  { title:"Misi 1 — Cari Bulan Baru", hint:"Geser Bulan sampai berada pas di antara Matahari dan Bumi, segaris lurus.", targetIdx:0 },
  { title:"Misi 2 — Cari Purnama", hint:"Geser Bulan ke sisi yang berlawanan dengan Matahari, sampai Bumi ada di tengah-tengah.", targetIdx:4 },
  { title:"Misi 3 — Cari Kuartal (Separuh Terang)", hint:"Geser Bulan sampai tepat separuh bagiannya terang, membentuk sudut siku-siku dari Matahari.", targetIdx:[2,6] }
];
var misiState = { current:0, done:[false,false,false] };
var misiBody = document.getElementById("misiBody");
function renderMisi(){
  var m = MISI[misiState.current];
  misiBody.innerHTML = "";
  var h = document.createElement("div"); h.className="targets";
  var t = document.createElement("div"); t.className="target" + (misiState.done[misiState.current]?" done":"");
  t.innerHTML = '<span class="box"><svg class="ic" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg></span><span>'+m.title+'</span>';
  h.appendChild(t);
  misiBody.appendChild(h);
  var p = document.createElement("p"); p.textContent = m.hint; misiBody.appendChild(p);
}
document.getElementById("misiNav").addEventListener("click", function(ev){
  var b = ev.target.closest("button"); if(!b) return;
  misiState.current = +b.dataset.m;
  document.querySelectorAll("#misiNav button").forEach(function(x){ x.setAttribute("aria-selected", x===b?"true":"false"); });
  renderMisi();
});
function updateMisi(info, day){
  var m = MISI[misiState.current];
  var targets = Array.isArray(m.targetIdx) ? m.targetIdx : [m.targetIdx];
  if(targets.indexOf(info.index) !== -1 && !misiState.done[misiState.current]){
    misiState.done[misiState.current] = true;
    renderMisi();
    showToast("Berhasil! " + m.title.split("—")[1].trim() + " ditemukan.");
  }
}
renderMisi();

/* ========================= KUIS ========================= */
var QUIZ = [
  { q:"Mengapa Bulan terlihat bercahaya di langit malam?", opts:["Bulan punya cahaya sendiri","Bulan memantulkan cahaya Matahari","Bulan menyerap cahaya bintang","Bulan menyala karena panas Bumi"], correct:1,
    exp:"Bulan tidak bisa menyala sendiri. Yang kita lihat adalah cahaya Matahari yang dipantulkan oleh permukaan Bulan." },
  { q:"Apa yang membuat bentuk Bulan terlihat berubah-ubah?", opts:["Bayangan Bumi menutupi Bulan","Jarak Bulan ke Bumi berubah-ubah","Posisi Bulan, Bumi, dan Matahari terus berubah","Awan di langit menutupi Bulan"], correct:2,
    exp:"Saat Bulan bergerak mengelilingi Bumi, bagian Bulan yang kena sinar Matahari dan terlihat dari Bumi ikut berubah. Itulah sebabnya bentuknya terlihat berubah-ubah." },
  { q:"Pada fase apa seluruh sisi Bulan yang kita lihat terang penuh?", opts:["Bulan Baru","Kuartal Awal","Purnama","Sabit Akhir"], correct:2,
    exp:"Saat Purnama, Bumi ada di antara Matahari dan Bulan (hampir segaris), sehingga seluruh sisi Bulan yang menghadap kita terkena cahaya Matahari." },
  { q:"Kapan bayangan Bumi benar-benar menutupi Bulan?", opts:["Setiap Purnama","Setiap Bulan Baru","Hanya saat gerhana Bulan","Setiap malam"], correct:2,
    exp:"Bayangan Bumi menutupi Bulan hanya saat gerhana Bulan, dan ini jarang terjadi. Jalur Bulan sedikit miring, jadi bayangan Bumi biasanya meleset." },
  { q:"Kira-kira berapa lama satu putaran penuh fase Bulan (dari Bulan Baru sampai Bulan Baru lagi)?", opts:["1 hari","7 hari","29,5 hari","365 hari"], correct:2,
    exp:"Satu putaran penuh fase Bulan makan waktu sekitar 29,5 hari, atau kira-kira satu bulan." },
  { q:"Saat Bulan sedang 'membesar', dari sisi mana cahaya terangnya bertambah?", opts:["Selalu dari sisi kiri","Selalu dari sisi kanan","Acak, tidak tentu","Dari tengah ke pinggir"], correct:1,
    exp:"Saat membesar, cahaya terang bertambah dari sisi kanan sampai jadi Purnama. Setelah itu, cahayanya berkurang mulai dari sisi kiri." },
  { q:"Pada fase Bulan Baru, di mana letak Bulan?", opts:["Di antara Matahari dan Bumi","Di balik Bumi, jauh dari Matahari","Di dalam bayangan Bumi","Di samping Matahari"], correct:0,
    exp:"Saat Bulan Baru, Bulan ada di antara Matahari dan Bumi. Sisi Bulan yang terang menghadap Matahari, sedangkan sisi yang menghadap kita gelap." },
  { q:"Apa perbedaan gerhana Bulan dengan fase Bulan?", opts:["Keduanya sama saja","Gerhana Bulan terjadi saat Bulan masuk ke bayangan Bumi, fase tidak","Fase Bulan terjadi karena bayangan Bumi","Gerhana Bulan terjadi setiap hari"], correct:1,
    exp:"Fase Bulan terjadi tiap bulan karena posisi Bulan berubah. Gerhana Bulan jarang terjadi, yaitu saat Bulan masuk ke bayangan Bumi ketika Purnama." }
];
var quizState = { order: shuffle(QUIZ.slice()), idx:0, correct:0, total:0, answered:false };
function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i];a[i]=a[j];a[j]=t;} return a; }
var quizBody = document.getElementById("quizBody"), quizScoreEl = document.getElementById("quizScore"), quizNextBtn = document.getElementById("quizNext");
var quizProg = document.getElementById("quizProg"), quizBar = document.getElementById("quizBar");
function updateQuizHead(){
  var n = quizState.order.length;
  quizScoreEl.textContent = "Skor: " + quizState.correct + " / " + quizState.total;
  quizProg.textContent = "Soal " + Math.min(quizState.idx+1, n) + " dari " + n;
  quizBar.style.width = Math.round((quizState.idx / n) * 100) + "%";
}
function renderQuiz(){
  var n = quizState.order.length;
  quizBody.innerHTML = "";
  updateQuizHead();
  if(quizState.idx >= n){
    quizNextBtn.textContent = "Ulangi Kuis";
    var pct = Math.round(quizState.correct / n * 100);
    var msg = pct >= 80 ? "Hebat! Kamu sudah paham penyebab fase Bulan." : pct >= 50 ? "Bagus! Coba ulangi materi dan simulasi supaya makin paham." : "Jangan menyerah. Pelajari materi dan coba simulasi, lalu ulangi kuisnya.";
    var box = document.createElement("div"); box.className = "fb ok";
    box.innerHTML = '<b style="font-size:20px">Nilai kamu: ' + quizState.correct + ' dari ' + n + ' (' + pct + '%)</b><br>' + msg;
    quizBody.appendChild(box);
    return;
  }
  quizNextBtn.textContent = quizState.idx === n-1 ? "Lihat Hasil" : "Pertanyaan berikutnya";
  var item = quizState.order[quizState.idx];
  quizState.answered = false;
  quizNextBtn.disabled = true;
  var p = document.createElement("p"); p.style.fontWeight="800"; p.textContent = item.q; quizBody.appendChild(p);
  var wrap = document.createElement("div"); wrap.className="opts";
  item.opts.forEach(function(opt, i){
    var b = document.createElement("button"); b.type="button"; b.textContent = opt;
    b.addEventListener("click", function(){
      if(quizState.answered) return;
      quizState.answered = true; quizState.total++;
      var ok = i===item.correct;
      if(ok) quizState.correct++;
      b.classList.add(ok?"right":"wrong");
      if(!ok) wrap.children[item.correct].classList.add("right");
      var fb = document.createElement("div"); fb.className="fb " + (ok?"ok":"no");
      fb.textContent = (ok? "Benar! " : "Belum tepat. ") + item.exp;
      quizBody.appendChild(fb);
      quizNextBtn.disabled = false;
      updateQuizHead();
    });
    wrap.appendChild(b);
  });
  quizBody.appendChild(wrap);
}
quizNextBtn.addEventListener("click", function(){
  if(quizState.idx >= quizState.order.length){
    quizState = { order: shuffle(QUIZ.slice()), idx:0, correct:0, total:0, answered:false };
  } else { quizState.idx++; }
  renderQuiz();
});
renderQuiz();

/* ========================= TOAST ========================= */
var toastEl = document.getElementById("toast"), toastTimer=null;
function showToast(msg){
  toastEl.textContent = msg; toastEl.hidden = false; toastEl.style.opacity = "1";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ toastEl.style.opacity="0"; setTimeout(function(){ toastEl.hidden=true; },320); }, 2600);
}

/* ========================= TAB & PANEL ========================= */
document.getElementById("tabs").addEventListener("click", function(ev){
  var b = ev.target.closest("button[data-tab]"); if(!b) return;
  document.querySelectorAll("#tabs button[role=tab]").forEach(function(x){ x.setAttribute("aria-selected", x===b?"true":"false"); });
  document.querySelectorAll(".pane").forEach(function(p){ p.hidden = p.dataset.pane !== b.dataset.tab; });
});
var sideCard = document.getElementById("sideCard"), collapseIc = document.getElementById("collapseIc");
document.getElementById("collapseCard").addEventListener("click", function(){
  sideCard.classList.toggle("collapsed");
  collapseIc.innerHTML = sideCard.classList.contains("collapsed")
    ? '<path d="m9 18 6-6-6-6"/>' : '<path d="m15 18-6-6 6-6"/>';
});
document.getElementById("moonHelp").addEventListener("click", function(){
  document.querySelectorAll("#tabs button[role=tab]").forEach(function(x){ x.setAttribute("aria-selected", x.dataset.tab==="panduan"?"true":"false"); });
  document.querySelectorAll(".pane").forEach(function(p){ p.hidden = p.dataset.pane !== "panduan"; });
  if(sideCard.classList.contains("collapsed")) document.getElementById("collapseCard").click();
  showToast("Lihat panduan di sebelah kiri untuk penjelasannya ✨".replace(" ✨",""));
});

/* ========================= KONTROL BAWAH ========================= */
var daySlider = document.getElementById("daySlider");
daySlider.addEventListener("input", function(){ setPlaying(false); state.dayX10 = +daySlider.value; refreshAll(); });

var speedSlider = document.getElementById("speedSlider"), speedLbl = document.getElementById("speedLbl");
speedSlider.addEventListener("input", function(){ state.speed = +speedSlider.value; speedLbl.textContent = fmt1(state.speed) + "×"; });

var btnPlay = document.getElementById("btnPlay"), playIc = document.getElementById("playIc"), playLbl = document.getElementById("playLbl");
function setPlaying(v){
  state.playing = v;
  btnPlay.classList.toggle("primary", true);
  playLbl.textContent = v ? "Jeda" : "Mulai";
  playIc.innerHTML = v ? '<path d="M7 5h3v14H7zM14 5h3v14h-3z" class="f" stroke="none"/>' : '<path d="M7 5v14l11-7z" class="f" stroke="none"/>';
}
btnPlay.addEventListener("click", function(){ setPlaying(!state.playing); });
document.getElementById("btnReset").addEventListener("click", function(){ setPlaying(false); setDay(0); });

document.getElementById("chkOrbit").addEventListener("change", function(ev){ orbitLine.visible = ev.target.checked && state.view!=="earth"; });
document.getElementById("chkArrow").addEventListener("change", function(ev){ arrowSun2Earth.visible = ev.target.checked; });
var chkLabel = document.getElementById("chkLabel");
chkLabel.addEventListener("change", function(ev){ [lblSun,lblEarth,lblMoon].forEach(function(l){ l.hidden = !ev.target.checked; }); });

/* ---- tanda hari di bawah slider (0, 7.4, 14.8, 22.1, 29.5) ---- */
(function buildTicks(){
  var wrap = document.getElementById("ticks");
  [0,0.25,0.5,0.75,1].forEach(function(f){
    var i = document.createElement("i"); i.style.left = (f*100)+"%"; wrap.appendChild(i);
    var s = document.createElement("span"); s.style.left = (f*100)+"%"; s.textContent = fmt1(f*SYNODIC_DAYS);
    wrap.appendChild(s);
  });
})();

/* ========================= DUA MODE PANDANGAN ========================= */
var earthHud = document.getElementById("earthHud");
var btnViewSpace = document.getElementById("viewSpace"), btnViewEarth = document.getElementById("viewEarth");
var SPACE_FOV = 48, EARTH_VIEW_FOV = 66; // sudut pandang lebih lebar di "Dari Bumi" agar Bulan tak raksasa di layar
function setView(v){
  state.view = v;
  btnViewSpace.setAttribute("aria-pressed", v==="space");
  btnViewEarth.setAttribute("aria-pressed", v==="earth");
  earthHud.hidden = v!=="earth";
  atmosphere.visible = v!=="earth";
  orbitLine.visible = document.getElementById("chkOrbit").checked && v!=="earth";   // dari dalam orbit, garisnya tampak seperti pita di langit
  if(v==="earth"){
    cam.earthLook = true;
    camera.fov = EARTH_VIEW_FOV; camera.updateProjectionMatrix();
  } else {
    cam.earthLook = false;
    camera.fov = SPACE_FOV; camera.updateProjectionMatrix();
    focusOn(DEFAULT_CAM.target.clone(), DEFAULT_CAM.radius);
    cam.spherical.phi = DEFAULT_CAM.phi; cam.spherical.theta = DEFAULT_CAM.theta;
  }
}
/* Dipanggil tiap frame selama Mode "Dari Bumi": kamera berdiri di permukaan Bumi, tepat di titik
   yang menghadap Bulan, dan TERUS mengikuti arah Bulan (bukan posisi tetap) — supaya pengamat
   "dari Bumi" selalu melihat ke arah Bulan sungguhan, sesuai posisi orbit saat itu. */
function updateEarthViewCamera(dt){
  var dirToMoon = new THREE.Vector3().subVectors(moon.position, earth.position).normalize();
  var standPoint = earth.position.clone().addScaledVector(dirToMoon, EARTH_R*1.04);
  var followT = 1 - Math.pow(0.0008, dt); // mengejar posisi target secara mulus, tak peduli framerate
  camera.position.lerp(standPoint, clamp(followT,0,1));
  camera.up.set(0,1,0);
  camera.lookAt(moon.position);
}
btnViewSpace.addEventListener("click", function(){ setView("space"); });
btnViewEarth.addEventListener("click", function(){ setView("earth"); });

/* ========================= BLOOM SELEKTIF =========================
   Hanya Matahari (lapisan 1) yang berpendar: benda lain dihitamkan sementara pada lintasan bloom,
   lalu hasil blur ditambahkan ke gambar utama. Bila perangkat/pustaka tidak mendukung, jatuh ke render biasa. */
var post = null;
(function initPost(){
  if(!(THREE.EffectComposer && THREE.RenderPass && THREE.ShaderPass && THREE.UnrealBloomPass)) return;
  try{
    var w0 = Math.max(2, stage.clientWidth), h0 = Math.max(2, stage.clientHeight);
    var bloomLayer = new THREE.Layers(); bloomLayer.set(1);
    var darkMesh = new THREE.MeshBasicMaterial({ color:0x000000 });
    var darkPts = new THREE.PointsMaterial({ color:0x000000, size:0 });
    var darkLine = new THREE.LineBasicMaterial({ color:0x000000 });
    var saved = [];
    var renderPass = new THREE.RenderPass(scene, camera);
    var bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w0,h0), 0.5, 0.45, 0.0);
    var bloomComposer = new THREE.EffectComposer(renderer);
    bloomComposer.renderToScreen = false;
    bloomComposer.addPass(renderPass); bloomComposer.addPass(bloomPass);
    var finalPass = new THREE.ShaderPass(new THREE.ShaderMaterial({
      uniforms:{ baseTexture:{ value:null }, bloomTexture:{ value: bloomComposer.renderTarget2.texture } },
      vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main(){ gl_FragColor = texture2D(baseTexture, vUv) + texture2D(bloomTexture, vUv); }"
    }), "baseTexture");
    finalPass.needsSwap = true;
    var finalRT = null;
    if(renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget){
      var pr0 = renderer.getPixelRatio();
      finalRT = new THREE.WebGLMultisampleRenderTarget(w0*pr0, h0*pr0, { format: THREE.RGBAFormat });
    }
    var finalComposer = finalRT ? new THREE.EffectComposer(renderer, finalRT) : new THREE.EffectComposer(renderer);
    finalComposer.addPass(new THREE.RenderPass(scene, camera)); finalComposer.addPass(finalPass);
    function darken(o){
      if((o.isMesh || o.isPoints || o.isLine) && !bloomLayer.test(o.layers) && o.material && o.material.visible !== false){
        saved.push([o, o.material]);
        o.material = o.isMesh ? darkMesh : (o.isPoints ? darkPts : darkLine);
      }
    }
    post = {
      bloom: bloomComposer, final: finalComposer,
      render: function(){
        var clear = new THREE.Color(); renderer.getClearColor(clear);
        saved.length = 0; scene.traverse(darken);
        renderer.setClearColor(0x000000, 1);
        bloomComposer.render();
        renderer.setClearColor(clear, 1);
        for(var i=0;i<saved.length;i++) saved[i][0].material = saved[i][1];
        finalComposer.render();
      },
      setSize: function(w,h){ bloomComposer.setSize(w,h); finalComposer.setSize(w,h); }
    };
  }catch(e){ console.warn("Bloom dimatikan:", e); post = null; }
})();
function renderMain(){
  if(post){
    try{ post.render(); return; }
    catch(e){ console.warn("Bloom dimatikan:", e); post = null; renderer.setClearColor(0x03050f, 1); }
  }
  renderer.render(scene, camera);
}

/* ========================= RESIZE ========================= */
function resize(){
  var w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w,h,false);
  if(post && w>1 && h>1) post.setSize(w,h);
  camera.aspect = w/Math.max(1,h);
  camera.updateProjectionMatrix();
  var mv = document.getElementById("moonView");
  var mw = mv.clientWidth, mh = mv.clientHeight;
  moonRenderer.setSize(mw,mh,false);
  moonCam.aspect = mw/Math.max(1,mh);
  moonCam.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
// Kanvas hanya punya ukuran saat halaman Simulasi tampil; ResizeObserver memastikan ukuran benar
// setiap kali panel ditampilkan/disembunyikan oleh menu navigasi.
if(window.ResizeObserver){
  var ro = new ResizeObserver(function(){ if(!document.getElementById("app").hidden) resize(); });
  ro.observe(stage); ro.observe(document.getElementById("moonView"));
}
window.__simApi = {
  resize: resize,
  setDay: function(day){ setPlaying(false); setDay(Math.round(day*100)); },
  pause: function(){ setPlaying(false); }
};

/* ========================= LOOP ANIMASI ========================= */
var clock = new THREE.Clock();
var tmpV = new THREE.Vector3();
function projectLabel(obj3d, el, extraUp){
  tmpV.copy(obj3d.position); tmpV.y += extraUp||0;
  tmpV.project(camera);
  if(tmpV.z>1){ el.style.display="none"; return; }
  el.style.display="";
  var w = stage.clientWidth, h = stage.clientHeight;
  el.style.left = ((tmpV.x*0.5+0.5)*w) + "px";
  el.style.top = ((1-(tmpV.y*0.5+0.5))*h) + "px";
}
function animate(){
  requestAnimationFrame(animate);
  var dt = Math.min(clock.getDelta(), 0.1); // dt diklem agar tidak melompat saat tab tak aktif
  if(document.getElementById("app").hidden) return; // halaman lain sedang tampil: jangan render sia-sia

  if(state.playing){
    state.dayX10 += dt * state.speed * 100; // kecepatan: hari/detik (skala sentihari)
    if(state.dayX10 >= 2953) state.dayX10 -= 2953;
    daySlider.value = state.dayX10;
    refreshAll();
    clouds.rotation.y += dt * state.speed * 0.03;   // awan bergeser sedikit lebih cepat dari Bumi
    earth.rotation.y += dt * state.speed * 0.3; // rotasi Bumi ikut berhenti saat dijeda & ikut slider kecepatan
  }
  tidalLock();
  // Bulan di panel berputar pelan ke satu arah (~2 menit per putaran), hanya hiasan: cahaya tidak ikut berputar
  moonClose.rotation.y += dt * 0.05;

  // animasi kamera halus antar fokus (hanya berlaku di Mode "Luar Angkasa")
  if(!cam.earthLook && cam.animTo){
    cam.animT = Math.min(1, cam.animT + dt*2.2);
    var e = 1 - Math.pow(1-cam.animT, 3);
    cam.target.lerpVectors(cam.animFrom.target, cam.animTo.target, e);
    cam.spherical.radius = lerp(cam.animFrom.radius, cam.animTo.radius, e);
    if(cam.animT>=1) cam.animTo = null;
  }
  if(cam.earthLook){
    updateEarthViewCamera(dt);
  } else {
    applyCamera();
  }

  if(chkLabel.checked){
    projectLabel(sunGroup, lblSun, SUN_R*1.4);
    projectLabel(earth, lblEarth, EARTH_R*1.35);
    projectLabel(moon, lblMoon, MOON_R*1.6);
  }

  renderMain();
  moonRenderer.render(moonScene, moonCam);
}

/* ========================= INISIALISASI AKHIR ========================= */
ldStart("tex", "Memuat tekstur planet & Bulan…");
var texPending = 3;
function texOk(){ texPending--; if(texPending<=0){ ldDone("tex"); afterTex(); } }
earthTex.onUpdate = texOk; moonTex.onUpdate = texOk; sunTex.onUpdate = texOk;
// Tekstur berasal dari data: URI (sudah di memori), jadi pemuatannya langsung/sinkron pada praktiknya;
// batas waktu singkat ini hanya jaring pengaman bila onUpdate tidak terpicu pada versi Three.js tertentu.
setTimeout(function(){ if(texPending>0){ texPending=0; ldDone("tex"); afterTex(); } }, 80);

/* Model 3D .glb (Matahari, Bumi, Bulan, garis orbit). Hanya dipakai bila window.MODEL_URLS ada (versi situs/ZIP)
   dan GLTFLoader berhasil dimuat; bila gagal (mis. dibuka langsung lewat file://), bentuk bawaan tetap dipakai. */
function loadModels(done){
  var urls = window.MODEL_URLS;
  if(!urls || !THREE.GLTFLoader){ ldDone("model"); done(); return; }
  ldStart("model", "Memuat model 3D (.glb)…");
  var loader = new THREE.GLTFLoader(), left = 4, used = [];
  function fin(){ if(--left > 0) return; ldDone("model"); window.__glbUsed = used; done(); }
  function firstMesh(root){ var m = null; root.traverse(function(o){ if(!m && o.isMesh) m = o; }); return m; }
  var maxAni = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
  function useMap(mesh, src, strength){
    var sm = src && src.material; if(!sm) return;
    var dm = mesh.material;
    if(sm.map){ sm.map.anisotropy = maxAni; dm.map = sm.map; }
    // peta PBR yang ikut tertanam di .glb (4K): normal, roughness, emissive
    if(sm.normalMap){
      sm.normalMap.anisotropy = maxAni; dm.normalMap = sm.normalMap;
      var ns = sm.normalScale ? sm.normalScale.clone() : new THREE.Vector2(1, -1);   // GLTFLoader sudah memperhitungkan konvensi UV glTF
      dm.normalScale = ns.multiplyScalar(strength || 1);
    }
    if(sm.roughnessMap){ sm.roughnessMap.anisotropy = maxAni; dm.roughnessMap = sm.roughnessMap; dm.roughness = 1.0; }
    if(sm.emissiveMap){ sm.emissiveMap.anisotropy = maxAni; dm.emissiveMap = sm.emissiveMap; }
    dm.needsUpdate = true;
  }
  function swapGeo(mesh, src){ var old = mesh.geometry; mesh.geometry = src.geometry; if(old) old.dispose(); }
  function get(key, apply){
    var finished = false;
    function once(f){ if(finished) return; finished = true; f(); }
    loader.load(urls[key], function(g){
      once(function(){
        try{ apply(g); used.push(key); }catch(e){ console.warn("Model " + key + " tidak dapat dipakai:", e); }
        fin();
      });
    }, undefined, function(){ once(function(){ console.warn("Model .glb '" + key + "' gagal dimuat, memakai bentuk bawaan."); fin(); }); });
    setTimeout(function(){ once(fin); }, 8000);
  }
  get("matahari", function(g){ var m = firstMesh(g.scene); swapGeo(sun, m); useMap(sun, m); });
  get("bumi", function(g){
    var m = firstMesh(g.scene); swapGeo(earth, m);
    var sm = m.material;
    // geometri .glb memakai konvensi UV glTF (tanpa flipY); bila .glb tidak membawa peta tertentu, peta lama disesuaikan
    [nightTex, roughTex, earthNormalTex].forEach(function(t){ if(t){ t.flipY = false; t.needsUpdate = true; } });
    useMap(earth, m, EARTH_NORMAL_STRENGTH);
    if(sm && sm.normalMap){ clouds.visible = false; }
  });
  get("bulan", function(g){
    var m = firstMesh(g.scene);
    [moonNormalTex].forEach(function(t){ if(t){ t.flipY = false; t.needsUpdate = true; } });
    swapGeo(moon, m); useMap(moon, m, MOON_NORMAL_STRENGTH);
    moonClose.geometry = m.geometry; moonClose.scale.setScalar(1.35 / MOON_R); useMap(moonClose, m, MOON_NORMAL_STRENGTH);
  });
  get("orbit", function(g){
    scene.remove(orbitLine);
    orbitLine = g.scene; orbitLine.visible = document.getElementById("chkOrbit").checked;
    scene.add(orbitLine);
  });
}

/* Tekstur resolusi tinggi: setelah halaman tampil, peta yang sudah terpasang (2K/4K) diganti diam-diam dengan versi 8K
   (atau 4K bila perangkat tak sanggup) dari file di samping halaman. Bila gagal dimuat, peta lama tetap dipakai. */
function loadHD(){
  var hd = window.HD_TEX; if(!hd) return;
  var gl = renderer.capabilities, maxTex = gl.maxTextureSize || 4096;
  var ua = navigator.userAgent || "", mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.deviceMemory && navigator.deviceMemory < 4);
  var tier = (hd.t8 && maxTex >= 8192 && !mobile) ? hd.t8 : (hd.t4 && maxTex >= 4096 ? hd.t4 : null);
  if(!tier) return;
  window.__hdTier = (tier === hd.t8) ? "8K" : "4K";
  var ani = Math.min(8, gl.getMaxAnisotropy ? gl.getMaxAnisotropy() : 4);
  var em = earth.material, mm = moon.material;
  var pairs = [["earth", em.map], ["night", em.emissiveMap], ["rough", em.roughnessMap], ["earthNormal", em.normalMap], ["moon", mm.map], ["moonNormal", mm.normalMap]];
  var i = 0;
  (function next(){            // satu per satu agar memori tidak melonjak
    if(i >= pairs.length) return;
    var pr = pairs[i++], url = tier[pr[0]], tex = pr[1];
    if(!url || !tex){ next(); return; }
    var im = new Image();
    im.onload = function(){ tex.image = im; tex.anisotropy = ani; tex.needsUpdate = true; setTimeout(next, 300); };
    im.onerror = function(){ console.warn("Tekstur HD " + pr[0] + " tidak termuat; memakai versi lebih kecil."); next(); };
    im.src = url;
  })();
}
var texStarted = false;
function afterTex(){ if(texStarted) return; texStarted = true; loadModels(afterModels); }
function afterModels(){
  loadHD();
  ldStart("scene", "Menyusun Matahari, Bumi, dan Bulan…");
  refreshAll();
  ldDone("scene");

  ldStart("ui", "Menyiapkan panel & kontrol…");
  resize();
  setPlaying(true);
  ldDone("ui");

  ldStart("frame", "Merender tampilan pertama…");
  requestAnimationFrame(function(){
    renderMain();
    moonRenderer.render(moonScene, moonCam);
    ldDone("frame");
    ldFinish();
    animate();
  });
}
}
})();
