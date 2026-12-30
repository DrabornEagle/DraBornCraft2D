# Devam

Son güncelleme: 2026-12-30

## Durum

- İlk sürüm hazır: v0.1, Android kodu 1.
- Oyun: 3 diyar, 7 biyom, 8 koruyucu, 120 eşya, 60 tarif, 24 görev. Launcher, karakter atölyesi, 3D harita, HD dokular ve ayrı inen Full HD paket.
- Sunucu Cloudflare'de çalışıyor: `draborncraft2d.draborneagle.workers.dev`. Hesap, arkadaşlık, davet, 6 kişilik ortak dünya.
- Site klasörü `DrabornEagle_Web/DraBornCraft2D`. `draborncraft2d-web-sync.yml` akışı `live` dalından kopyalar.

## Denenenler

- Birim testleri, canlı sunucu testi, iki oyunculu tarayıcı testi (arkadaş, katılma, blok ve koruyucu eşitlemesi, oda sahibinin ayrılması).
- Android güncelleyicisi yerel testlerle: yalnız değişen dosya iner, bozuk dosya reddedilir, çevrimdışı açılır, açılamayan yama geri alınır.
- APK bir telefonda ya da emülatörde henüz çalıştırılmadı.

## Sırada

- Yayında: `main` ve `live` dalları açık, site `main` dalından yayınlanıyor.
- Depo sırlarını ekle: `DBC_KEYSTORE_B64`, `DBC_KEYSTORE_PASSWORD`. Sonra Actions, Android, Run workflow (dal: `main`). v0.1 sürümü ve APK böyle açılır.
- Depo ayarlarından varsayılan dalı `main` yap, açıklama ve site adresini ekle (oturumdan değiştirilemiyor).
- APK'yı gerçek telefonda dene: ilk açılış, dokunmatik, güncelleme, performans.
- Google Play'e yüklenirse Play imza anahtarının SHA-256 özetini sitedeki `.well-known/assetlinks.json` kaydına ekle.
