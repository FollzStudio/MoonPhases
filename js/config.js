/* Konfigurasi situs. Ubah di sini bila file dipindah. */
window.__THREE_SRC_LIST__ = [
  "vendor/three.min.js",                                                  // salinan lokal (utama)
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",    // cadangan CDN
  "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"
];
window.HD_TEX = {   // tekstur 8K dipasang otomatis bila perangkat kuat; perangkat lain tetap memakai 4K di dalam .glb
  t8: { earth:"assets/textures/earth_day_8k.jpg", moon:"assets/textures/moon_8k.jpg", earthNormal:"assets/textures/earth_normal_8k.jpg", moonNormal:"assets/textures/moon_normal_8k.jpg", night:"assets/textures/earth_emissive_4k.jpg", rough:"assets/textures/earth_rough_4k.jpg" }
};
window.__EXTRA_SRC_LIST__ = ["vendor/GLTFLoader.js", "vendor/three-postprocessing.js"];  // pemuat .glb + efek bloom
window.MODEL_URLS = {                                                     // model 3D (glTF biner)
  matahari: "assets/models/matahari.glb",
  bumi:     "assets/models/bumi.glb",
  bulan:    "assets/models/bulan.glb",
  orbit:    "assets/models/orbit_bulan.glb"
};
