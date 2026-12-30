# DraBornCraft2D

2D ile 2.5D izometrik görünüm arasında katlanan, blok tabanlı hayatta kalma ve üretim oyunu. Web (`www.draborneagle.com/DraBornCraft2D/`) ve Android.

## Oturum kuralı

Oturum başında DEVAM.md dosyasını oku. Her iş bitince DEVAM.md'yi güncelle ve commit et.

## Yapı

- `src/core`: ortam, girdi, matematik, iskelet, kayıt.
- `src/world`: üretim (`gen.js`), blok tablosu, ağ örgüsü, sahne nesneleri. Ağ örgüsü `worker.js` içinde kurulur.
- `src/game`: oyun döngüsü (`game.js`), kamera ve ışık (`stage.js`), koruyucular (`bossKits.js`, `gokyutan.js`), eşyalar, görevler.
- `src/launcher`, `src/ui`, `src/map`, `src/net`, `src/audio`: launcher ve yama motoru, HUD ve paneller, 3D harita, çevrimiçi oyun, ses.
- `server/`: Cloudflare Worker ve üç Durable Object (`Account`, `World`, `Gate`).
- `android/`: Java istemci, yama alan `Updater.java`.
- `tools/manifest.mjs`: yama listesi. `tools/banner.py`: README görselleri (`pip install fonttools brotli` ister).
- `public/packs/fhd`: isteğe bağlı 1024 piksellik doku paketi, APK'ya girmez.

## Komutlar

```bash
npm install
npm run dev
npm test
npm run build
DBC_API=https://draborncraft2d.draborneagle.workers.dev node --test test/server.test.mjs   # canlı sunucu, geçici hesap açıp siler
gradle -p android testReleaseUnitTest assembleRelease                                      # önce npm run build
```

## Sürüm çıkarma

- Yalnız oyun değiştiyse `main` dalına gönder. `yayin.yml` derler, `live` dalına koyar. Launcher'lar ve site oradan alır.
- Android kodu değiştiyse `src/core/env.js` içindeki `VERSION` ile `CODE` ve `android/app/build.gradle` içindeki `versionName` ile `versionCode` değerlerini birlikte artır. `android.yml` imzalı APK'yı GitHub sürümü olarak açar. Sürüm notu `docs/SURUM.md` dosyasından gelir, her sürümde yenile.
- APK sürümü için depo sırları gerekir: `DBC_KEYSTORE_B64`, `DBC_KEYSTORE_PASSWORD`.
- Sunucu değiştiyse `server/` içinde `npx wrangler deploy`.

## Kurallar

- Anahtar, şifre ya da kullanıcı verisi depoya girmez. `teslim/` klasörü ve `*.keystore` yok sayılır.
- Blok numaraları (`blocks.js`) ve eşya kimlikleri kayıtlarda durur. Var olanı değiştirme, yenisini sona ekle.
- `gen.js` değişirse eski dünyaların arazisi de değişir. Yeni içeriği var olan araziyi bozmadan ekle.
- Arayüz metinleri Türkçe, renkler `src/ui/style.css` başındaki değişkenlerden. Mor kullanma.
- Yeni tarif, görev ya da adak eklenince `test/dunya.test.mjs` oyunun hâlâ bitirilebildiğini denetler.
