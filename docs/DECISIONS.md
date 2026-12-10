# Firmware Architect: Decisions

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07 (Phase 0'da yazıldı, tam oyunun ardından güncellendi)
> **Kapsam:** I. Open Design Decisions (açık kararlar) ve sonuçları, verilmiş kararların kaydı (decision log).
> Kullanıcı tam oyunu istedi ve geri kalan kararları bana bıraktı. Her açık konunun altındaki **Sonuç** satırı
> oyunda gerçekte ne yapıldığını söyler.
> Spec §33: "kararları gerekçeleriyle kaydet". Yeni karar eklenirken ID'ler değişmez. Geri alınan karar silinmez, **Superseded** olarak işaretlenir.

---

## 1. Açık konular (I) ve sonuçları

Phase 0'da önerilen seçenek **kalın**. Altındaki **Sonuç** satırı v1.0'daki durumu verir.

### OD-01 Tıklama mekaniğinin rolü

| Seçenek | Etki |
|---|---|
| **A. USER butonu: `1 + %2 × gelir`, ≤ 15/sn (mevcut model)** | İlk dakikayı hızlandırır (ilk alım 10 sn → 1 sn), sonra küçük bir bonus olarak kalır. Idle oyuncuyu cezalandırmaz. |
| B. Sabit değer (1 kredi) | İlk 30 sn dışında anlamsız. |
| C. Gelirin büyük oranı (%10+) | Aktif oyunu zorunlu kılar, idle doğasıyla çatışır. Autoclicker sorunu doğar. |
| D. Tıklama yok | Spec §29 MVP'de "manuel işlem butonu veya tıklama mekaniği" istiyor. |

**Öneri: A.** Simülasyonda 4 tık/sn ile oynayan oyuncu Era 2'ye ~2 dk önce ulaştı. Fark anlamlı ama zorlayıcı değil.

**Sonuç: A uygulandı.** "Process a sample" butonu ve Space tuşu: `1 + %2 × gelir`, saniyede en fazla 15. Prestij perk'i "Hands-on Debugging" değerini artırır.

### OD-02 Uygulama açıkken arka plan sekmesi

| Seçenek | Etki |
|---|---|
| **A. Uygulama açıkken geçen her saniye tam verim** | Basit ve adil. Ekonomi kesin entegrasyon kullandığı için tarayıcı throttling'inin önemi yok. |
| B. N dakikadan uzun gizli kalırsa offline verimliliği uygula | "Sekmeyi açık bırak" istismarını engeller ama oyuncuya ceza gibi gelir ve karmaşıktır. |

**Öneri: A.** Tek oyunculu bir oyunda istismarın maliyeti yok. Offline verimlilik yalnızca uygulama kapalıyken uygulanır.

**Sonuç: B'ye yakın bir çözüm (D-029).** Tarayıcılar gizli sekmede `requestAnimationFrame`'i durdurur. Döngü sekme gizlenince kaydedip durur, geri gelince aradaki süre çevrimdışı ilerleme olarak (offline verim, 8 saat sınırı, hız çarpanı) eklenir ve raporlanır. Arka planda simülasyon koşmaz, pil harcanmaz.

### OD-03 Termal model: steady-state mi, dinamik mi?

| Seçenek | Etki |
|---|---|
| **A. Steady-state ekonomi + görsel olarak gecikmeli sıcaklık göstergesi** | Preview = gerçek sonuç. Offline tutarlı. Test edilebilir. |
| B. Termal kütle (sıcaklık zamanla değişir) | Daha gerçekçi ama gelir zamana bağlı olur. Preview ve offline hesabı zorlaşır. |

**Öneri: A.** Dinamik termal davranış Phase 7'de **Turbo Boost** mekaniği olarak gelebilir (kısa süreli overclock patlaması, aktif oyuncu ödülü).

**Sonuç: A uygulandı.** Sıcaklık steady-state hesaplanır. Turbo Boost yapılmadı.

### OD-04 Güç aşımı: throttling mi, brownout/reset mi?

| Seçenek | Etki |
|---|---|
| **A. Clock kısılır (graceful degradation)** | Spec §10.7 ile uyumlu: sistem tamamen durmaz. Tek formül. |
| B. Brownout: periyodik reset, gelir kaybı | Gerçekçi ama cezalandırıcı ve rastgele hissettirir. Steady-state'i bozar. |

**Öneri: A.** Gerçek davranış Encyclopedia'da "Game abstraction" notuyla anlatılır.

**Sonuç: A uygulandı.** Güç aşımı clock'u kısar. Ayrıca güç sınırına yakın tasarımlarda geçici "Brownout Warning" olayı çıkabilir (D-034). Ansiklopedide "How the Game Simplifies" girdisi var.

### OD-05 MVP'de Era 3'ün kapsamı

| Seçenek | Etki |
|---|---|
| **A. Yalnızca giriş: RTOS finali + "Era 3" teaser'ı** | MVP ~85 dk. Hipotez testi için yeterli. İçerik maliyeti düşük. |
| B. Era 3 tam (message queues, deadline miss, öncelikler) | +3–5 hafta içerik ve mekanik. Hipotez doğrulanmadan risk. |

**Öneri: A.** Spec §29 MVP'nin amacını hipotez testi olarak tanımlıyor.

**Sonuç: geçersiz (superseded).** Kullanıcı MVP yerine tam oyunu istedi. Era 3–6 eksiksiz yapıldı (D-024).

### OD-06 Geliri düşüren satın almalar

| Seçenek | Etki |
|---|---|
| **A. İzin ver, preview uyarsın, onay iste (ayardan kapatılabilir)** | Trade-off'lar gerçek kalır (ör. termal sınırda overclock −%3,8). Oyuncu öğrenir. |
| B. Engelle | Güvenli ama trade-off'ları öldürür ve "neden alamıyorum?" sorusunu doğurur. |
| C. Sessizce izin ver | Kötü sürpriz (SPI L1 −%44). |

**Öneri: A.** Fiziksel olarak imkânsız durumları ise kurulum kapıları zaten engelliyor (D-008).

**Sonuç: A uygulandı.** Kartta "Lowers income" rozeti, onay penceresi gelir düşüşünü, trade-off'u ve darboğazın nereye kayacağını gösterir. Ayarlardan kapatılabilir.

### OD-07 Progressive disclosure: gizlemek mi, kilitli göstermek mi?

| Seçenek | Etki |
|---|---|
| A. Her şeyi baştan kilitli göster | Hedefleri görünür kılar ama ilk ekran 25 kartla boğulur. |
| B. Koşul sağlanana kadar tamamen gizle | Sade ama oyuncu neyin geleceğini bilmez. |
| **C. Hibrit: mevcut çağın kartları ihtiyaç doğunca açılır. Bir sonraki çağın yalnızca anahtar yükseltmesi teaser olarak görünür.** | İlk ekran 2 kart, ama "32-bit MCU" hedefi erkenden görünür. |

**Öneri: C.** Kurallar: [GAME_DESIGN.md §B.7](GAME_DESIGN.md).

**Sonuç: C uygulandı.** Her çağın anahtar yükseltmesi (`teaser`) koşullar sağlanmadan kilitli görünür. Metrikler ve kategoriler ilk ihtiyaçta açılır.

### OD-08 İçerik değişince eski kayıtlar

| Seçenek | Etki |
|---|---|
| **A. Kaldırılan veya düşürülen seviyelerin bedeli güncel fiyattan iade edilir** | Oyuncu kaybetmez. Migration basit kalır. |
| B. Eski seviyeler korunur (grandfathering) | Denge bozulur, iki ekonomi birden yaşar. |
| C. Kayıt sıfırlanır | Kabul edilemez (spec §27.4). |

**Öneri: A.**

**Sonuç: kısmen.** Kayıt yükleyici bilinmeyen içeriği düşürür, sayıları onarır, sürüm migration'larını sırayla çalıştırır ve daha yeni sürümün kaydını reddeder. İade mekanizması henüz yazılmadı, çünkü hiçbir içerik kaldırılmadı. İlk kaldırmada eklenmeli.

### OD-09 Büyük sayılar

| Seçenek | Etki |
|---|---|
| **A. MVP'de `number` (double)** | MVP değerleri < 10¹⁵. Tam sayı doğruluğu korunur, bağımlılık yok. |
| B. Baştan `break_infinity.js` benzeri mantissa/üs | Prestige ve uzun oyun için gerekli olabilir. MVP'de gereksiz karmaşıklık. |

**Öneri: A.** Sayı biçimlendirici ve ekonomi API'si `number` dışına taşınabilecek şekilde tek modülde tutulur. Prestige tasarlanırken yeniden değerlendirilir.

**Sonuç: A uygulandı.** Tam oyun ~10¹⁶ krediye ulaşıyor, prestijle daha yukarı çıkabiliyor. `double` 10³⁰⁸'e kadar yetiyor. Biçimlendirici `Vg` (10⁶³) sonrasında bilimsel gösterime geçiyor, ayarlardan bilimsel gösterim seçilebiliyor.

### OD-10 İçerik uzunluğu: spec'in 5 saat/24 saat hedefleri

| Seçenek | Etki |
|---|---|
| **A. MVP ~85 dk aktif oyun. 5 sa/24 sa hedefleri Phase 7 (Era 3+, prestige).** | Hipotezi hızlı test eder. İçerik ~85. dakikada tükenir, gelir 57.300/sn'de düzleşir. |
| B. Maliyetleri ölçekleyip aynı içeriği 3–5 saate yay | Bütün maliyetler ×k olunca (tıklamayan oyuncu için) zaman ekseni tam olarak ×k ölçeklenir. k = 3 ile içerik ~4,3 saate uzar ama iki alım arası en uzun boşluk 7:29'dan 22:27'ye çıkar. Idle oyuncuya uygun, aktif oyuncuyu sıkar. |
| C. MVP'ye Era 3 içeriği ekle | OD-05 B ile aynı risk. |

**Öneri: A.** Playtest sonrasında oyuncular daha uzun MVP isterse, maliyet büyüme katsayıları ×1,2–1,5 ile esnetilebilir.

**Sonuç: geçersiz (superseded).** Tam oyun ×1 hızda ~7,5–13 saat sürüyor. Daha kısa oyun isteyenler için ×3 ve ×10 hız var (D-025).

### OD-11 Geç oyundaki "ölü" yükseltmeler

Hiçbir stratejide anlık gelir getirmeyenler: Flash Expansion L1/L2 (enabler), SPI L2, Watchdog (offline).

| Seçenek | Etki |
|---|---|
| A. Olduğu gibi bırak, UI'da "Unblocks" ve "Offline ×1.5" etiketleri | Flash ve Watchdog için doğru çözüm. |
| **B. SPI L2'yi MVP'den çıkarıp Era 3 içeriğine taşı, Flash ve Watchdog için A** | MVP sonunda haberleşme zaten darboğaz değil (CPU bağlıyor). L2 ancak çok çekirdekli çağda anlam kazanır. |
| C. SPI L2'yi yeniden ayarla (ör. FFT bayt çarpanı ×3) | Haberleşmeyi yapay olarak yeniden darboğaz yapar. Geç oyunda gereksiz döngü. |

**Öneri: B.**

**Sonuç: kısmen.** SPI L2 Era 2'de kaldı ama DMA Controller şartına bağlandı (`levelRequires`). Watchdog kartında "Offline efficiency" satırı görünür. Kurulum kapısı engellerinde kart neyin eksik olduğunu yazar.

### OD-12 Yol haritası sırası: darboğaz UI'ı ne zaman?

| Seçenek | Etki |
|---|---|
| A. Spec §30 sırası: Diagnostics ve Preview Phase 5'te | İlk playtest'ler darboğazı göremeyen oyuncuyla yapılır. Hipotez yanlış negatif verebilir. |
| **B. Minimal Constraint Ladder, CPU zaman çubuğu ve kart Δ'ları Phase 2'de. Tam teşhis paneli ve what-if tablosu Phase 5'te.** | Hipotez (spec §29) Phase 2 sonunda placeholder grafiklerle test edilebilir. |

**Öneri: B.** Ayrıntı: [ROADMAP.md](ROADMAP.md).

**Sonuç: geçersiz.** Oyun tek seferde yapıldı. Constraint ladder, teşhis paneli ve what-if önizlemesinin tamamı v1.0'da var.

### OD-13 Oyunun adı

| Seçenek | Değerlendirme |
|---|---|
| **Firmware Architect** | Tanımlayıcı, akılda kalıcı. Oyuncunun rolünü söylüyor (mimar = tasarım kararları). |
| Bare Metal / Embedded / Silicon Loop / Clock Cycle / Overclock / Bit by Bit… | "Bare Metal" ve "Overclock" güçlü ama çok kullanılan kelimeler. Arama ve marka çakışması riski yüksek. |

**Öneri: Firmware Architect** (çalışma adı olarak). Yayından önce itch.io, Steam ve marka araması yapılmalı.

**Sonuç: Firmware Architect.** Marka araması henüz yapılmadı.

### OD-14 Platform ve dağıtım sırası

**Öneri:** Web (itch.io, statik hosting) → masaüstü (Tauri ile Steam) → mobil (responsive/PWA, gerekirse Capacitor).
MVP yalnızca web ve masaüstü tarayıcısı. Alternatif olan "önce Steam" daha fazla paketleme işi ve daha yavaş geri bildirim demek.

MVP yalnızca web ve masaüstü tarayıcısı. Alternatif olan "önce Steam" daha fazla paketleme işi ve daha yavaş geri bildirim demek.

**Sonuç:** Kullanıcı backend'siz statik tarayıcı oyunu istedi. Web (statik + PWA) ve tek dosyalık sürüm yapıldı (D-027, D-028). Masaüstü paketleme yapılmadı.

### OD-15 Oyun dili ve yerelleştirme

**Öneri:** MVP arayüzü İngilizce. Gömülü sistem terimleri zaten İngilizce ve hedef kitle global. Bütün metinler
`strings.en.ts` tablosunda tutulur. Türkçe yerelleştirme Phase 7'de. Alternatif: baştan iki dil (+%15–20 UI işi, MVP'de gereksiz).

`strings.en.ts` tablosunda tutulur. Türkçe yerelleştirme Phase 7'de. Alternatif: baştan iki dil (+%15–20 UI işi, MVP'de gereksiz).

**Sonuç: kısmen.** Arayüz İngilizce. Metinler ayrı bir tabloda değil, bileşenlerde ve içerik dosyalarında duruyor. Yerelleştirme gelirse önce metinler tabloya taşınmalı.

### OD-16 Büyük ve anlık kazançsız yatırımların sunumu (32-bit MCU, Interrupt, RTOS)

Simülasyonda greedy oyuncunun alımlarının %38'i anlık gelir getirmiyor (headroom ve enabler).

| Seçenek | Etki |
|---|---|
| **A. Kartta "Unlocks / Raises ceiling" bölümü: kapasite Δ'ları, açtığı yükseltmeler ve "bunu + en iyi devam hamlesini alırsan" önizlemesi** | Enabler alımın değeri görünür olur. Preview motoru zaten 2 adımlı hesabı yapabiliyor. |
| B. Yalnızca gelir Δ'ı göster | Oyuncu "hiçbir şey olmadı" hissine kapılır (A.2 risk #3). |

**Öneri: A.**

**Sonuç: kısmen.** Kart; gelir, darboğaz geçişi, talep, işlem başına değer, en çok değişen iki kapasite oranı, güvenilirlik ve offline verim satırlarını gösterir. Fareyle üstüne gelince sol panelde tam what-if tablosu, kaynak çubuklarında "sonra" değerleri ve ladder'da hayalet işaretler açılır. Araştırma kartları "Unlocks …" listesini gösterir. "Bunu + en iyi devam hamlesi" iki adımlı önizlemesi yapılmadı.

---

## 2. Decision log (verilmiş kararlar)

| ID | Karar | Alternatifler | Gerekçe | Durum |
|---|---|---|---|---|
| D-001 | Ekonomi **steady-state snapshot** ile çalışır: `credits += income × dt` | Tick tabanlı dinamik simülasyon | FPS'ten bağımsız ve kesin. Preview = sonuç. Offline aynı formül. Test edilebilir. | Kabul |
| D-002 | Bütün kısıtlar **ops/s**'ye çevrilir: `X = min(D, caps…)` | Çarpımsal verim cezaları | Darboğaz tek ve okunabilir. "Boşta kapasite gelir üretmez" kuralı yapısal olarak garanti. | Kabul |
| D-003 | Kayıp dağılımı **waterfall** ile yapılır (Constraint Ladder) | Orantılı dağıtım. Yalnızca binding gösterme. | Aynı kayıp iki kez sayılmaz. "Sonra ne çözülmeli?" sorusunu cevaplar. | Kabul |
| D-004 | Flash yalnızca **kurulum kapısı** | Throughput cezası | Gerçekçi ("kod sığmıyor"), anlaşılır, throughput'u karıştırmaz. | Kabul |
| D-005 | Güç ve ısı **tek bir clock governor** ile CPU'yu kısar | Ayrı cezalar. Brownout. | Fiziksel olarak doğru yön, çifte ceza yok, graceful degradation. | Kabul |
| D-006 | Zamanlama: `U_sched = 1/(1 + k(N−1))` | Görev simülasyonu | State Machine ve RTOS'a gerçek rol verir. Spec §29 "karmaşık task scheduling simülasyonu" MVP dışı. | Kabul |
| D-007 | Bellek: Little's law, `R` B per op/s | Kuyruk simülasyonu | Steady-state ile uyumlu. Throughput ile doğrusal. | Kabul |
| D-008 | **Kurulum kapıları:** flash, statik SRAM ≤ %85, çevre birimi gücü ≤ beslemenin ve termal bütçenin %70'i | Gelir cezaları | Fiziksel olarak imkânsız sistemleri ve −%90 sürprizlerini engeller. Ön koşulları fiziksel nedenlerden üretir. | Kabul |
| D-009 | **Hiçbir üretim alımı geliri %5'ten fazla düşüremez** (test edilen kural) | Kural yok | Production/infrastructure ayrımının güvenilir kalması için. Ölçülen en kötü −%2,96. | Kabul |
| D-010 | Teknoloji yığını: **TypeScript + Vite + Preact + @preact/signals + Canvas2D + Vitest** | Phaser, PixiJS, Godot, Unity, Rust | UI ağırlıklı oyun, tek kod tabanında headless simülasyon, minimum bağımlılık ([TECHNICAL_DESIGN.md §E](TECHNICAL_DESIGN.md)) | Kabul, uygulandı. `@preact/signals` yerine 90 satırlık bir store (subscribe/notify) yetti (TECHNICAL_DESIGN §G). |
| D-011 | Doküman dili Türkçe, teknik terimler ve oyun içi metinler İngilizce | Tamamen İngilizce | Kullanıcının çalışma dili Türkçe. Oyunun hedef kitlesi global. | Kabul |
| D-012 | Denge, kod yazılmadan önce **headless bot simülasyonuyla** doğrulanır (`prototype/balance-model`) | Elle tablo | Spec §28.2. Pacing, deadlock ve trade-off'lar ölçülebilir hâle geldi. | Kabul |
| D-013 | Offline: 8 saat sınırı, verim %50 → %75 (Watchdog). Uygulama açıkken tam verim. | Sınırsız offline. Tam verim. | Spec §22. Watchdog'a anlam verir. OD-02'ye bağlı. | Kabul, D-026 ve D-029 ile genişletildi |
| D-014 | Tıklama `1 + %2 × gelir`, ≤ 15/sn, USER butonu olarak sunulur | Bkz. OD-01 | İlk dakikayı hızlandırır, sonra bonus olarak kalır. | Kabul, uygulandı |
| D-015 | Her MCU ailesinin **kendi clock hattı** var. 8-bit Clock Speed, 32-bit MCU ile emekliye ayrılır. | Tek clock yükseltmesi | 8-bit'in 20 MHz sınırı ile 32-bit PLL'i farklı fizik. Tek hatla 32-bit geçişi ya bedava ya cezalı oluyordu. | Kabul |
| D-016 | UART 230400 baud'da durur. Daha yüksek bant genişliği SPI ile gelir. | UART 1 Mbaud+ | SPI'ı anlamlı kılar. Gerçekçi bir gateway sınırı. | Kabul |
| D-017 | Döngü başına enerji **clock ayarına** bağlıdır (voltaj), kısılmış clock'a değil | Etkin clock'a bağlı | Termal sınırda overclock'un bedelini öğretir. DVFS'e anlam verir. | Kabul |
| D-018 | İşleme aşamaları talebi değil **işlem başına değeri** artırır. CPU darboğazında bile net pozitif olacak şekilde ayarlanır (+%5–10). | Talep artırma | Üretim kuralını (D-009) korur ve "değer yoğunluğu" kararını yaratır. | Kabul |
| D-019 | MVP ekonomisinde **rastgelelik yok** | Rastgele olaylar (spec §21) | Spec §29: ileri seviye rastgele olaylar MVP dışı. Determinizm testleri. | **Superseded** (D-034) |
| D-020 | Çağ geçişleri **ekleyicidir**: sıfırlama yok, eskiyen yükseltmeler emekliye ayrılır | Çağ başında kısmi sıfırlama | Tek sistem, sürekli evrim (spec §2). Sıfırlama prestige'e (Phase 7) ait. | Kabul |
| D-021 | MVP içeriği 25 yükseltme, Era 1–2 tam, Era 3 girişi | Spec'in 20'lik listesi | Spec listesinin tamamı + 5 gerekçeli ek ([UPGRADE_CATALOG.md](UPGRADE_CATALOG.md)) | **Superseded** (D-024). 25 yükseltme Era 1–2'nin çekirdeği olarak kaldı. |
| D-022 | Kaynak satırları **talep oranı** gösterir (CPU `D / Cap`, %100'ü aşabilir) | Gerçek anlık kullanım | Darboğaz zincirinde sırada ne olduğunu gösterir. Spec §16.3 örneği ("CPU Demand 112%") ile uyumlu. | Kabul |
| D-023 | Formül tipindeki maliyetler `ceil(taban × büyüme^L − 1e-6)` | Düz `ceil` | Float artefaktını önler (`20000 × 1,6²` → 51.201 yerine 51.200). | Kabul |
| D-024 | **Tam oyun**, MVP değil: 6 çağ, araştırma, otomasyon, olaylar, başarımlar, prestij, ansiklopedi | Spec §29 MVP'si, sonra genişleme | Kullanıcı kararı: "Ben MVP istemiyorum". İçerik: [CONTENT.md](CONTENT.md). | Kabul |
| D-025 | **Oyun hızı ×1 / ×3 / ×10.** İlk ekranda seçilir, her an değiştirilebilir. Oyun zamanı = gerçek zaman × hız. Araştırma, olaylar ve otomasyon dahil her şey hızlanır. | Tek hız. Yalnızca gelir çarpanı. | Kullanıcı kararı. Zaman çarpanı dengeyi bozmaz: botlarda bitiş süresi hızla tam olarak bölünüyor (BALANCING §0.2). | Kabul |
| D-026 | **Çevrimdışı ilerleme hızla ölçeklenir:** 8 saat sınırı gerçek zamana uygulanır, sonra hızla çarpılır. Offline verim %50'den başlar, Watchdog ile %75, güvenilirlik yükseltmeleri ve perk ile artar, Autonomous Optimization ile %100. Çevrimdışıyken olay olmaz, araştırma ve otomasyon sürer. Rapor bir kez alınır. | Hızdan bağımsız offline. | Kullanıcı kararı. Hız seçen oyuncunun beklentisiyle tutarlı. | Kabul |
| D-027 | **Backend yok.** Kayıt `localStorage`'da: ana kayıt, oturum başında yenilenen yedek, bozuk kaydın incelemek için saklanan kopyası. 10 saniyede bir ve sayfa gizlenince kaydedilir. Dışa aktarma `FA1:` + base64 JSON veya dosya. | Bulut kaydı | Kullanıcı kararı (statik oyun). Depolama engelliyse oyun yine çalışır ve uyarır. | Kabul |
| D-028 | **PWA + tek dosya.** `dist/`: manifest, ikonlar, içerik hash'li önbellekle service worker (cache-first, yeni sürümde "Update installed" bildirimi). `dist-single/index.html`: script, stil ve fontlar gömülü, `file://` ile çalışır, service worker yok. | Yalnızca PWA. Yalnızca düz statik site. | Kullanıcı seçimi bana bıraktı. PWA çevrimdışı açılış ve kurulum verir. Tek dosya ise sunucusuz paylaşım ve arşiv için. | Kabul |
| D-029 | **Gizli sekme = yokluk.** Döngü `requestAnimationFrame` ile çalışır. Sekme gizlenince kaydedip durur, dönüşte 10 saniyeden uzun boşluk çevrimdışı ilerleme olarak uygulanır ve raporlanır. | OD-02 A: arka planda tam verim | Tarayıcı zaten arka planda rAF'ı durduruyor. Bilgisayar uykusu ve donmuş sekme aynı yoldan geçer. Arka planda CPU ve pil harcanmaz. | Kabul |
| D-030 | **Tek sekme kilidi.** `localStorage` üzerinde kalp atışlı kilit. İkinci sekme "Open in another tab" ekranı gösterir. "Play here" kilidi devralır ve kaydı yeniden okur. Kilidi kaybeden sekme kaydetmeyi bırakır. | Kilit yok | İki sekme birbirinin ilerlemesini ezmesin. Uyanan eski bir sekme yeni ilerlemenin üstüne yazamaz. | Kabul |
| D-031 | **Era 3–6 model genişlemeleri:** çok çekirdek ve düğüm için paralel verim `1/(1 + sync·(P−1))`; düğümler tek uplink'i paylaşır ve düğüm başına koordinasyon trafiği ekler; yeni kaynaklar bellek bant genişliği (`membw`) ve hızlandırıcılar (`accel`, DSP/NPU); güvenilirlik: deadline miss ∝ fazla görev × CPU baskısı², fault ∝ √düğüm. | Her çağ için ayrı model | Tek formül ailesi, tek darboğaz dili. Yeni stat'lar nötr değerdeyken sonuç Phase 0 ile birebir aynı (golden test). | Kabul |
| D-032 | **Araştırma:** başta kredi, sonra oyun zamanı. Era 2'de RTOS ile başlar, Era 1'de araştırma yok. 1 slot, R&D Lab ile 2 slot ve hız. Bitince adındaki yükseltmeleri açar. | Araştırma puanı gibi ayrı bir para birimi | Tek para birimi ekonomiyi okunur tutar. Süre, büyük teknolojilere "geliştirme" hissi verir. | Kabul |
| D-033 | **Otomasyon satın alınır:** Bottleneck Analyzer (Era 2, öneri ve geri ödeme süreleri), R&D Lab, Workload ve Infrastructure auto-buyer'ları, Automatic Fault Recovery, Research Automation, Autonomous Optimization. Oyuncu anahtarlar ve harcama limitiyle (kredinin yüzdesi) kontrol eder. Otomasyon yalnızca geliri artıran seçenekleri alır, altyapıyı yalnızca bağlayıcı kaynağın kapasitesini artırıyorsa. | Baştan otomasyon. Hiç otomasyon. | Spec §20: otomasyon kazanılır ve oyuncu kontrolünde kalır. Kötü alım yapmayan otomasyon idle oyunu bozmaz. | Kabul |
| D-034 | **Sistem olayları** (D-019'un yerine): tohumlu deterministik RNG, 30 oyun saniyesinde bir zar, en fazla 2 aktif olay. Yalnızca tasarım mümkün kıldığında çıkar (ör. Buffer Overflow yalnızca RAM darboğazında). Geçicidir, elle çözülür, adı verilen yükseltmeyle önlenir, çevrimdışı olmaz. | Rastgele cezalar. Olay yok. | Spec §21 ve §25: olaylar ders verir, cezalandırmaz. Denge aracı olaysız, yok sayılan ve çözülen modları ölçer (etki < %2 süre). | Kabul |
| D-035 | **Prestij: Next Silicon Generation.** Era 4'ten itibaren. `AP = floor((nesil kredisi / 10¹¹)^0,25)`. 9 kalıcı perk. Kart, kredi ve araştırma sıfırlanır; başarımlar, ayarlar ve perk'ler kalır. Prestijden önce yedek kaydı yazılır. | Çağ başına sıfırlama | Tek sistem fikri bir nesil boyunca korunur. Sıfırlama oyuncunun seçimi. | Kabul |
| D-036 | **Başarımlar ekonomiye dokunmaz**, lehim maskesi renklerini açar | Gelir bonusu | Denge bozulmaz. Görsel ödül kartın kendisinde. | Kabul |
| D-037 | **Kart 320×180 iç çözünürlükte** çizilir ve tamsayı katıyla büyütülür. Yerleşim saf fonksiyondur ve testlidir (parçalar çakışmaz, tuvalden taşmaz). Aşamalar: breadboard → PCB → rack → SoC → ASIC. | Serbest ölçek, sprite atlası | Keskin pikseller. Asset dosyası yok, her şey koddan çizilir. Çağ geçişi tek bakışta görünür. | Kabul |
| D-038 | **Ses dosyası yok:** efektler ve müzik WebAudio ile üretilir. Müzik varsayılan kapalı. Ses ilk kullanıcı etkileşiminden sonra başlar. | Ses dosyaları | Boyut sıfır, çevrimdışı ve tek dosya sürümüyle uyumlu. | Kabul |
| D-039 | **Fontlar paketle gelir** (IBM Plex Sans/Mono, @fontsource, latin + latin-ext (D-043), yalnızca woff2 önbelleğe alınır) | Google Fonts | Dış istek yok: gizlilik, çevrimdışı açılış, tek dosya sürümü. | Kabul |
| D-040 | **Kayıp raporu toplam kaybı gösterir.** Banner ve teşhis paneli `potansiyel − gelir` değerini ve kapasiteyi aşan diğer kaynakları yazar. Waterfall dağılımı ladder'da kalır. | Yalnızca bağlayıcı kaynağın waterfall payı | Birden çok kaynak aynı anda aşıldığında bağlayıcı kaynağın payı küçük kalıyordu ("<%1 kayıp") ve oyuncuyu yanıltıyordu. | Kabul |
| D-041 | **Yayın: GitHub Pages, GitHub Actions ile.** Public depo `burak-kayaa/firmware-architect`. `main`'e her push'ta `.github/workflows/pages.yml` testleri çalıştırır, `dist/`'i derler ve Pages'e yükler. | `dist/`'i elle yüklemek, `gh-pages` dalı | Kullanıcı Pages'te yayın istedi. Pages ücretsiz planda public depo ister, kullanıcının diğer projeleri de public. Derleme çıktısı depoya girmez, her yayından önce testler çalışır. | Kabul |
| D-042 | **Dar ekranda Mağaza'nın üstünde kart (board peek).** ≤1000 px'te Mağaza sekmesinin tepesinde yapışkan bir çubuk durur. Elle yapılan her kurulumdan sonra kart 4,5 saniye açılır, yeni parça o an "pop" animasyonuyla belirir, çubukta "Kuruldu: …" yazar. "Kartı göster" ile kalıcı sabitlenir (tercih cihaza kaydedilir, varsayılan kapalı). Gizli kart tuvalleri çizim yapmaz; görünür oldukları ilk karede değişikliği yakalar. | Satın alınca Kart sekmesine otomatik geçmek | Kullanıcı isteği: tek sütunlu yerleşimde alınan parça görünmüyordu. Sekme değiştirmek alışverişi böler; açılan katman kartları kaydırmaz. Otomatik alıcı kurulumları peek'i açmaz. | Kabul |
| D-043 | **Türkçe dil desteği.** Arayüz metinleri `src/i18n/en.ts` sözlüğünde, `tr.ts` aynı tipi uygular (eksik anahtar derleme hatası). Oyun içeriği (yükseltme, araştırma, olay, başarım, perk, ansiklopedi) kimliğe göre `content-tr.ts` / `ency-tr.ts` tablolarından yerinde çevrilir; İngilizce asıllar yedeklenir, dil değişimi anlıktır. Günlük kayıtları yapısal mesaj (`LogEntry.m`) taşır ve gösterimde o anki dilde yeniden üretilir; eski kayıtlar `text` ile görünür. Dil kayda değil cihaza (`firmware-architect/lang`) yazılır, ilk açılışta tarayıcı diline bakılır. Sayı ekleri (K, M, B…) ve ondalık nokta evrensel kalır; yüzde Türkçede `%50`, süreler `3dk 05sn`. Fontlara latin-ext alt kümesi eklendi (ğ, ş, ı). | Kaydın içinde dil ayarı; i18n kütüphanesi | Kayıt içe aktarmak dili değiştirmemeli. Bağımlılıksız, tip güvenli, testli (`tests/i18n.test.ts`). | Kabul |
| D-044 | **Mağaza kartları katalog sırasında sabit.** Yükseltmeler `CATALOGUE` sırasıyla listelenir, hiç yeniden sıralanmaz. Darboğazı çözen en iyi üç yükseltme üstteki ayrı şeride taşınmaz, yerinde rozetle işaretlenir. Tamamen kurulan kart listeden çıkmaz, yerinde "✓ Kurulu" kartı olarak kalır (ulaştığı seviye ve ansiklopedi bağlantısıyla); ayrı "Tamamen kurulu" listesi yoktur. Yeni açılan kart katalogdaki yerine girer. Emekliye ayrılan yükseltmeler (D-020) gizlenir. Araştırma sekmesi de `RESEARCH` sırasındadır: başlatılan proje en üste taşınmaz, yerinde ilerleme çubuğuyla görünür; biten proje de yerinde "✓ Tamamlandı" kartı olarak kalır ve açtığı yükseltmeleri gösterir. | Alınabilir önce, sonra maliyete göre sıralama; "Fixes bottleneck" şeridi | Kullanıcı isteği: her satın almada maliyet değiştiği için kartlar yer değiştiriyordu, oyuncu aradığını bulamıyordu. Sabit yer, kas hafızası kurar. | Kabul |
| D-045 | **Duraklatma.** Üst çubuktaki hız seçicinin başında ⏸ düğmesi, kısayolu **P**. `Settings.paused` kayda yazılır. Duraklatılmışken oyun zamanı donar: gelir, araştırma ilerlemesi, olaylar, otomasyon ve oyun süresi durur; kapalıyken veya sekme gizliyken çevrimdışı ilerleme de olmaz (`applyOffline` saati ileri alır, rapor üretmez). Yükseltme kurmak ve araştırma başlatmak serbesttir, elle işlem kapalıdır. Kart donar (paketler, fan, LED'ler), kurulum pop-in'i ve çağ geçişi oynar. Bir hız seçmek oyunu devam ettirir. Sekme başlığı "⏸" ile başlar. | Yalnızca canlı simülasyonu durdurmak, çevrimdışı ilerlemeyi sürdürmek | Kullanıcı isteği. "Duraklat" her yerde aynı anlama gelmeli: oyuncu durdurduğu oyunu döndüğünde aynı yerde bulur. Durdurup plan yapmak (kredini harcamak) idle oyunda değerli. | Kabul |
| D-046 | **Satın alma düğmesi fiyatı gösterir.** Yükseltme ve araştırma kartlarında düğmede "Kur" / "Araştırmayı başlat" yerine fiyat yazar; ayrı fiyat satırı kalktı, solda yalnızca amorti / süre ve "hazır olmasına …" bilgisi kalır. Para yetmediğinde düğme pasiftir. Ekran okuyucu için düğmenin `aria-label`'ı eylemi ve fiyatı birlikte söyler ("Sensör Genişletme kur: 10"). | Fiyatı solda, düğmede eylem adı | Kullanıcı isteği. Fiyat zaten kararın kendisi; düğmede durunca kart sadeleşir ve göz tek noktaya bakar. | Kabul |
| D-047 | **Karttaki parçalar için bilgi kartı.** Fareyle bir parçanın üzerine gelince (dokunmatikte dokununca) parça beyaz çerçeveyle vurgulanır ve yanında bir kart açılır: parçanın adı, onu koyan yükseltme ve seviyesi (yoksa "Temel donanım"), tek cümlelik görevi ve parçanın temsil ettiği kaynağa ait 2–3 canlı değer (ör. işlemci: yük, saat, sıcaklık, soğutma; bellek: kullanılan / toplam RAM; bağlantı: yol yükü, bant genişliği). Değerler sistem panelinin eşik renklerini kullanır; parça bağlayıcı darboğazsa kırmızı bir satır çıkar. Sistem panelinde henüz keşfedilmemiş kaynak kartta da gösterilmez. Kondansatör, direnç ve breadboard kart açmaz. İşlemcinin üstüne oturan soğutma (soğutucu, fan, soğutma bloğu) işlemci olarak yanıt verir; işlemci kartı soğutmayı bir satırda adlandırır ve soğutmaya çizilen sıcaklık darboğazını gösterir. İçerik `src/ui/partInfo.ts`'te saf fonksiyondur ve testlidir (`tests/part-info.test.ts`). | Her parçaya ayrı kart, soğutma dahil; yalnızca `title` ipucu | Kullanıcı isteği: kalabalıklaştırmadan işlevsel bilgi. Soğutma işlemciyi tamamen örttüğü için ayrı kartla işlemcinin kartına ulaşılamıyordu. | Kabul |
| D-048 | **Son görev: "Final Mission: Carrington"** ([MISSION_CARRINGTON.md](MISSION_CARRINGTON.md)). Custom ASIC'ten sonra açılan, isteğe bağlı, nesil başına bir kez oynanan oyun sonu görevi: hazırlık (araştırma, görev yükseltmeleri, uçuş konfigürasyonu), fırlatma, 3 dk yolculuk, 12 dk güneş fırtınası, final ekranı. Prestij için zorunlu değil (MD-04). Era 7 (Deep Space) yalnızca sondayı kapsar, `sys.era`'yı değiştirmez; görev araştırmaları ASIC'ten sonra görünür. | Bir "final boss" olmadan bitiş; prestije zorunlu final | Kullanıcı isteği: bütün yükseltmeleri bitiren oyuncuya konseptten çıkmayan bir final. Uzay, gömülü sistemlerin gerçek uç noktası. Adı MD-07 önerisiyle kabul edildi. | Kabul |
| D-049 | **Görev boyunca yer ekonomisi çalışır** (MD-02). Sonda kredi değil bilim verisi üretir; görev yükseltmeleri ve OTA yamaları yerin kredisiyle ödenir. Görev yükseltmeleri ayrı bir seviye kümesidir (`mission.levels`) ve yalnızca uçuş değerlendirmesine girer (`FLIGHT_CATALOGUE`); yer snapshot'ı ve golden testler değişmez (`env.flux = 0`). | Yer donar, sonda kredi üretir | İdle oyunun temposu korunur; iki ekonomi birbirini bozmaz. | Kabul |
| D-050 | **Not, aynı sondanın sakin uzaydaki haline göre verilir:** `R = min(1, S/S₀)`, S₀ aynı adımlarla aynı mesafede fırtınasız entegre edilir; fırtına sonunda SSR'da kalan veri de sayılır. S ≥ %90, A ≥ %75, B ≥ %55. **Her Safe Mode notu bir kademe düşürür.** Görev hedefi (yer sisteminin başarılı işlemlerinin %20'si) yalnızca fırlatma kapısıdır. | Hedefe göre not (ilk taslak); "Safe Mode yaşanan S alamaz" | Hedefe göre not büyük sondalara bedava S veriyordu (%171–335). Sakin referans büyüklüğü değil dayanıklılığı ölçer. Kademe cezası, hazırlıksız ama şanslı bir botun S almasını engelledi. | Kabul |
| D-051 | **Kaybetmek = Safe Mode** (MD-03): Integrity 0 olunca 30 sn bekleme ("Resume now" ile kısaltılabilir), sonra fırtına o dalganın başından devam eder; bilim, SSR ve yanan düğümler dalga başındaki kontrol noktasına döner. Her Safe Mode fırtınayı %15 zayıflatır (en çok %45). Yedek sonda: görev harcamasının %10'u, hazırlığa döner, görev yükseltmeleri korunur. | Fırtınanın başına dönmek; zayıflama yok | Kilitlenme yok (spec §31). Botlar: hazırlıksız sonda 2–4 Safe Mode ile bitiriyor. | Kabul |
| D-052 | **Fırlatmadan sonra donanım donar; OTA yalnızca görev firmware'leri** (Memory Scrubbing, Onboard Compression, FDIR). Yama ışık gecikmesi kadar sonra kurulur ve 3 sn reboot kesintisi getirir. Safe Mode'da yamalar anında kurulur. Önceki çağların firmware'leri sondaya yer seviyesiyle uçar. | Alınmamış her firmware OTA ile | Kapsam ve arayüz dar kalır; "neyi uçuracağım" kararı fırlatmadan önce verilir. | Kabul |
| D-053 | **Fırtına ×1'e kilitli** (MD-01), yolculuk seçilen hızla oynar. **Işık gecikmesi 5–40 sn** (MD-05), yolculukta 1→5 sn. Görev çevrimdışı hiç ilerlemez: gizli sekmede fırtına donar. Bütün görev durumu deterministiktir (`events.seed`) ve her zaman bölünmesinde aynı sonucu verir (sınırlar: tam saniyeler, olay yaşları, uplink varışları, reboot sonu, Integrity 0, SSR boşalması). | Hıza göre ölçeklenen olaylar; gerçekçi dakikalar | Boss bir tepki sahnesi; ×10'da 72 sn'ye inmemeli. Gerçek gecikmeler oynanmaz. Testler bölünme bağımsızlığını doğrular. | Kabul |
| D-054 | **Uçuş konfigürasyonu 6 ölçeklenebilir yükseltme** (MD-06): düğüm, çekirdek, DSP, FPGA, NPU, sensör. Uçuş seviyesi yer seviyesini geçemez ve başka bir uçan parçanın koşulunun altına inemez. | Her yükseltme tek tek | Güç bütçesi kararını (45 W RTG) okunur tutar. | Kabul |
| D-055 | **Sunum:** sonda sahnesi ayrı bir renderer'dır (`src/render/probe.ts`, 320×180, her karede durumdan çizilir), tezgâhta "Probe / Ground" ile değişir; fırtına bandı sahnenin altında, uçuş olayları ayrı panelde. Final ekranı aynı renderer'ı "ending" kipinde kullanır; reduced-motion'da metinler baştan görünür. Yeni ses yok, mevcut efektler kullanılır. | Kart renderer'ına sonda modu; özel final müziği | Kart renderer'ı yerleşim/hover mantığıyla dolu; ayrı modül daha küçük ve testsiz risk taşımaz. Ses kapsamı bilinçli olarak dar. | Kabul |
| D-056 | **Ödüller:** Flight Heritage (AP ile alınmaz, her başarılı görevde +1, en çok 5; seviye başına gelir ×1,1 ve hata ×0,9; fırtınayı %25 güçlendirir), not başına AP (S 8, A 5, B 3, C 2), 7 başarım, 8 ansiklopedi girdisi. "Hands Off" başarımı zaten olduğu için elle komutsuz başarı "Autonomous Flight" adını aldı. Kayıt sürümü 2: v1 kayıtları `mission: null` ile yüklenir; bozuk görev alanları onarılır ya da görev düşer. | AP ile alınan perk | Prestij döngüsüne somut bir hedef; heritage arttıkça fırtına zorlaşır. | Kabul |
| D-057 | **Gizli geliştirici modu (easter egg).** Logoya 4 sn içinde 7 dokunuş modu açar (cihaza yazılır, `firmware-architect/dev`); açıkken logonun altında küçük bir "DEV" etiketi durur ve logoya tek dokunuş paneli açar. Panel: her çağın başı / ortası / sonu, tamamlanmış sistem ve görev kabul edilmiş hali için hazır aşamaya atlama; +10 dk / 1 sa / 8 sa gelir, kredi ×10, +10 / +100 AP; süren veya ulaşılan çağların bütün araştırmalarını bitirme; 10 dk / 1 sa / 8 sa ileri sarma (otomasyon açık, olaylar kapalı). Aşamalar çalışma anında üretilmez: `npm run dev:stages` greedy-noclick botunu gerçek çekirdekte oynatıp `src/core/content/dev-stages.ts`'e yazar (seviyeler, araştırmalar, kredi, oyun süresi). Atlamada ayarlar, başarımlar, nesil/perk'ler ve günlük korunur; oyuncunun kendi oyunu ilk atlamadan önce ayrı bir anahtara (`firmware-architect/dev-keep`) alınır ve "Oyunuma dön" ile geri gelir (normal yedekten ayrı, çünkü yedek her açılışta tazelenir). `tests/dev.test.ts` aşamaların güncel içerikle hâlâ yüklendiğini doğrular; denge değişince aşamalar yeniden üretilir. | Atlamada botu tarayıcıda koşturmak; sonsuz krediyle "en ucuzu al" | Kullanıcı isteği: canlı ortamda istenen aşamaya hazır geliştirmelerle geçmek. Bot tam oyunu ~17 sn'de bitiriyor, telefonda daha uzun; önceden üretilen aşamalar anlık ve gerçek oyun temposunu yansıtır. Sonsuz krediyle alım dengesiz, gerçek dışı kartlar üretir. | Kabul |
| D-058 | **Fırtına her sondada hissedilir.** Üç kesin çarpma (fırtına saniyesi 100 SEU, 270 SEL, 580 SEU) sertleştirmeden bağımsız gelir; otomasyon karşılar, yoksa Dünya'dan komut gerekir. SEFI kesin çarpma olmaz (Zero Downtime). Parçacık çarpmaları zarla değil sayaçla izlenir ve katman katman gösterilir (kalkan, sertleştirme, hata düzeltme, ulaşan; sondada / Dünya'dan onarılan). Fırtınada termal kısıt saati %90'ın altına indirirse bant uyarır ve log/toast düşer. Bantta evre zaman şeridi, Görev sekmesinde "nasıl işler" ve evre listesi. Görev teklifi sistem bitince bir pencereyle gelir (nesil başına bir kez). | Tehlikeye taban (sertleştirme yatırımını değersizleştirir); CME'de SEU + Data Corruption (12 tohumda hazırlıksız bot bitiremedi); kesin SEFI (başarımı imkânsız kılar) | Her şeyi alan oyuncu fırtınada sıfır olay görüyor, hiçbir geri bildirim almıyordu; davet yalnızca sekmedeki küçük bir "!" ile fark ediliyordu. Denge kontrolleri değişmeden geçiyor. | Kabul |
| D-059 | **Müzik yeniden yazıldı ve uzay müziği ayrıldı.** Eski döngü tek bir kare dalga arpejiydi ve tam seste ~-41 dBFS tepe veriyordu (kanal 0,18 × nota 0,025). Yeni müzik (`src/audio/music.ts`): yerde çağla katmanlanan lo-fi (84 BPM, çağ başına ton ve akor dizisi; FM elektrik piyano, pad, bas, üretilmiş melodi, hi-hat/kick/rim), görevde dört uzay sahnesi (yolculuk, fırtına, safe mode, final), sahneler arası geçiş, sentetik oda/salon yankısı, gecikme ve kompresör; ana çıkışta limiter. Tam seste ölçülen (OfflineAudioContext) müzik RMS'i -16…-24 dBFS, efekt tepeleri müziğin üstünde. Ayrı "Müzik düzeyi" ayarı (varsayılan %80). Fareyle tıklanabilir öğe ve karttaki parça üzerine gelince hafif bir tık (iç içe öğelerde tekrar etmez, 45–70 ms aralık). | Ses dosyası (indirme, lisans, tek dosya build'i şişirir); tek parça müzik | Oyuncu müziği tam seste bile duyamıyordu ve uygun bulmadı; final aşaması kendi atmosferini istiyor. | Kabul |
| D-060 | **Görev Kontrol: uçuşun yedi evresine birer minigame.** 20–60 sn'lik, sonda sahnesinde oynanan görevler: fırlatma, hazırlık seçimi, parity ile bit avı, latch-up teşhisi, gecikmeli kumanda, karartma programı, sinyal kilidi ([MISSION_CARRINGTON.md](MISSION_CARRINGTON.md) §14). İsteğe bağlı ve cezasız; görev başına 3 yıldız, üç yıldız 1 AP, 18 yıldızla S notu S+ olur (10 AP), fırtınada yıldız başına +4 Mission Integrity, 3 yeni başarım. Elle komut sayılmaz. Yükseltmeler görevi silmez, kolay yarısını üstlenir. Oyunlar saf ve deterministik; çalışan oyun kaydedilmez. | Zorunlu görevler (idle oyuncuyu ve Autonomous Flight'ı cezalandırır); yükseltmeyle oyunun atlanması (tam donanımlı oyuncuya yine izleyecek ekran kalır); bilim oranına doğrudan bonus (kalibre edilmiş notu bozar) | Oyuncu fırtınayı "dümdüz ekran izlemek" olarak tanımladı; her şeyi alan oyuncuya da iş kalmalı. | Kabul |
| D-061 | **Fırlatma sahnesi ve soğutan yıldızlar.** Fırlatma artık tam ekran, atlanabilir bir sahne: oyuncunun kartı sondaya girer, roket kalkar, kaplama açılır ([MISSION_CARRINGTON.md](MISSION_CARRINGTON.md) §14.1). Fırlatma minigame'i sahnenin ortasında sorulur. Sahne sırasında oyun saati durur, "Hareketi azalt" açıkken oynamaz. Ayrıca Gecikmeli kumanda'nın her yıldızı güvenli konumu 15 °C serinletir. | Yalnızca sahne geçişi (fade); minigame teklifini sahneden sonraya bırakmak (uzaya çıkıp rampaya geri dönülüyordu); TMR ve kalkanın ısı bedelini kaldırmak | Uzaya çıkış bir düğmeyle bitiyordu. Her şeyi alan oyuncu ısı yüzünden S+'a ulaşamıyordu; bedel duruyor ama oynayarak aşılabiliyor (kullanıcı onayı). | Kabul |
| D-062 | **Minigame'lerin önünde örnek oynanış.** Her minigame ilk açılışta kendini oynayan, üç adımda anlatılan bir gösteriyle başlar ([MISSION_CARRINGTON.md](MISSION_CARRINGTON.md) §14.2). Gösteri gerçek oyun sınıfını sabit tohumla ve senaryoyla oynatır; oyun saati o sırada durur; görüldüğü cihaza yazılır. Oyun sırasındaki tek satırlık yönergeler de kısaltıldı. | Daha uzun metin; ayrı, sade bir alıştırma turu; önceden çizilmiş animasyon | Kullanıcı oyunları ancak ikinci oynayışta anladı: metin yetmiyor, göstermek gerekiyor. Gerçek oyunu oynatmak, oyun değişince gösterinin eskimesini önler (testli). | Kabul |
| D-063 | **Geliştirici modunda uçuş evreleri geçilebilir.** Mod açıkken uçuş boyunca sondanın altında (ve panelde) *Evreyi geç*, *3 yıldızla geç*, *Görevi bitir* durur; çalışan minigame'i ve Safe Mode'u da geçer. Atlanan süre nota girmez: not gerçekten uçulan kısımdan gelir (hiç uçulmadıysa S). Uçuşta yapılan ilk geçiş de oyuncunun oyununu kenara alır, yani gerçek kayıtta ödül kazandırmaz ("Oyunuma dön"). | Evreyi hızlı simüle etmek (donanımsız sonda Safe Mode'a düşer, geçiş garanti olmaz) | Kullanıcı isteği: sonraki evreleri ve finali görmek için 15 dk beklememek. | Kabul |
| D-064 | **Sistemi paylaşma.** Üst çubuktaki paylaş düğmesi (ve görev sonunda "Sonucu paylaş") canlı önizlemeli bir pencere açar. Yedi kart: Vitrin, Parçalar (kartta numaralı işaret + durum), Kullanım (doluluk yüzdeleri, darboğaz), Geliştirmeler, Yolculuk, Görev (fırlatmadan sonra), Sadece kart. Üç biçim: 1600×900, 1080×1350, 1080×1920; isteğe bağlı sistem adı (D-065). Çıkışlar: cihazın paylaşım menüsü (varsa), görseli kopyalama, PNG, 6 sn video (`MediaRecorder`: MP4, yoksa WebM), metin, WhatsApp ve X bağlantıları. Her şey cihazda üretilir, sunucuya bir şey gitmez. Kart modeli saf ve testlidir (`src/share/model.ts`), çizim `src/share/draw.ts`, pencere `src/ui/Share.tsx`; son seçimler cihaza yazılır (`firmware-architect/share`). Bağlantı önizlemesi için `public/og.png` (Vitrin kartının çıktısı). | DOM ekran görüntüsü kütüphanesi (bağımlılık, bulanık pikseller); sunucuda saklanan paylaşım bağlantısı (sunucu yok) | Kullanıcı isteği: oyuncu devresini kolayca paylaşsın, ne göstereceğini seçsin. | Kabul |
| D-065 | **Projenin adı.** Açılış ekranında isteğe bağlı ad alanı ve ad öneren düğme; ad kayıtta durur (`GameState.name`), Ayarlar ve paylaşma penceresinden değişir, yeni nesilde korunur, sıfırlamada silinir. Üst çubukta (1280 px ve üstü), kartın altında, paylaşım kartlarında ve metninde, sonda göstergelerinde, fırlatma sahnesinde ve finalde görünür. `null` = hiç sorulmadı (eski kayıtlar), `''` = adsız bırakıldı. Eski kayıtlarda oyun bir kez sorar (`Feedback.askName`; sonda uçarken değil); paylaşma penceresinde verilmiş ad varsa sormadan onu alır (`Actions.adoptName`). `SAVE_VERSION` artmadı: alan isteğe bağlı, eski sürüm de yeni kaydı açabilir. | Zorunlu ad; kayıt sürümünü artırmak (önbellekteki eski sürüm yeni kaydı reddederdi) | Kullanıcı isteği: oyuncu projesine ad versin, eski oyuncular bir şey kaybetmesin. | Kabul |
