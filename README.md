# Moon Phases

Media pembelajaran interaktif tentang sistem Matahari–Bumi–Bulan dan fase Bulan untuk siswa kelas 6 SD (IPAS).
Situs statis: tidak perlu database, Node.js, atau proses build. Cukup unggah foldernya ke hosting statis.

Pengembang: Muhammad Amiyandi Sabirin (NIM 2510130210006)
Mata kuliah: Pemrograman Komputer dan Teknologi — Dosen pengampu: Brezto Asagi Dewantara, S.Pd., M.Pd.

## Isi paket

```
index.html              halaman utama (Beranda, Simulasi, Evaluasi, Profil dalam satu halaman)
css/style.css           tampilan
js/config.js            daftar sumber Three.js & lokasi model .glb (ubah di sini bila file dipindah)
js/math.js              rumus posisi Bulan & penentuan fase (dari vektor Matahari–Bumi–Bulan)
js/app.js               scene 3D, simulasi, panel, kuis
js/router.js            menu/halaman
js/textures.js          tekstur cadangan 2K yang sama (dipakai bila model .glb tidak bisa dimuat)
assets/models/          matahari.glb, bumi.glb, bulan.glb, orbit_bulan.glb  (model 3D glTF biner)
assets/textures/        tekstur 2K (cadangan) dan roughness & lampu kota 4K; tekstur 8K ada di paket terpisah moon-phases-tekstur-8k.zip
assets/img/             potret pengembang, ikon situs
vendor/                 Three.js r128, GLTFLoader, dan efek bloom (salinan lokal, lisensi MIT) -> tidak butuh internet/CDN
serve.py                server lokal sederhana untuk mencoba di komputer sendiri
.nojekyll               agar GitHub Pages menyajikan semua folder apa adanya
```

## Mencoba di komputer sendiri

Model .glb dimuat lewat jaringan, sehingga peramban memblokirnya bila `index.html` dibuka langsung (alamat `file://`).
Cara paling mudah:

1. Pastikan Python 3 terpasang.
2. Buka terminal di folder ini, jalankan `python serve.py` (atau `python3 serve.py`).
3. Peramban terbuka otomatis ke http://localhost:8000

Jika `index.html` tetap dibuka langsung dengan klik dua kali, situs tetap berjalan: Matahari, Bumi, dan Bulan memakai
bentuk bawaan (bola bertekstur yang identik), hanya saja tidak memakai file .glb.

## Deploy ke web

Unggah **isi folder ini** (bukan file ZIP-nya) ke salah satu layanan di bawah. `index.html` harus berada di akar situs.

- **Netlify**: buka app.netlify.com/drop, seret folder ini ke halaman tersebut.
- **GitHub Pages**: unggah isi folder ke repositori, lalu Settings → Pages → pilih branch `main` dan folder `/ (root)`.
- **Cloudflare Pages / Vercel**: buat proyek baru, pilih unggah langsung atau hubungkan repositori; build command dikosongkan, output directory `/`.
- **Hosting biasa (cPanel/Apache/Nginx)**: unggah isi folder ke `public_html` (atau root situs).
  Bila server tidak mengenali `.glb`, tambahkan MIME `model/gltf-binary` (biasanya tidak wajib).
- Wajib memakai **HTTPS** atau localhost agar semua fitur peramban modern berjalan baik.

## Catatan teknis

- Teknologi: HTML, CSS, JavaScript, Three.js r128 (3D), WebGL (rendering), glTF/GLB (model), Google Fonts (huruf; bila offline, huruf bawaan sistem dipakai).
- Model .glb dibuat dengan skrip (bola dengan pemetaan UV standar, tekstur PBR 4K tertanam (warna dasar, normal, roughness, emissive); orbit berbentuk tabung tipis dengan kemiringan 5°).
  Skala dibuat untuk tampilan belajar, bukan skala astronomi asli (Bumi = 1, Matahari = 2, Bulan = 0,27).
- Jika perlu mengganti model, timpa file di `assets/models/` dengan nama yang sama. Model pertama (mesh pertama) di tiap file yang dipakai.
- Peramban yang disarankan: Chrome, Edge, Firefox, atau Safari versi terbaru dengan WebGL aktif.

## Lisensi pustaka

Three.js © para kontributor three.js, lisensi MIT (lihat `vendor/LICENSE-threejs.txt`).
