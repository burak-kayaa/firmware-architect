# Firmware Architect: Progress

> Son güncelleme: 2026-12-10

## Mevcut durum

**v1.0: oyunun tamamı oynanabilir durumda.** Kullanıcı MVP yerine doğrudan tam oyunu istedi ("Ben MVP istemiyorum"),
hız modları (×1/×3/×10), hızla ölçeklenen çevrimdışı ilerleme, backend'siz statik tarayıcı oyunu ve baştan sona
kesintisiz geliştirme talep etti. PWA kararı bana bırakıldı: PWA ve ek olarak tek dosyalık sürüm yapıldı.

Kaynak: [github.com/burak-kayaa/firmware-architect](https://github.com/burak-kayaa/firmware-architect). Yayın: [https://firmware.burkaya.com/](https://firmware.burkaya.com/)
(GitHub Pages, `main`'e her push'ta `.github/workflows/pages.yml` ile testler + build + deploy).

## Yapılanlar

| Alan | İçerik | Konum |
|---|---|---|
| Simülasyon | Phase 0 modelinin 6 çağa genellenmesi: çok çekirdek ve çok düğüm, bellek bant genişliği, DSP/NPU, güvenilirlik (deadline miss, fault), olay modifier'ları | `src/core/sim/model.ts` |
| İçerik | 87 yükseltme (225 seviye), 40 araştırma, 9 olay, 33 başarım, 9 perk, 47 ansiklopedi girdisi | `src/core/content/`, [CONTENT.md](CONTENT.md) |
| Oyun mantığı | Satın alma ve kurulum kapıları, what-if preview, araştırma, otomasyon, olaylar, başarımlar, prestij, kesin zaman entegrasyonu, çevrimdışı ilerleme, hız | `src/core/game/` |
| Kayıt | localStorage, yedek ve bozuk kayıt kopyası, doğrulama ve onarım, migration altyapısı, `FA1:` dışa/içe aktarma, tek sekme kilidi | `src/core/game/save.ts`, `src/app/storage.ts` |
| Arayüz | Üst bar, constraint ladder, kaynaklar, CPU zaman çubuğu, teşhis paneli, what-if, mağaza (öneri şeridi, filtreler), araştırma, otomasyon, olaylar, log, başlangıç ekranı, çevrimdışı raporu, ayarlar, başarımlar, ansiklopedi, nesil/prestij, dışa aktarma, sıfırlama | `src/ui/` |
| Kart (board) | 320×180 pixel art: breadboard → PCB → rack → SoC → ASIC, veri paketleri, darboğaz vurgusu, ısı, fan, LED'ler, RTOS görev izi, çağ geçişi, pop-in animasyonları, 7 lehim maskesi rengi | `src/render/` |
| Ses | WebAudio ile üretilen efektler ve çağa göre ton değiştiren isteğe bağlı müzik | `src/audio/audio.ts` |
| Yayın | PWA (manifest, ikonlar, service worker), tek dosyalık build, ikon üreticisi | `vite.config.ts`, `public/`, `tools/gen-icons.ts` |
| Araçlar | Bot tabanlı denge simülatörü, Chromium smoke testi, içerik dokümanı üreticisi | `tools/` |
| Duyarlı tasarım | ≥ 1280 px üç sütun, 1001–1279 px kart + yan panel, ≤ 1000 px sekmeler | `src/ui/styles.css` |
| Son görev | Final Mission "Carrington": Era 7, 3 araştırma, 10 görev yükseltmesi, uçuş konfigürasyonu, fırlatma ve OTA, 12 dk güneş fırtınası, Safe Mode, yedek sonda, sonda sahnesi, final ekranı, Flight Heritage, 7 başarım, 8 ansiklopedi girdisi, EN/TR | [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md), `src/core/game/mission.ts`, `src/ui/MissionPanel.tsx`, `src/render/probe.ts` |
| Görev Kontrol | Son görevin yedi evresine minigame, yıldızlar, S+ notu, 3 başarım, geliştirici modunda evreye atlama (D-060) | `src/core/minigames/`, `src/core/game/control.ts`, `src/ui/Minigame.tsx` |
| Paylaşma | Yedi kart türü, üç biçim; görsel, video ve metin olarak paylaşma; bağlantı önizleme görseli (D-064) | `src/share/`, `src/ui/Share.tsx` |
| Projenin adı | Açılışta isteğe bağlı ad, eski kayıtlara bir kez sorma (D-065) | `src/core/game/name.ts`, `src/ui/NameField.tsx` |

## Doğrulananlar (2026-12-07, Node 26, Chromium)

- **Tip kontrolü:** `npm run typecheck` temiz (strict, `erasableSyntaxOnly`).
- **Birim testleri:** `npm test` → 7 dosya, 91 test geçti. Spec §31'deki listenin tamamı karşılanıyor: pasif gelir,
  FPS bağımsızlığı, satın alma kuralları, maliyet büyümesi, üst sınırlar, ön koşullar, CPU/RAM darboğazları, sensör
  workload'u, DMA, boşta kapasitenin gelir üretmemesi, çoklu darboğaz, termal kısma, preview'in durumu değiştirmemesi ve
  gerçek alımla aynı sonucu vermesi, kayıt/yükleme, eski kayıtlar, bozuk kayıtlar, çevrimdışı gelir (bir kez alınabilir,
  8 saat sınırı, geri giden saat), büyük sayılar, ekonomik kilitlenme. Ayrıca golden test (Era 1–2 sonuçları Phase 0
  referans modeliyle birebir aynı), içerik bütünlüğü ve kart yerleşimi (çakışma yok, her şey tuvalde).
- **Denge kontrolleri:** `npm run balance -- checks` → 16/16 geçti (ilk alım 10 sn, ilk darboğaz 1:35, Era 2 25:31,
  Era 4 2:53, bitiş 7:41, 6 stratejide en uzun bekleme < 20 dk, 4 rastgele botta kilitlenme yok). Ayrıntı: [BALANCING.md](BALANCING.md).
- **Uçtan uca:** `npm run e2e` → 14/14 kontrol geçti: başlangıç ekranı, ×10 ile başlama, elle işlem, ilk yükseltme,
  kartın çizilmesi, yeniden yüklemede ilerlemenin korunması, 2 saatlik yokluğun ×10 ile 20 saatlik rapor olarak gelmesi,
  hız değişimi, ayarlardan dışa aktarma, ağ kapalıyken service worker ile açılış, dar ekranda yatay kaydırma olmaması,
  tek dosyalık sürümün `file://` ile hiçbir ek istek yapmadan çalışması, konsolda hata olmaması.
- **Görsel inceleme:** Her çağ (bot kayıtlarıyla) 1440×900, 1200×800 ve 390×844'te, bütün modallar, çevrimdışı raporu ve
  başlangıç ekranı ekran görüntüleriyle kontrol edildi. Bulunan sorunlar düzeltildi (taşmalar, okunamayan metinler,
  yanıltıcı "<%1 kayıp" mesajı, Escape tuşunun yarışı).

Son görev (2026-12-09): `npm test` → 10 dosya, 143 test; `npm run balance:mission -- checks` → 7/7; `npm run e2e` →
görev adımı dahil geçti; teklif, hazırlık, fırtına, CME, Safe Mode, sonuç ve final ekranları EN/TR ve 390 px'te ekran
görüntüleriyle kontrol edildi.

Görev Kontrol (2026-12-10): `npm run check` baştan sona geçti (13 dosya, 174 test; minigame zorluk kontrolleri; e2e'de
bir minigame'in reddedilmesi, oynanması ve uçuşun sürmesi). Yedi görev 1440×900 ve 390 px'te ekran görüntüsüyle incelendi.

Örnek oynanışlar ve müzik düzeltmesi (2026-12-11): `npm run check` baştan sona geçti (13 dosya, 180 test; e2e'de gösterinin
adımları, oyun saatinin durması ve müziğin ilk tıklamayla başlaması). Altı gösteri EN/TR, 1440×900 ve 390 px'te incelendi.

Paylaşma (2026-12-11): `npm run check` baştan sona geçti (14 dosya, 187 test; e2e'de biçimler, PNG ve video indirme, görseli
ve metni kopyalama). Kartlar oyunun başında, ortasında ve sonunda, üç biçimde incelendi. Telefonun kendi paylaşım menüsü ve
Safari denenmedi.

Projenin adı (2026-12-11): `npm run check` geçti (15 dosya, 192 test; e2e'de adlı başlangıç, eski kayda bir kez sorma ve finalde ad).

## Doğrulanmayanlar (dürüst durum)

- **Oyuncu testi yok.** Eğlence, anlaşılırlık ve gömülü sistem uzmanlarının görüşü ölçülmedi. Pacing sayıları botlardan geliyor.
- **Yalnızca Chromium'da test edildi.** Firefox ve Safari (özellikle iOS Safari'de PWA ve ses) denenmedi.
- **Ses kulakla dinlenmedi.** WebAudio kodu hata vermeden çalışıyor, ama efektlerin ve müziğin kulağa nasıl geldiği kontrol edilmedi.
- **Gerçek cihazda PWA kurulumu** (telefon, masaüstü) ve düşük güçlü cihazlarda performans denenmedi.
- **Ekran okuyucu** ile test yapılmadı. ARIA rolleri, odak yönetimi ve klavye kullanımı kodda var.
- **Son görev oyuncuyla oynanmadı.** 12 dakikalık fırtınanın temposu ve okunurluğu yalnızca botlarla ve ekran
  görüntüleriyle ölçüldü. Rastgele görev botları ve Heritage 5 fırtınası ölçülmedi.
- **Minigame'ler insanla oynanmadı.** Zorluk eşikleri insan benzeri botlarla ayarlandı; telefonda dokunma hissi ve yeni
  efekt sesleri denenmedi.
- **Saatlerce süren oturumlar:** bellek sızıntısı için uzun süreli tarayıcı testi yapılmadı (simülasyon tarafı botlarla 18 saat koşuldu).

## Bilinen sınırlamalar

- Oyun metinleri bileşenlerin ve içerik dosyalarının içinde. Yerelleştirme için ayrı bir metin tablosu yok (OD-15).
- Kaldırılan içerik için iade mekanizması yazılmadı. Kayıt yükleyici bilinmeyen içeriği düşürüyor. İlk içerik kaldırmada eklenmeli (OD-08).
- Tek dosyalık sürümde service worker ve "uygulama olarak yükle" yok (tasarım gereği).
- Prestij sonrası nesiller botlarla dengelenmedi. Perk etkileri testli, ama 2. ve sonraki nesillerin süresi ölçülmedi.

## Sıradaki adımlar

1. Firefox ve Safari'de deneme, telefonda PWA kurulumu (canlı adresten).
2. Oyuncu testi: ilk 30 dakika anlaşılıyor mu, darboğaz teşhisi işe yarıyor mu, hangi hız seçiliyor.
3. Prestij döngüsünün botlarla dengelenmesi.

## Oturum günlüğü

| Tarih | Yapılan |
|---|---|
| 2026-12-07 | Phase 0: brief analizi, denge modeli ve bot simülatörü, A–I dokümanları. |
| 2026-12-07 | Kullanıcı tam oyunu, hız modlarını ve statik/PWA dağıtımı onayladı. Simülasyon 6 çağa genellendi, içerik yazıldı, oyun mantığı, denge aracı, arayüz, pixel-art kart, ses, PWA ve tek dosya build, e2e testi ve dokümanlar tamamlandı. |
| 2026-12-07 | İlk commit, GitHub'a push ve GitHub Pages yayını (Actions workflow'u). |
| 2026-12-09 | Son görev "Final Mission: Carrington": tasarım dokümanı, çekirdek, denge botları, arayüz, sonda sahnesi, final ekranı, EN/TR metinler, testler ve dokümanlar (D-048…D-056). |
| 2026-12-10 | Görev Kontrol: son görevin her evresine isteğe bağlı minigame, yıldız ödülleri ve S+ notu (D-060). |
| 2026-12-10 | Fırlatma sahnesi; Gecikmeli kumanda yıldızları sondayı soğutuyor, S+ her donanımla ulaşılabilir (D-061). |
| 2026-12-11 | Projeye ad verme (D-065); paylaşılan bağlantılar ve önizleme `firmware.burkaya.com` adresini kullanıyor. |
| 2026-12-11 | Sistemi görsel, video ya da metin olarak paylaşma (D-064). |
| 2026-12-11 | Geliştirici modunda uçuş evrelerini geçme (D-063). Her minigame'in önüne örnek oynanış, daha kısa yönergeler (D-062). Ayarlarda açık olan müzik artık ilk tıklama ya da tuşla başlıyor. |
