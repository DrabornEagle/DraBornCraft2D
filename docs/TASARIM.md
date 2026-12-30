# Tasarım kararları

## Tek dünya, iki görünüm

Dünya gerçek 3B bloklardan oluşur. 2D ayrı bir harita değildir: kamera yandan bakışa iner, görüş açısı daralır ve oyuncunun bulunduğu dilimin önündeki bloklar kesilir. Bu yüzden 2.5D'de kazdığın tünel 2D'de de oradadır. Geçiş 1,25 saniye sürer ve fizik, hareket düzlemini aynı anda değiştirir.

| Diyar | Boyut kuralı |
| --- | --- |
| Vaeloria | Oyuncu seçer, mağarada kendiliğinden katlanır |
| Gök Adaları | Hep 2D |
| Boşluk Aynası | Her 22 saniyede döner |

Koruyucu savaşlarında boyutu koruyucu belirler.

## Koruyucular

Her koruyucu bir adakla çağrılır, kendi arenasında dövüşür ve kalbini bırakır. Yedi kalp Kıyamet Çanı'nı verir. Gökyutan çanın çalındığı yerde belirir, çevredeki blokları ve ağaçları gerçekten söker ve beş fazda büyür.

## Çevrimiçi oyun

Odadaki en eski oyuncu yaratıkları ve koruyucuyu yönetir, ayrılırsa görev sıradakine geçer. Bloklar, sandıklar ve yenilen koruyucular sunucuda durur. Bir dünyaya sahibinin ya da içerideki birinin arkadaşı girebilir. Hesap için e-posta istenmez, şifre yerine geçen kurtarma kodu verilir.

## Güncelleme

Her derleme `manifest.json` üretir: dosya yolu, SHA-256 özeti ve boyu. Android istemcisi yalnız farklı dosyaları indirir, özetleri doğrular ve yeni sürüme geçer. Yeni sürüm açılışı tamamlayamazsa bir sonraki açılışta önceki sürüme döner.

## Görünüm

Mürekkep yeşili zemin, parşömen metin, kehribar, yeşim ve mercan vurgular. Panellerin köşesi oyunun fikri gibi katlanır. Başlıklar Grenze Gotisch, metinler Sofia Sans Condensed.
