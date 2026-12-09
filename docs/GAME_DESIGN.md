# Firmware Architect: Game Design Document

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **Kapsam:** A. Concept Evaluation · B. Core Game Design (Phase 0) · **C. Tam oyun (v1.0)**
> A ve B Phase 0'da yazıldı. Core loop, darboğaz mantığı ve Era 1–2 akışı olduğu gibi uygulandı. B'deki "MVP"
> kapsam notları (B.4 sonu, B.8, B.9, B.10) tam oyunla aşıldı: güncel hâli **§C**.
> Süre ve gelir değerleri bot simülasyonudur ([BALANCING.md](BALANCING.md)). Gerçek oyuncu testi yapılmadı.

---

## 0. Oyun tek paragrafta

Oyuncu, 8 MHz'de çalışan 8-bit bir mikrodenetleyici, tek bir sensör ve UART üzerinden
ASCII veri basan bloklayan bir super loop firmware ile başlar. Sistem işlediği her
**başarılı işlem** için kredi kazanır. Oyuncu bu krediyle sistemi büyütür. Her büyüme
bir kaynağı (CPU, bellek, haberleşme, güç, ısı) sınırına dayar. O kaynak darboğaza
dönüşür, oyuncu darboğazı donanım ya da firmware ile çözer ve sistem bir sonraki
evrimine geçer. Oyunun başından sonuna kadar **tek bir sistem** büyür. Ekranın
ortasındaki pixel art kart, breadboard'dan çok modüllü bir kontrol sistemine dönüşür.

**Build. Optimize. Scale. Repeat.**

---

# A. CONCEPT EVALUATION

## A.1 Güçlü yönler

| # | Güçlü yön | Neden önemli |
|---|---|---|
| 1 | **Boş bir niş.** Mühendislik temalı, programlama gerektirmeyen bir incremental oyun neredeyse yok. | Hedef kitle (gömülü yazılımcılar, EE öğrencileri, maker'lar, Factorio/Zachtronics oyuncuları) büyük ve bu türde hizmet almıyor. |
| 2 | **Tema, incremental yapıya doğal olarak oturuyor.** 8-bit → 32-bit → RTOS → çok çekirdek → FPGA → NPU gerçek bir teknoloji tarihi. | "Bir sonraki çağ" hedefleri uydurma değil, inandırıcı. Oyuncu bir sonraki evrimi merak eder. |
| 3 | **Darboğazlar senaryoyla değil, ölçeklemeyle ortaya çıkıyor.** Gelir `min(talep, kapasiteler)` ile hesaplanıyor. | Kararlar emergent. Simülasyonda ana yolda beş darboğaz türünün hepsi kendiliğinden belirdi (CPU 1:35, haberleşme 9:25, bellek 14:17, termal 46:04, güç 47:23). |
| 4 | **Her darboğazın birden fazla çözümü var.** Donanım ve firmware çözümleri farklı yan etkiler taşıyor. | "Teşhis et → çöz" döngüsü bulmaca hissi verir. Hardware-first ve firmware-first botlar Era 3'e birbirine yakın sürelerde ulaştı (77:41 / 75:56), yani iki strateji de uygulanabilir. |
| 5 | **Ders anlatmadan öğretiyor.** CPU zaman dağılımı çubuğu, işlemcinin zamanının %90'ını UART'ı beklerken harcadığını gösteriyor. | Oyuncu interrupt'ın neden önemli olduğunu deneyimleyerek keşfeder. |
| 6 | **Tek sistem, görsel evrim.** Oyuncu kendi kartının büyüdüğünü görür. | Sahiplik ve bağlılık hissi Cookie Clicker'ın büyüyen kurabiye fabrikasından daha somut. |
| 7 | **Deterministik ve data-driven.** | Denge headless simülasyonla test edilebiliyor. Bu doküman zaten buna dayanıyor. Yeni içerik motoru değiştirmeden eklenebilir. |
| 8 | **Düşük sanat maliyeti.** PCB'ler tile tabanlı, bileşenler küçük sprite'lar. | Tek kişilik ya da küçük ekip için gerçekçi bir kapsam. |

## A.2 Zayıf yönler ve riskler

| # | Zayıflık / risk | Etki | Azaltma |
|---|---|---|---|
| 1 | **Karmaşıklık birikmesi.** 6+ kaynak casual idle oyuncuyu boğabilir. | Yüksek | Progressive disclosure (§B.7). Tek bakışta "darboğaz nerede" sorusunu cevaplayan **Constraint Ladder**. Önerilen çözümler listesi. |
| 2 | **"Çözülmüş oyun" riski.** `min()` yapısında çoğu zaman tek bir doğru cevap vardır. Greedy ROI oynanışı mekanikleştirebilir. | Yüksek | Çözümlerin farklı yan etkileri (flash, SRAM, güç, ısı). Farklı maliyet profilleri (ucuz/kısa vadeli ve pahalı/uzun vadeli). Strateji çeşitliliği botlarla ölçüldü. |
| 3 | **"Hiçbir şey olmadı" hissi.** Simülasyondaki greedy oyuncunun satın alımlarının **%38'i anlık gelir artışı sağlamadı** (headroom hazırlayan enabler alımlar). | Yüksek | Kartlar gelir değişiminin yanında **kapasite değişimini** de gösterir. Constraint Ladder çubuğun uzadığını animasyonla gösterir. "Bir sonraki darboğaz" önizlemesi verilir. |
| 4 | **Fiziksel birimler yavaş büyür.** MHz/KB/baud birkaç kat büyür ama incremental sayılar 10⁶+ katı ister. | Orta | Gelir büyümesi işlem başına değerden (işleme aşamaları), paralellikten (sonraki çağlar) ve talepten gelir. Fiziksel birimler lezzet içindir. |
| 5 | **Idle ve aktif oyun gerilimi.** Darboğaz çözmek aktif bir eylem. Idle oyuncu darboğazdaki sisteme döner. | Orta | Gelir darboğazda da akar (yavaşlar, durmaz). Offline özeti "en büyük kayıp şuydu" der. Otomasyon Phase 7'de gelir. |
| 6 | **Teknik doğruluk denetimi.** Uzman oyuncular yanlışları yakalar. | Orta | Soyutlamalar açıkça belgelenir ([SIMULATION_MODEL.md §12](SIMULATION_MODEL.md)) ve Encyclopedia'da "Game abstraction" notu olarak gösterilir. |
| 7 | **Negatif sürpriz alımlar.** Örneğin termal sınırdaki bir sistemde SPI modülü (+120 mW) geliri −%44 düşürebilir. | Orta | What-if preview, gelir düşüren her alımda kırmızı uyarı ve onay ister. Kurulum kapıları (§B.3.5) en kötü durumları engeller. |
| 8 | **Sonraki çağların içerik maliyeti.** Her çağ yeni mekanik ve sanat ister. | Orta | MVP yalnızca Era 1–2'yi ve Era 3'ün girişini kapsar. Sonraki çağlar MVP'nin eğlenceli olduğu kanıtlandıktan sonra gelir. |
| 9 | **Tıklama mekaniği tematik olarak zayıf.** | Düşük | Tıklama, karttaki **USER butonuna** basmak (manuel interrupt) olarak çerçevelenir. 15 basış/sn üstü "debounce" ile yok sayılır. |

## A.3 Benzer oyunlardan farklılaşma

| Oyun | Ondan aldığımız | Bizim farkımız |
|---|---|---|
| Cookie Clicker | Sürekli artan pasif gelir, net "sonraki satın alım" hedefi | Gelir binaların toplamı değil, **en dar kaynağın** sonucu. Satın almak her zaman gelir getirmez, teşhis gerekir. |
| Universal Paperclips | Basit sistemin giderek karmaşıklaşması | Karmaşıklık gerçek mühendislik ilişkilerine dayanır (Little's law, termal direnç, schedulability). |
| Reactor Idle | Isı/güç dengesi | Isı altı kaynaktan biri. Güç ve ısı clock'u kısarak CPU'yu etkiler. |
| Factorio / Mindustry | Darboğaz analizi, throughput düşüncesi | Mekânsal yerleşim ve lojistik yok. Darboğaz analizi tek ekranda, sayısal. |
| Antimatter Dimensions | Uzun vadeli sayısal ilerleme | Sayıların arkasında okunabilir fiziksel anlam var (MHz, KB, baud, mW, °C). |
| SHENZHEN I/O | Gömülü sistem kavramları | Kod yazma yok. Kavramlar satın alma kararları ve görsel sonuçlarla öğrenilir. |

**Konumlandırma cümlesi:** *"Cookie Clicker'ın sadeliği ile Factorio'nun darboğaz tatmini,
gerçek bir gömülü sistemin evrimi üzerinden."*

## A.4 Uzun süre oynatan mekanikler

1. **Çağ beklentisi:** Her çağ yeni bir donanım sınıfı, yeni metrikler ve kartın görsel dönüşümü demek. MVP'de Era 2 ~25. dakikada, Era 3 ~75. dakikada açılıyor.
2. **Darboğaz bulmacaları:** Her darboğazın 2–5 çözümü var. Doğru çözüm bütçeye, mevcut kapasitelere ve gelecekteki plana göre değişiyor.
3. **Görsel evrim:** Kart her donanım alımında fiziksel olarak, her firmware alımında veri akışı ve davranış olarak değişiyor.
4. **"Kayıp gelir" göstergesi:** `Potential − Actual` farkı, optimizasyonu doğrudan para olarak gösteriyor. "Bu 2.600 kredi/sn'yi geri kazanabilirim" düşüncesi güçlü bir motivasyon.
5. **Encyclopedia koleksiyonu:** Açılan her teknoloji kısa bir ansiklopedi kartı açar.
6. **(Phase 7) Otomasyon:** Oyuncunun manuel olarak öğrendiği çözümleri kurallara dönüştürmesi (spec §20).
7. **(Phase 7) Prestige: "New Silicon Generation":** Aynı sistemin yeni nesil mimariyle yeniden kurulması.
8. **(Phase 7) Turbo Boost:** Termal kütleyi kullanan kısa süreli overclock patlamaları. Aktif oyuncu için Cookie Clicker'daki golden cookie karşılığı.

## A.5 Eğlenceyi azaltabilecek riskler (ölçülebilir hâle getirilmiş)

| Risk | Ölçüt | Simülasyondaki durum |
|---|---|---|
| Uzun süre satın alacak bir şey olmaması | Aktif oyuncuda iki satın alım arası en uzun süre | ≤ 8 dk (hedef ≤ 10 dk) ✅ |
| Üretim satın alımının geliri düşürmesi | En kötü göreli gelir değişimi | −%2,96 (güç sınırlı durumda sensör eklemek; hedef ≥ −%5) ✅ |
| Gelirin sıfırlanması | Ziyaret edilen her durumda gelir > 0 | ✅ (clock tabanı %10, kurulum kapıları) |
| Ekonomik kilitlenme | Rastgele oynayan 8 botta 20 dk'dan uzun takılma | Yok ✅ (rastgele oyun yavaş ama ilerliyor) |
| Bilgi aşırı yüklemesi | Aynı anda açık metrik sayısı | Tasarım kuralı: ilk 2 dk'da ≤ 3 metrik, Era 1 sonunda ≤ 6 (oyuncu testiyle doğrulanacak) |
| Görünmez nedensellik | Oyuncunun darboğazı doğru tahmin etme oranı | Playtest ölçütü (Phase 6) |

## A.6 Basitleştirilmesi gereken noktalar (modelde uygulandı)

| Spec'teki fikir | MVP'deki sade karşılığı | Neden |
|---|---|---|
| Flash yetersizliği | Yalnızca **kurulum kapısı**. Throughput'u etkilemez. | Gerçekçi ("kod sığmıyor") ve anlaşılır. |
| Reliability, rastgele hatalar | MVP'de yalnızca **offline verimlilik** (Watchdog → %50 → %75) | Rastgele cezalar yok. Watchdog doğru şekilde "toparlanma" olarak temsil ediliyor. |
| Zamanlama, task scheduling | CPU kapasitesine uygulanan **schedulability çarpanı** (`U_sched`) | State Machine ve RTOS'a gerçek bir rol veriyor. Görev simülasyonu gerektirmiyor. |
| Termal dinamikler | Ekonomi **steady-state**. Sıcaklık göstergesi yalnızca görsel olarak gecikmeli. | Preview = gerçek sonuç. Offline hesabı tutarlı. |
| Çoklu iş yükü | Tek veri akışı ve **işleme aşamaları** (işlem başına değer çarpanı) | Öncelik tabanlı paylaştırma Era 3+'a bırakıldı. |
| Güç ve ısı | İkisi de aynı çözücüyle **clock'u kısıtlar** | Tek formül, çifte ceza yok. |
| Research | Yok. Teknolojiler ön koşul ve çağlarla açılır. | Tek para birimi. |

---

# B. CORE GAME DESIGN

## B.1 Kesinleştirilmiş core loop

```text
             ┌───────────────────────────────────────────────┐
             ▼                                               │
   [1] Sistem çalışır ──► [2] Başarılı işlemler × değer = Kredi
             │                                               │
             ▼                                               │
   [3] TEŞHİS: Constraint Ladder hangi kaynağın              │
       talebi kestiğini gösterir (Potential − Actual)        │
             │                                               │
             ▼                                               │
   [4] KARAR: Production mı (talep/değer ↑)                  │
       Infrastructure mı (kapasite ↑ / işlem maliyeti ↓)?    │
       What-if preview her seçeneğin sonucunu gösterir.      │
             │                                               │
             ▼                                               │
   [5] KURULUM: kart görsel olarak değişir, metrikler        │
       güncellenir, gerekirse yeni panel açılır              │
             │                                               │
             ▼                                               │
   [6] Yeni denge → yeni darboğaz ───────────────────────────┘
```

Üç iç içe döngü var:

| Döngü | Süre | İçerik |
|---|---|---|
| **Mikro** | Saniyeler–dakikalar | Kredi biriktir → yükseltme al → geliri artır |
| **Makro** | 20–50 dakika | Bir çağın darboğaz zincirini çöz → çağ geçişi yükseltmesi (32-bit MCU, RTOS) → yeni kaynaklar ve görsel dönüşüm |
| **Meta** (Phase 7) | Saatler–günler | Prestige "New Silicon Generation", otomasyon, uzun vadeli teknoloji hedefleri |

## B.2 Production ve Infrastructure ayrımı

| | **Production** | **Infrastructure & Optimization** |
|---|---|---|
| Ne değiştirir | Talep (`D`, ops/s) veya işlem başına değer (`v`) | Bir kaynağın kapasitesi veya işlem başına kaynak maliyeti |
| MVP örnekleri | Sensor Expansion, Sampling Rate Upgrade, Additional Processing Task | Clock, UART, SRAM, Interrupt, DMA, Compiler Opt., Heat Sink… |
| Gelir ne zaman artar | Sistem talep sınırındaysa (darboğaz yoksa) | Değiştirdiği kaynak bağlayıcıysa |
| Yanlış zamanda alınırsa | Darboğaz varken ~0 kazanç (kayıp değil) | Kullanılmayan kapasiteye yatırım (headroom) |
| Kural | **Hiçbir üretim alımı geliri %5'ten fazla düşüremez** (ölçülen en kötü: −%2,96) | Trade-off'lu olabilir. Gelir düşürecekse preview uyarır ve onay ister. |

**Özel durum: işleme aşamaları (Additional Processing Task).** Bu üretim yükseltmesi
işlem başına değeri ×1,4–×3,2 artırır, aynı zamanda işlem başına CPU döngüsünü, RAM'i
ve flash'ı artırır. Değer çarpanları, CPU tamamen darboğazdayken bile aşamanın net
**+%5–10** getireceği şekilde ayarlandı. Bu, oyuncuya "değer yoğunluğu" kararını verir:
aşama gelir getirir ama gelecekteki headroom'u yer. Event Detection ve Data Aggregation
ayrıca işlem başına baytı düşürür. Yani haberleşme darboğazı **cihaz üzerinde daha
fazla işlem yaparak** da çözülebilir (gerçek bir edge computing ilkesi).

## B.3 Darboğaz sisteminin kesin çalışma mantığı

Formüllerin tamamı [SIMULATION_MODEL.md](SIMULATION_MODEL.md) dokümanında. Oyun tasarımı açısından kurallar şunlar:

### B.3.1 Her şey ops/s'ye çevrilir

```text
Throughput = min( Demand, CPU, Power, Thermal, Memory, Comms )   [hepsi ops/s]
Income     = Throughput × ValuePerOp
Potential  = Demand × ValuePerOp
```

- **CPU:** Saat frekansı, işlem başına döngü, bloklayan beklemeler ve schedulability çarpanı.
- **Memory:** Boş SRAM ÷ işlem/sn başına gereken buffer baytı (Little's law).
- **Comms:** Link bant genişliği ÷ işlem başına bayt.
- **Power / Thermal:** CPU'nun güç bütçesi veya termal bütçe içinde çıkabildiği **en yüksek clock**'taki kapasitesi.

### B.3.2 Bağlayıcı kaynak ve kayıp dağılımı (waterfall)

Talebin altında kalan kapasiteler küçükten büyüğe sıralanır. Her kaynağa, **o kaynak
çözülürse geri kazanılacak** gelir atanır:

```text
Demand 1.200 · Memory 800 · CPU 1.000      → Throughput 800
Memory çözülürse: 800 → 1.000  (+200 ops/s, birincil darboğaz)
CPU çözülürse:  1.000 → 1.200  (+200 ops/s, ikincil darboğaz)
```

Oyuncu böylece sadece "neyi" değil, "neden sonra neyi" çözmesi gerektiğini de görür.
Aynı kayıp iki kaynağa birden yazılmaz (spec §9.4).

### B.3.3 Durum eşikleri

| Durum | Koşul | Renk + ikon + etiket |
|---|---|---|
| Healthy | Talep oranı < %70 | Yeşil · ✓ · "OK" |
| Approaching | %70–90 | Sarı · ◔ · "Near limit" |
| Potential bottleneck | ≥ %90, bağlayıcı değil (talep artarsa veya önündeki kısıt çözülürse bağlayacak) | Turuncu · ◕ · "Next bottleneck" |
| Active bottleneck | Bağlayıcı (talebi kesiyor) | Kırmızı · ⛔ · "BOTTLENECK −X/s" |

Talep oranı = tüm talep karşılansaydı kaynağın doluluğu (CPU: `D / Cap_cpu`). %100'ü aşabilir.
Renk asla tek başına bilgi taşımaz. İkon, etiket ve çubuk deseni de kullanılır.

### B.3.4 Kademeli bozulma (graceful degradation)

- Darboğaz geliri **yavaşlatır, durdurmaz**. Güç/ısı en kötü durumda bile clock'u nominalin %10'unun altına indiremez.
- Bloklayan firmware'de CPU ile UART birbirine bağlıdır: CPU, UART'ın baytları göndermesini **bekler**. Bu, ilk darboğazın ana dersidir.
- Güç ve ısı aşıldığında sistem "çökmez", clock otomatik olarak kısılır (throttling). Gerçek donanımda güç yetersizliği brownout/reset üretir. Bu soyutlama Encyclopedia'da belirtilir.

### B.3.5 Kurulum kapıları (gate)

Bir yükseltme, kurulumdan sonra fiziksel olarak var olamayacak bir sistem üretecekse
satın alınamaz. Kart nedenini ve çözümü gösterir:

| Kapı | Koşul | Örnek mesaj |
|---|---|---|
| Flash | Firmware boyutu > flash kapasitesi | "Firmware won't fit: needs 34.2 KB, have 32 KB → Flash Expansion or keep -O1" |
| Static SRAM | Statik RAM > SRAM'in %85'i | "RTOS kernel needs 6 KB of SRAM → SRAM Expansion" |
| Peripheral power | Çevre birimi gücü > beslemenin %70'i | "Power supply can't drive the SPI controller → Improved Power Supply" |
| Peripheral heat | Çevre birimi gücü > termal bütçenin %70'i | "Not enough thermal headroom → Heat Sink" |

Kapılar, "gelirim neden %90 düştü?" türünden en kötü sürprizleri engeller ve ön koşulları
yapay kilitler yerine **fiziksel nedenlerden** üretir.

### B.3.6 Teşhis (Bottleneck Diagnostics)

Her aktif darboğaz için panel şunları gösterir:

1. **Ne:** Kaynak, kullanım yüzdesi, kayıp gelir (kredi/sn).
2. **Neden** (alt nedenler): CPU için zaman dağılımı (compute / ISR / busy-wait sensor / busy-wait UART / scheduling headroom). Memory için statik ve dinamik dağılım. Power/Thermal için en büyük tüketiciler.
3. **Çözümler:** En az iki, ROI'ye (geri ödeme süresine) göre sıralı. Her biri what-if sonucuyla birlikte gelir. Tek bir zorunlu çözüm sunulmaz.

Gerçek örnek, simülasyonda 1:35'teki ilk darboğazdan (değerler model çıktısı):

```text
⛔ CPU BOTTLENECK — losing 3.9 credits/s (17%)
CPU time per sample: 87% waiting for UART, 3% waiting for sensor, 10% processing

Fix                          Cost    Income      CPU capacity
Polling Optimization          150    +3.9/s      124 → 170 ops/s
UART Upgrade (38400 baud)     300    +3.9/s      124 → 219 ops/s
Interrupt-driven Firmware   8,000    +3.9/s      124 → 1,004 ops/s  (8× headroom)
Clock Speed Upgrade (10 MHz)   50    +0.4/s      124 → 126 ops/s    ← waiting dominates
```

Bu tablo oyunun kalbidir. Clock artırmak işe yaramıyor çünkü işlemci zamanının
neredeyse tamamını UART'ı bekleyerek geçiriyor. Oyuncu bunu okumadan, sayıları
görerek öğrenir.

## B.4 İlk 5, 15, 30 ve 60 dakika

Aşağıdaki zaman çizelgesi `greedy-noclick` botunun (tıklamayan, en iyi geri ödemeyi
seçen oyuncu) gerçek satın alma günlüğüdür. Tıklayan bir oyuncu ilk 10 dakikada
~%20–60 daha hızlı ilerler.

### İlk 5 dakika: "Sistem yaşıyor ve ilk duvara çarpıyorum"

| Zaman | Olay | Gelir/sn |
|---|---|---:|
| 0:00 | Kart çalışıyor: LED yanıp sönüyor, sensörden MCU'ya, MCU'dan UART'a veri paketleri akıyor. Ekranda Credits, Income ve CPU bar var. | 1,0 |
| 0:10 | İlk alım: **Sensor Expansion** (10 kredi). Kartta yeni bir sensör belirir. | 2,0 |
| 0:29 | **Sampling Rate 15 Hz**: paketler hızlanır. | 4,5 |
| 1:00 | İlk işleme aşaması: **Moving Average Filter** (işlem başına değer ×1,5). | 9,0 |
| 1:35 | **İlk darboğaz: CPU.** Potential/Actual ve Constraint Ladder açılır. CPU zaman dağılımı, işlemcinin UART'ı beklediğini gösterir. | 18,6 |
| 1:43 | Oyuncu ucuz firmware çözümünü seçer: **Polling Optimization**. | 22,5 |
| 3:00 | **Calibration & Linearization** aşaması. | 67 |
| 3:45 | 8-bit MCU'nun 8 ADC kanalı doldu (8 sensör). | 92 |
| 5:00 | 24 satın alım yapıldı. | 112 |

### İlk 15 dakika: "Donanım mı, firmware mı?"

| Zaman | Olay | Gelir/sn |
|---|---|---:|
| 6:16 | **Event Detection**: değer ↑, işlem başına bayt ↓. | 185 |
| 7:33 | **Interrupt-driven Firmware** (8.000): CPU yükü çöker, busy-wait kaybolur. Kart animasyonu "bekleyen paketler"den "şimşek darbelerine" geçer. | 269 |
| 9:25 | **Haberleşme darboğazı:** CPU artık boşta ama UART %100 dolu. Oyuncu bloklayan firmware'de CPU ile UART'ın neden bağlı olduğunu anlar. | 269 |
| 10:04 | **UART 115200**: 8-bit için en yüksek seviye. | 403 |
| 14:17 | **İlk bellek darboğazı** (4 KB SRAM). Memory paneli açılır. Seçenekler: SRAM Expansion (donanım) veya Buffer Optimization (firmware). | 523 |
| 15:00 | | ~605 |

### İlk 30 dakika: "Yeni bir çağ"

| Zaman | Olay | Gelir/sn |
|---|---|---:|
| 15:30 | **State Machine**: scheduling headroom artar. | 605 |
| 19:37 | **-O2**: CPU hızlanır ama kod büyür (31,9/32 KB). Beş yükseltme flash kapısına takılır → 19:56'da **Flash Expansion**. | 802 |
| 25:31 | **32-bit MCU Upgrade** (250.000). **Era 2: Advanced Microcontroller.** Kart breadboard'dan yeşil PCB'ye dönüşür. Clock 16 MHz'den yeniden başlar ama mimari 2,5 kat verimli. 8-bit clock yükseltmesi emekliye ayrılır. | 806 |
| 25:34–26:16 | **"Patlama" anı:** 8 yeni sensör slotu ucuz. Bir dakikada 4 sensör eklenir. | 1.210 |
| 30:00 | | ~1.600 |

### İlk 60 dakika: "Bütün kaynakları birlikte yönetmek"

| Zaman | Olay | Gelir/sn |
|---|---|---:|
| 32:15 | UART 230400 (gateway sınırı). | 2.952 |
| 34:50 | **Data Aggregation**. | 4.586 |
| 35:28 | **Güç ilk kez clock'u kısıyor** (62 → 53 MHz). Power paneli açılır. | 4.939 |
| 45:46 | **Sensor Fusion** (×2,1 değer, ağır CPU). | 11.500 |
| 46:04 | **Termal darboğaz:** clock 107 → 89 MHz'e kısılıyor, sıcaklık 85 °C. | 11.200 |
| 46:58 | **Heat Sink**: kartta soğutucu belirir. | 13.400 |
| 47:23 | **Güç darboğazı** → 48:19'da **Improved Power Supply (1 W)**. | 15.300 |
| 54:33 | **Hardware FPU**. | 17.800 |
| 60:00 | | ~17.800 |

### MVP'nin sonu (60–85 dakika)

FFT (62:03, ×3,2 değer, ×2 bayt) → haberleşme → Delta Encoding → -O3 + LTO → DMA →
168 MHz'de termal sınır → Power Management → SPI'ın ısısı → Active Cooling →
**RTOS (73:24) → Era 3: Real-time Systems.** İçerik ~85. dakikada tükenir. Sistem
168 MHz'de CPU'ya dayanmış durumdadır. Bu, bir sonraki çağın vaadidir: çok çekirdek,
DSP, dağıtık sistemler.

## B.5 Oyuncunun karşılaşacağı anlamlı kararlar

| # | Karar | Seçenekler ve trade-off'lar |
|---|---|---|
| 1 | **Ne zaman üretim, ne zaman altyapı?** | Talep kapasiteye yaklaşınca altyapı (headroom). Boşta kapasite varken üretim. Constraint Ladder ve "next bottleneck" önizlemesi rehberlik eder. |
| 2 | **İlk CPU darboğazı (bloklayan I/O)** | UART hızlandır (ucuz, donanım, kısa vadeli) · Polling Optimization (ucuz, interrupt'tan sonra eskir) · Interrupt-driven (pahalı, 8× headroom, flash ve RAM ister) · Clock (bloklarken neredeyse işe yaramaz) |
| 3 | **Haberleşme darboğazı** | Baud artır (donanım) · Event Detection/Aggregation (daha fazla CPU, daha az bayt) · Binary/Delta protokol (firmware, işlem başına döngü) · SPI (donanım, +120 mW ısı ve güç) |
| 4 | **Değer yoğunluğu** | İşleme aşaması değer getirir ama CPU/RAM/flash headroom'unu yer. CPU darboğazında bile net +%5–10. |
| 5 | **Kod boyutu ve hız** | -O2/-O3 CPU'yu hızlandırır ama flash'ı %12'şer büyütür → Flash Expansion gerekir veya -O1'de kalınır. |
| 6 | **Bellek** | SRAM Expansion (donanım, Era 2'de +10 mW) · Buffer Optimization (firmware, 3. seviye CPU maliyeti) |
| 7 | **Çağ geçişinin zamanlaması** | 32-bit MCU (250.000): şimdi biriktirmek mi, artımlı yükseltmelere devam mı? Geçişte 8-bit clock yükseltmesi emekliye ayrılır. |
| 8 | **Güç** | Daha büyük besleme (ısıyı artırır) · Power Management (uyku; CPU boşta kaldıkça etkili) · DVFS (yüksek clock'ta voltaj cezasını azaltır) · Clock'u düşük tutmak |
| 9 | **Isı** | Heat Sink (pasif, ucuz) · Active Cooling (güçlü ama +150 mW, güç sınırını tetikleyebilir) · Güç tüketimini azaltmak |
| 10 | **Zamanlama** | State Machine (ucuz, orta kazanç) · RTOS (pahalı; 6 KB RAM, 16 KB flash, %3 CPU overhead; büyük headroom ve Era 3) |
| 11 | **Donanım mı firmware mı stratejisi** | Hardware-first ve firmware-first Era 3'e yakın sürelerde ulaşır. Farklı darboğaz profilleri yaşar (firmware-first zamanın %38'inde CPU darboğazında). |

## B.6 Tıklama mekaniği

- **Hedef:** Karttaki **USER butonu** (ya da MCU'nun kendisi). Her basış manuel bir örnekleme interrupt'ı tetikler.
- **Değer:** `1 + %2 × Actual Income` kredi. İlk saniyelerde pasif gelirin birkaç katı, ileride küçük bir bonus.
- **Debounce:** 15 basış/sn üzeri yok sayılır. Hem tematik bir şaka hem autoclicker sınırı.
- **Zorunlu değil:** Tıklamayan oyuncu ilk alımı 10. saniyede yapar. Tıklayan 1–3. saniyede.
- **Ölçüm:** 4 tık/sn ile ilk 10 dk oynayan bot, tıklamayana göre Era 2'ye ~2 dk önce ulaştı.

## B.7 Progressive disclosure

İlk ekranda yalnızca **Credits, Income/s, kart, CPU yükü ve ilk iki üretim yükseltmesi**
görünür. Her şey ihtiyaç doğduğunda açılır:

| Açılan öğe | Tetik | Beklenen zaman |
|---|---|---|
| Credits, Income, kart, CPU yükü, Sensor Expansion, Sampling Rate | Başlangıç | 0:00 |
| Clock Speed Upgrade, Additional Processing Task | İlk alım veya 60 kredi | ~0:15–1:00 |
| **Potential/Actual, Constraint Ladder, CPU zaman dağılımı**, UART Upgrade, Polling Optimization, Interrupt-driven Firmware | CPU yükü > %70 veya ilk darboğaz | ~1:30 |
| Memory paneli (SRAM), SRAM Expansion, Buffer Optimization | RAM kullanımı > %70 | ~3–14 dk |
| Comms detayı, Protocol Optimization | Bus kullanımı > %70 | ~9 dk |
| Timing satırı (`U_sched`), State Machine | Interrupt-driven ve ≥ 4 görev | ~8–15 dk |
| Flash çubuğu, Flash Expansion, Compiler Optimization | Flash > %70 veya 5.000 kredi | ~10–20 dk |
| Watchdog Timer | İlk offline dönüşü veya 10.000 kredi | ~10 dk+ |
| 32-bit MCU Upgrade (teaser) | 8-bit clock max veya 50.000 kredi | ~10–20 dk |
| Era 2 teknolojileri (PLL clock, DMA, FPU, SPI) | 32-bit MCU | ~25 dk |
| Power paneli, Improved Power Supply, Power Management | Güç > beslemenin %70'i veya güç kapısı | ~30–37 dk |
| Thermal paneli, Heat Sink | Sıcaklık > 65 °C veya termal kapı | ~40–46 dk |
| Active Cooling, Dynamic Clock Scaling | Heat Sink sahibi ve sıcaklık > 75 °C / güç paneli açık | ~55–70 dk |
| RTOS | Era 2 + State Machine + ≥ 7 görev | ~60–75 dk |

İlk kez açılan her panel, iki satırlık bir "What's this?" kartıyla gelir (bkz. spec §25 örnekleri).

## B.8 Teknoloji çağları (MVP ve sonrası)

> v1.0: altı çağın hepsi tam. Güncel tablo: [§C.1](#c1-altı-çağ).

| Çağ | MVP'de | Açılma | Ana problemler | Görsel |
|---|---|---|---|---|
| 1. Bare Metal | ✅ Tam | Başlangıç | Bloklayan I/O, CPU, UART, küçük SRAM, flash | Breadboard, 8-bit MCU, jumper kablolar |
| 2. Advanced Microcontroller | ✅ Tam | 32-bit MCU (~25 dk) | Bellek, haberleşme, güç, ısı | Yeşil PCB, LQFP MCU, SRAM çipleri, SPI modülü, soğutucu, fan |
| 3. Real-time Systems | ⏳ Yalnızca giriş | RTOS (~75 dk) | Deadline, çoklu iş yükü, önceliklendirme, reliability | Çok modüllü kart, telemetri ekranı |
| 4. Distributed Embedded | ❌ Phase 7 | Second Controller | Kontrolcüler arası iletişim (CAN), senkronizasyon | Birbirine bağlı kartlar |
| 5. High-performance | ❌ Phase 7 | Multi-core/DSP | Paralel işlem, bellek bant genişliği, güç | Büyük kontrol sistemi |
| 6. Intelligent Embedded | ❌ Phase 7 | NPU | Edge AI iş yükleri | Fütüristik hesaplama sistemi |

Çağ geçişleri bir **anahtar yükseltme** ile olur (32-bit MCU, RTOS). Anahtar yükseltme,
görünür olmadan önce bir **teaser** olarak gösterilir: "Next era: 32-bit MCU (locked)".

## B.9 Offline ilerleme

> v1.0: hız çarpanı ve güncel verim değerleri için [§C.3](#c3-hız-ve-çevrimdışı-ilerleme).

- `Offline Earnings = Actual Income (kayıt anı) × min(geçen süre, 8 saat) × Offline Efficiency`
- Offline Efficiency: başlangıçta %50, **Watchdog Timer** ile %75 (Phase 7: Fault Recovery ile %100).
- Ekonomi steady-state olduğu için offline hesabı, çevrimiçi hesapla aynı formülü kullanır.
- Dönüşte gösterilen özet:

```text
SYSTEM CONTINUED RUNNING
Offline time         4h 32m
Operations processed 122.8M
Credits earned       91.0M   (50% offline efficiency)
Biggest bottleneck   THERMAL — losing 2.27K/s
Tip                  Watchdog Timer raises offline efficiency to 75%
                    [COLLECT]
```

(Değerler simülasyondaki 46:04 anının durumudur: 7.526 ops/s × 1,482 kredi/op = 11.152 kredi/sn,
× 16.320 sn × %50 = 91,0M. Termal kayıp waterfall payıdır: 1.533 ops/s × 1,482.)

- Negatif zaman farkı = 0. Ödül, kayıt yüklenir yüklenmez yeni zaman damgasıyla kaydedilir (çift alım engellenir).

## B.10 Başarımlar (MVP-lite)

> v1.0: 33 başarım, lehim maskesi renklerini açar ([§C.7](#c7-başarımlar-ansiklopedi-ve-ses)).

MVP'de ekonomik bonus vermeyen 8–10 kilometre taşı bildirimi önerilir. Tam başarım
sistemi Phase 7'de gelir. Örnekler: *Hello World* (ilk işlem), *First Upgrade*,
*No More Polling* (Interrupt-driven), *Bottleneck Hunter I* (10 darboğaz çöz),
*Thirty-Two Bits* (Era 2), *Cold as Silicon* (Heat Sink ile termal darboğazı çöz),
*Real-time Ready* (RTOS), *Million Operations*.

## B.11 Bu dokümanın doğrulanma durumu

| İddia | Durum |
|---|---|
| Pacing hedefleri (ilk alım < 15 sn, ilk darboğaz < 5 dk, Era 2 ~25–30 dk) | ✅ Simülasyonla doğrulandı |
| Beş darboğaz türünün ana yolda doğal olarak oluşması | ✅ Simülasyonla doğrulandı |
| En az iki stratejinin uygulanabilir olması | ✅ Simülasyonla doğrulandı (botlar) |
| Oyunun **eğlenceli** olması | ❌ Doğrulanmadı. Phase 2 sonunda oynanabilir sürümle playtest gerekiyor. |
| Gömülü yazılım bilmeyen oyuncunun anlaması | ❌ Doğrulanmadı (playtest) |
| Uzmanın mekanikleri anlamlı bulması | ❌ Doğrulanmadı (uzman incelemesi önerilir) |

---

# C. TAM OYUN (v1.0)

## C.1 Altı çağ

Süreler ×1 hızda, tıklamayan bilinçli bir oyuncunun (greedy-noclick botu) çağa giriş anıdır.

| Çağ | Giriş | Anahtar yükseltme | Yeni olanlar | Baskın darboğazlar | Kart |
|---|--:|---|---|---|---|
| 1. Bare Metal | 0:00 | (başlangıç) | 8-bit MCU, super loop, polling → interrupt → state machine, UART, SRAM, flash, güç, Watchdog | CPU, bus | Breadboard, DIP MCU, jumper kablolar, USB-serial modülü |
| 2. Advanced Microcontroller | 25 dk | 32-bit MCU Upgrade | PLL clock, FPU, DMA, SPI, Power Management, DVFS, soğutucu ve fan, Bottleneck Analyzer, ilk araştırma | bus, CPU, ısı | Yeşil PCB, LQFP MCU, bellek çipleri |
| 3. Real-time Systems | 1 sa 16 dk | RTOS | Görevler ve zamanlama, message queue, deadline miss, çift çekirdek, superscalar MCU, External SDRAM, önbellek, CRC, CAN, R&D Lab, workload auto-buyer, araştırma ağacı | CPU, ısı | RTOS görev izi, telemetri ekranı |
| 4. Distributed Embedded Systems | 2 sa 53 dk | Additional Controller Node | 8 düğüme kadar, Industrial Ethernet, PTP, offloading, yedekli kontrolcü, ECC, güç dağıtımı, altyapı auto-buyer'ı, Automatic Fault Recovery, **prestij** | ısı, CPU | Rack, düğüm kartları, backplane |
| 5. High-performance Embedded Computing | 4 sa 12 dk | High-performance SoC | 4–16 çekirdek, DDR, çok seviyeli önbellek, DSP, FPGA, MMU, sıvı soğutma, Power Gating, araştırma otomasyonu, **bellek bant genişliği** | bellek bant genişliği | SoC, DDR, soğuk plaka ve radyatör |
| 6. Intelligent Embedded Systems | 6 sa 10 dk | Neural Processing Unit | NPU, Edge AI, Computer Vision, INT8, pruning, HBM, heterojen zamanlayıcı, self-healing, otonom optimizasyon, **Custom ASIC** (final) | bellek bant genişliği, hızlandırıcılar | NPU karoları, HBM, kamera, sonunda ASIC |

Oyun Custom ASIC kurulunca biter (~7 sa 41 dk). Sonrasında oyuncu sistemi çalıştırmaya devam edebilir veya yeni bir
silikon nesli başlatabilir (§C.8). Bütün yükseltmeler ve sayılar: [CONTENT.md](CONTENT.md).

## C.2 Döngü (uygulanan hâli)

1. **Gör:** üst bar geliri ve potansiyeli, banner bağlayıcı darboğazı ve toplam kaybı, kart veri paketlerinin
   nerede yavaşlayıp kırmızıya döndüğünü gösterir.
2. **Teşhis et:** "Diagnose" sol paneli açar: constraint ladder (kim ne kadar kaybettiriyor), CPU zamanının nereye
   gittiği, teşhis metni ve kapasiteyi aşan diğer kaynaklar.
3. **Karşılaştır:** mağazada "Fixes the … bottleneck" şeridi darboğazı çözen en iyi üç seçeneği öne çıkarır. Bir karta
   gelince sol panel what-if tablosuna döner, kaynak çubuklarında "sonra" değerleri ve ladder'da hayalet işaretler belirir.
4. **Uygula:** alım kartı değiştirir (yeni parça pop-in animasyonuyla gelir, firmware alımları çekirdekte flash taraması
   yapar). Darboğaz başka bir kaynağa kayar, döngü yeniden başlar.
5. **Uzun vadeli:** araştırma yeni teknolojileri açar, otomasyon tekrar eden işleri devralır, prestij yeni bir nesil başlatır.

## C.3 Hız ve çevrimdışı ilerleme

- **Hız (×1 / ×3 / ×10)** ilk ekranda seçilir, üst bardan ve ayarlardan her an değişir. Oyun zamanı = gerçek zaman ×
  hız. Araştırma, olaylar, otomasyon, her şey hızlanır. Ekonomi değişmez, yalnızca zaman sıkışır.
- **Çevrimdışı:** oyun kapalıyken, sekme gizliyken veya bilgisayar uyurken geçen süre dönüşte uygulanır.
  `kazanç = gelir × min(gerçek süre, 8 sa) × hız × offline verim`. Araştırma tamamlanır, otomasyon alım yapar,
  olay olmaz. Dönüşte "The system kept running" raporu süreyi, krediyi, işlemleri, verimi, biten araştırmaları ve
  otomasyonun kurduklarını gösterir.
- **Offline verim:** %50 → Watchdog Timer %75 → Fault Recovery %80 → Self-healing Firmware %90 → Autonomous
  Optimization %100. Prestij perk'i Reliability Engineering seviye başına +%10 ekler.

## C.4 Araştırma

40 düğüm, 8 dal (computing, firmware, memory, communication, energy, reliability, intelligence, automation).
Araştırma krediyi başta öder ve oyun zamanı ister (90 saniye ile 40 dakika arası, hızla kısalır). Era 2'de tek düğüm
(Real-time Kernel Design → RTOS), Era 3'ten itibaren ağaç açılır. Başta bir slot vardır. R&D Lab ikinci slotu ve
hız artışlarını getirir. Bitince adındaki yükseltmeler mağazaya düşer. Araştırma kartı neyi açacağını yazar.

## C.5 Otomasyon

| Yükseltme | Çağ | Ne yapar |
|---|:-:|---|
| Bottleneck Analyzer | 2 | Teşhis paneline geri ödeme sürelerini ekler, en iyi alımı "Recommended" olarak işaretler |
| R&D Lab | 3 | İkinci araştırma slotu, sonra araştırma hızı |
| Auto-buyer: Workload | 3 | Geliri artıran workload yükseltmelerini kendisi alır |
| Auto-buyer: Infrastructure | 4 | Bağlayıcı kaynağın kapasitesini artıran altyapıyı kendisi alır |
| Automatic Fault Recovery | 4 | Sistem olaylarını birkaç saniyede kendisi çözer |
| Research Automation | 5 | Boş slota en ucuz uygun araştırmayı başlatır |
| Autonomous Optimization | 6 | Voltaj ve clock'u kendisi ayarlar, çevrimdışı verim %100 |

Oyuncu her kuralı anahtarla açıp kapatır ve bir harcama limiti belirler (alım başına kredinin en fazla %X'i).
Otomasyon geliri düşüren veya darboğazla ilgisiz bir şey almaz.

## C.6 Sistem olayları

9 olay: Buffer Overflow, Bus Congestion, Thermal Hotspot, Brownout Warning, Memory Leak, Deadlock, Task Starvation,
Watchdog Reset, Data Corruption. Her biri yalnızca tasarımın onu mümkün kıldığı durumda çıkar (ör. Deadlock yalnızca
RTOS altında 6 veya daha fazla görev Task Synchronization olmadan çalışırken). Olay geçicidir, kart üzerinde ve olay listesinde görünür, elle bir düğmeyle çözülür
("Flush buffers", "Cool down"…), kendiliğinden de biter ve adı verilen yükseltmeyle önlenebilir. Amaç ceza değil,
spec §25'teki öğretici geri bildirim: "bu tasarımın zayıf noktası burası". Olaylar bitiş süresini %1'den az uzatır.

## C.7 Başarımlar, ansiklopedi ve ses

- **33 başarım** ekonomiye dokunmaz. Açılan başarım sayısı 7 lehim maskesi rengini (yeşil, mavi, siyah, kırmızı, mor,
  beyaz, altın) sırayla açar.
- **Ansiklopedi:** 47 kısa girdi (bottleneck, DMA, RTOS, ECC, NPU…). Her girdi ilgili teknoloji ilk göründüğünde açılır,
  kısa açıklama, ayrıntı ve "In the game" kutusu (oyunun neyi nasıl basitleştirdiği) içerir. Mağaza kartındaki "Learn"
  ilgili girdiyi açar. Spec §25 gereği metinler kısa tutulur (test edilir).
- **Ses:** WebAudio ile üretilen efektler (alım, firmware, çağ, başarım, araştırma, uyarı, düzeltme; fareyle tıklanabilir
  bir öğenin ya da karttaki bir parçanın üzerine gelince hafif bir tık) ve üretilmiş müzik (`src/audio/music.ts`, D-059).
  Yerde çağla büyüyen bir lo-fi parça: her çağın kendi tonu ve akor dizisi var; pad ve elektrik piyano ile başlar, bas,
  melodi, hi-hat ve davul çağlarla eklenir. Son görevde uzay müziğine geçer: yolculuk (geniş pad ve çanlar), fırtına
  (akıyla yoğunlaşan minör ostinato, davul ve güneş rüzgârı; radyo karartması müziği boğuklaştırır), safe mode (tek bir
  işaret sinyali) ve final (D majörde umutlu bir tema). Müzik varsayılan kapalı, kendi ses düzeyi ayarı var.

## C.8 Prestij: Next Silicon Generation

Era 4'ten itibaren nesil penceresi (üst bardaki çağ çipi) yeni bir nesil önerir. Kart, krediler ve araştırma sıfırlanır.
Kazanılan Architecture Points: `floor((bu nesilde kazanılan kredi / 10¹¹)^0,25)`. Oyunun sonunda bu ~26 AP'dir.
AP dokuz kalıcı perk'e harcanır: gelir çarpanı, ucuz yükseltmeler, daha az CPU döngüsü, daha az enerji, hızlı araştırma,
çevrimdışı verim, güçlü elle işlem, başlangıç kredisi ve hazır başlangıç firmware'i. Başarımlar, ayarlar ve perk'ler
kalır. Prestijden önce otomatik bir yedek kaydı yazılır.

## C.8b Son görev: Final Mission "Carrington"

Custom ASIC'ten sonra isteğe bağlı bir oyun sonu görevi açılır: bir uzay ajansı oyuncunun ASIC'ini derin uzay
sondasında uçurur. Oyuncu sondayı 45 W'lık RTG bütçesine sığdırır (uçuş konfigürasyonu), radyasyona karşı sertleştirir,
eve bir bağlantı alır ve fırlatır. Fırlatmadan sonra donanım donar, yalnızca görev firmware'i ışık gecikmesiyle
gönderilebilir. 12 dakikalık güneş fırtınası (×1) dört evrede her kaynağı zorlar; elle komutlar 5–40 sn gecikmeyle
ulaşır, otomasyon anında çalışır. Mission Integrity sıfırlanırsa Safe Mode: dalganın başından, zayıflamış fırtınayla
devam. Not, aynı sondanın sakin uzaydaki bilim verisine göre verilir; ödül Flight Heritage perk'i ve AP. Final ekranı:
*"Your firmware is still running."* Tam tasarım: [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md).

## C.9 İlk dakikalar (uygulanan hâli)

| An | Ne olur |
|---|---|
| 0:00 | Başlangıç ekranı: canlı breadboard, üç hız kartı, "Power on". |
| 0:00–0:10 | "Getting started" banner'ı elle işlem yapmayı ve ilk yükseltmeyi önerir. Space tuşu da elle işlem yapar. |
| 0:10 | İlk alım (genelde Sensor Expansion). Kartta yeni bir sensör ve kablosu belirir. |
| 1:35 | İlk darboğaz: CPU (bloklayan UART beklemeleri yüzünden). Banner kırmızıya döner, "Diagnose" belirir. |
| ~7–15 dk | Interrupt-driven firmware, bellek darboğazı, donanım mı firmware mı kararı. |
| ~25 dk | 32-bit MCU: kart breadboard'dan yeşil PCB'ye geçer (1,5 s'lik geçiş). |

## C.10 Doğrulama durumu

| İddia | Durum |
|---|---|
| Altı çağ, araştırma, otomasyon, olaylar, prestij oynanabilir | ✅ Kod, birim testleri, e2e ve ekran görüntüleriyle |
| Pacing: ilk alım < 15 sn, ilk darboğaz < 5 dk, Era 2 ~25 dk, 5 saatte belirgin evrim (Era 4: 2 sa 53 dk) | ✅ Bot simülasyonu |
| Kalıcı kilitlenme yok, en az iki strateji uygulanabilir | ✅ Bot simülasyonu |
| Oyun eğlenceli, anlaşılır, uzmana anlamlı geliyor | ❌ Oyuncu testi yapılmadı |
| Son görev: hazırlıklı sonda ilk denemede geçer, hazırlıksız sonda Safe Mode ile geçer, tek dominant strateji yok | ✅ Görev botları (`npm run balance:mission -- checks`) |
