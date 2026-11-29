/* router.js — navigasi antar halaman (Beranda, Simulasi, Evaluasi, Profil) dalam satu file.
   Berdiri sendiri dari simulasi 3D, sehingga menu & materi tetap bisa dibuka walau WebGL gagal. */
(function(){
"use strict";
var ROUTES = { beranda:"pageHome", simulasi:"app", evaluasi:"pageEval", profil:"pageProfil" };
var current = "beranda";
function byId(i){ return document.getElementById(i); }

function render(){
  Object.keys(ROUTES).forEach(function(k){
    var el = byId(ROUTES[k]); if(!el) return;
    var show = (k === current);
    if(k === "simulasi") show = show && !!window.__simReady;
    el.hidden = !show;
  });
  document.querySelectorAll("#navLinks button").forEach(function(b){
    if(b.dataset.go === current) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current");
  });
  if(current === "simulasi" && window.__simApi){ window.__simApi.resize(); }
  if(current !== "simulasi" && window.__simApi){ /* simulasi berhenti dirender otomatis saat tersembunyi */ }
}
window.__routeRefresh = render;

function go(name){
  if(!ROUTES[name]) name = "beranda";
  current = name;
  try{ if(location.hash !== "#" + name) history.replaceState(null, "", "#" + name); }catch(e){}
  render();
  var page = byId(ROUTES[name]); if(page && page.scrollTo) page.scrollTo(0,0);
}

function scrollToId(id){
  var el = byId(id); if(!el) return;
  var page = byId("pageHome");
  setTimeout(function(){ el.scrollIntoView({ behavior:"smooth", block:"start" }); }, 30);
}

document.addEventListener("click", function(ev){
  var more = ev.target.closest("[data-more]");
  if(more){
    var card = more.closest(".mcard"), box = card.querySelector(".more");
    var open = box.hidden;
    box.hidden = !open;
    more.setAttribute("aria-expanded", String(open));
    more.querySelector("span").textContent = open ? "Tutup" : "Pelajari";
    card.classList.toggle("open", open);
    return;
  }
  var sc = ev.target.closest("[data-scroll]");
  var g = ev.target.closest("[data-go]");
  if(g){
    go(g.dataset.go);
    if(g.dataset.go === "simulasi"){
      if(g.dataset.day !== undefined && window.__simApi){ window.__simApi.setDay(parseFloat(g.dataset.day)); }
      if(g.dataset.tab){
        var t = document.querySelector('#tabs button[data-tab="' + g.dataset.tab + '"]'); if(t) t.click();
        var sc2 = byId("sideCard"); if(sc2 && sc2.classList.contains("collapsed")) byId("collapseCard").click();
      }
    }
    if(g.dataset.scroll) scrollToId(g.dataset.scroll);
    return;
  }
  if(sc) scrollToId(sc.dataset.scroll);
});

/* gambar 8 fase di materi 4 (tombol: buka simulasi pada hari fase tersebut) */
(function buildPhases(){
  var box = byId("homePhases"); if(!box) return;
  var NAMES = ["Bulan Baru","Sabit Awal","Kuartal Awal","Cembung Awal","Purnama","Cembung Akhir","Kuartal Akhir","Sabit Akhir"];
  var BINS = [[0.02,1],[0.18,1],[0.5,1],[0.82,1],[0.98,1],[0.82,0],[0.5,0],[0.18,0]];
  var ns = "http://www.w3.org/2000/svg";
  BINS.forEach(function(b, i){
    var R=42, f=b[0], waxing=!!b[1], k=1-2*f, rx=Math.abs(k)*R;
    var so = waxing?1:0, st = (k>=0)?(waxing?0:1):(waxing?1:0);
    var d = "M50,"+(50-R)+" A"+R+" "+R+" 0 0 "+so+" 50,"+(50+R)+" A"+rx+" "+R+" 0 0 "+st+" 50,"+(50-R)+" Z";
    var btn = document.createElement("button");
    btn.type="button"; btn.className="phaseBtn"; btn.dataset.go="simulasi"; btn.dataset.tab="panduan";
    btn.dataset.day = (i * 29.53 / 8).toFixed(2);
    btn.title = "Lihat " + NAMES[i] + " di simulasi";
    btn.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="moon-dark"/><path d="'+d+'" class="moon-lit"/><circle cx="50" cy="50" r="42" class="moon-rim"/></svg><span>'+NAMES[i]+'</span>';
    box.appendChild(btn);
  });
})();

/* tombol "lanjut tanpa simulasi" bila WebGL/Three.js gagal */
var skip = byId("ldSkip");
if(skip) skip.addEventListener("click", function(){ var l = byId("loader"); l.hidden = true; });

window.addEventListener("hashchange", function(){ var h = location.hash.replace("#",""); if(ROUTES[h]) go(h); });
var h0 = location.hash.replace("#","");
go(ROUTES[h0] ? h0 : "beranda");
})();
