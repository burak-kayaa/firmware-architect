# Firmware Architect: Simulation Model

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **Kapsam:** C. Simulation Design. Kaynak modeli, workload, throughput, gelir, darboğaz hesabı, güç/termal, yükseltme etkileri ve örnek senaryolarla doğrulama.
> **§1–14** Phase 0'da yazıldı ve Era 1–2 için olduğu gibi geçerli: oyunun modeli (`src/core/sim/model.ts`) yeni stat'lar
> nötr değerdeyken Phase 0 referans modeliyle birebir aynı sonucu verir (golden test). **§15–20** tam oyunun (Era 3–6)
> genişlemelerini anlatır. Sayılar: [`src/core/content/`](../src/core/content/) ve üretilmiş [CONTENT.md](CONTENT.md).
> Çelişki olursa **kod doğrudur** ve doküman düzeltilir.

---

## 1. Tasarım ilkeleri

1. **Saf ve deterministik.** Sistemin bütün anlık durumu tek bir fonksiyonla hesaplanır:
   `snapshot = evaluate(computeStats(BASE, CATALOGUE, levels))`. Aynı yükseltme seviyeleri her zaman aynı sonucu verir. Rastgelelik yoktur.
2. **Steady-state ekonomi.** Gelir yalnızca konfigürasyon değişince (satın alma) değişir. Bu yüzden
   `credits += income × dt` her `dt` için **kesindir**. FPS, tick hızı veya arka plan sekmesi geliri etkilemez (spec §27.2).
3. **Her kısıt ops/s'ye çevrilir.** CPU, bellek, haberleşme, güç ve ısı aynı birimde karşılaştırılır:
   `Throughput = min(Demand, Cap_cpu, Cap_power, Cap_thermal, Cap_mem, Cap_comms)`.
4. **Preview = aynı fonksiyon.** What-if önizlemesi `evaluate(levels + aday)` ile hesaplanır. Oyun durumunu değiştirmez ve gerçek satın alımla birebir aynı sonucu verir (spec §17, §31).
5. **Offline = aynı snapshot.** `offline = income × min(süre, 8 sa) × offlineEff`.
6. **Kalıcı durum minimumdur.** Kayda yalnızca `levels`, `credits` ve meta veriler yazılır. Snapshot her zaman yeniden türetilir.

```text
levels ─► computeStats ─► Stats ─► evaluate ─► Snapshot ─┬─► Economy (income × dt, offline, click)
 (kayıt)    (data-driven)  (sayılar)  (fizik)    (türetilmiş) ├─► UI (metrikler, ladder, teşhis)
                                                          ├─► Renderer (paket hızı, ısı, LED'ler)
levels + aday ─► (aynı yol) ─► Snapshot' ────────────────────┴─► Preview (Δgelir, Δkapasite, uyarılar)
```

---

## 2. Durumdan istatistiklere: stat pipeline

Her yükseltme bir **modifier** listesi taşır: `{ stat, op: 'set' | 'add' | 'mul', v }`.

| Effect türü | Anlamı | Örnek |
|---|---|---|
| `perLevel` | Her seviye aynı etkiyi tekrar eder: `add` → `v × L`, `mul` → `v^L` | Sensor Expansion: `wl.sensors +1` her seviye |
| `levels` | Seviye başına ayrı liste, **kümülatif** (L3 = L1+L2+L3 etkileri) | Processing Task: her aşamanın kendi döngü/değer/RAM etkisi |

Uygulama sırası: **önce bütün `set`'ler (katalog sırasıyla, sonraki kazanır) → sonra bütün `add`'ler → sonra bütün `mul`'lar.**
`add` ve `mul` kendi içlerinde değişmeli (commutative) olduğu için sonuç satın alma sırasından bağımsızdır. Tek
sıra bağımlılığı `set` içindir ve katalog sırasıyla belirlenir. Örneğin 32-bit MCU, 8-bit platform değerlerinin
üzerine yazar.

Ek kurallar:

| Alan | Anlamı | Örnek |
|---|---|---|
| `maxLevelStat` | Seviye üst sınırı platformdan gelir: `min(maxLevel, stats[maxLevelStat])` | 8-bit MCU'da 7 ek sensör (8 ADC kanalı), 32-bit'te 15 |
| `requires` | Ön koşul yükseltmeler (seviye ile) | RTOS ← 32-bit MCU + State Machine |
| `levelRequires` | Belirli bir seviye için ek ön koşul | SPI L2 (8 MHz) ← DMA Controller |
| `retiredBy` | Bu yükseltme alındığında mağazadan kalkar, etkisi kalır | 8-bit Clock Speed ← 32-bit MCU |
| `clockTrack` | Her MCU ailesinin kendi clock yükseltme hattı | `clock.level8` (kristal adımları), `clock.level32` (PLL adımları) |

---

## 3. Stat sözlüğü (başlangıç değerleri)

Başlangıç sistemi: dahili 8 MHz RC osilatörlü 8-bit MCU (AVR sınıfı), 10 Hz'de örneklenen tek analog sensör,
bloklayan super loop, UART üzerinden 9600 baud ASCII telemetri, USB beslemesi ve kapalı kutuda pasif soğutma.

| Stat | Başlangıç | Birim | Anlamı | Değiştirenler |
|---|---:|---|---|---|
| `sys.era` | 1 | — | Teknoloji çağı | 32-bit MCU (2), RTOS (3) |
| `mcu.baseClockMHz` | 8 | MHz | Clock tabanı | 32-bit MCU (16) |
| `mcu.clockStep` | 0,25 | ×taban/seviye | Clock seviyesi başına artış | 32-bit MCU (0,95) |
| `mcu.archFactor` | 1 | × | İşlem döngüsü çarpanı (mimari verimi) | 32-bit MCU (0,4) |
| `mcu.isrFactor` | 1 | × | ISR döngü çarpanı | 32-bit MCU (0,7) |
| `mcu.nJPerCycle` | 3,0 | nJ/döngü | Dinamik enerji | 32-bit MCU (2,0) |
| `mcu.sramKB` / `mcu.flashKB` | 2 / 32 | KB | Dahili bellek | 32-bit MCU (32 / 64) |
| `wl.sensors` | 1 | adet | Sensör sayısı | Sensor Expansion |
| `wl.sampleHz` | 10 | Hz | Sensör başına örnekleme | Sampling Rate (10…1000 Hz) |
| `wl.valuePerOp` | 0,1 | kredi/op | İşlem başına değer | Processing Task |
| `wl.computeCycles` | 4.000 | döngü/op | Soft-float filtre + ASCII biçimleme | Processing Task, protokoller |
| `wl.bytesPerOp` | 12 | B/op | `"S1:+023.45\r\n"` | Protokol, Event Detection, Aggregation, FFT |
| `wl.ramPerOps` | 3 | B/(op/s) | Buffer ihtiyacı (Little's law) | Processing Task, DMA |
| `wl.tasks` | 2 | adet | Örnekleme + telemetri | Her işleme aşaması +1 |
| `fw.blocking` | 1 | bool | Super loop busy-wait yapar | Interrupt-driven (0) |
| `fw.waitScale` | 1 | × | Busy-wait süresi çarpanı | Polling Optimization |
| `cpu.sensorWaitMs` | 0,25 | ms/op | ADC dönüşüm beklemesi (bloklayan) | — |
| `cpu.isrPerSample` | 800 | döngü | Örnek başına ISR (8× oversampling, bus işlemi) | Power Management (+40) |
| `cpu.isrPerByte` | 60 | döngü/B | UART TX ISR'ı (DMA yoksa) | — |
| `cpu.dmaSetupPerOp` | 80 | döngü | DMA kurulum maliyeti | — |
| `cpu.copyPerByte` | 8 | döngü/B | Buffer kopyalama | DMA (×0,2) |
| `cpu.compilerMult` / `cpu.fpuMult` | 1 / 1 | × | Derleyici ve FPU çarpanı | Compiler Opt., Hardware FPU |
| `cpu.overheadFrac` | 0 | oran | Sistem yükü (kernel tick vb.) | RTOS (+0,03), Watchdog (+0,005) |
| `sched.k` | 0,06 | — | Ek görev başına zamanlama kaybı | State Machine (0,04), RTOS (0,008) |
| `mem.staticB` | 700 | B | Stack + global'ler | Firmware modülleri (+128…+6.144) |
| `mem.bufferMult` | 1 | × | Buffer verimi | Buffer Optimization |
| `fw.flashKB` / `fw.flashMult` | 18 / 1 | KB / × | Firmware boyutu | Firmware yükseltmeleri, Compiler Opt. |
| `link.uartBaud` / `link.spiMbps` | 9600 / 0 | baud / Mbps | Uplink | UART Upgrade, SPI |
| `pwr.supplymW` | 250 | mW | Besleme bütçesi | Improved Power Supply |
| `pwr.boardmW` / `sensormW` / `linkmW` | 25 / 4 / 10 | mW | Sabit tüketimler | 32-bit MCU, SPI, UART |
| `pwr.voltPerClockLevel` | 0,06 | /seviye | Clock seviyesine bağlı voltaj artışı | 32-bit MCU (0,1), DVFS (×0,4) |
| `pwr.sleep` / `sleepRatio` | 0 / 0,15 | — | Boşta uyku ve uykudaki güç oranı | Power Management |
| `th.ambientC` / `th.maxC` | 25 / 85 | °C | Ortam ve maksimum sıcaklık | — |
| `th.rth` | 150 | °C/W | Termal direnç (kapalı kutu) | Heat Sink (×0,55), Active Cooling (×0,45) |
| `rel.offlineEff` | 0,5 | oran | Offline verimlilik | Watchdog Timer (+0,25) |

---

## 4. Workload modeli

**1 operation = bir sensör örneğinin uçtan uca yolculuğu:** okuma → işleme aşamaları → buffer → uplink.

```text
Demand D        = sensors × sampleHz                          [ops/s]
ValuePerOp v    = 0,1 × Π(aşama değer çarpanları)              [kredi/op]
ComputeCycles C = 4.000 + Σ(aşama döngüleri) + protokol döngüleri [döngü/op, 8-bit referans]
BytesPerOp B    = 12 × Π(protokol ve aşama bayt çarpanları)      [B/op]
RamPerOps R     = 3 + Σ(aşama RAM ekleri)  (× DMA 1,1)           [B per op/s]
Tasks N         = 2 + işleme aşaması sayısı
```

İşleme aşamaları (Additional Processing Task) üretim yükseltmeleridir ama talebi değil, **işlem başına değeri**
artırırlar. Bedeli işlem başına daha fazla CPU, RAM ve flash'tır. Event Detection (×0,6 bayt) ve Data Aggregation
(×0,5 bayt) haberleşme yükünü azaltır. FFT (×2 bayt) ise spektrum gönderdiği için artırır.

---

## 5. CPU modeli

### 5.1 Formüller

```text
f_nom        = baseClockMHz × (1 + clockStep × clockLevel[track])            [Hz]

computeCyc   = C × archFactor × compilerMult × fpuMult
isrCyc       = blocking ? 0
             : isrFactor × (isrPerSample × sampleIsrMult + (dma ? dmaSetupPerOp : isrPerByte × B))
copyCyc      = copyPerByte × B × copyMult
cycles/op    = computeCyc + isrCyc + copyCyc

waitSensor   = blocking ? sensorWaitMs × waitScale : 0                       [s/op]
waitTx       = blocking ? (B / linkBps) × waitScale : 0                      [s/op]

t_op(f)      = cycles/op ÷ f + waitSensor + waitTx                           [s/op]
U_sched      = 1 / (1 + k × max(0, N − 1))
usable       = 1 − overheadFrac
Cap_cpu(f)   = usable × U_sched / t_op(f)                                    [ops/s]
```

### 5.2 Neden bu yapı?

- **Bloklayan firmware CPU ile UART'ı birbirine bağlar.** Super loop her örnekte ADC'yi ve UART'ın baytları göndermesini bekler. `waitTx = B / linkBps` olduğu için bloklayan modda CPU kapasitesi her zaman haberleşme kapasitesinin altında kalır. Haberleşme darboğazı **CPU darboğazı olarak görünür**. Teşhis paneli bunu CPU zaman dağılımıyla ortaya çıkarır. Oyunun ilk büyük dersi budur.
- **Clock artırmak beklemeyi azaltmaz.** Zamanın %87'si beklemeyse clock'u 2 katına çıkarmak kapasiteyi yalnızca ~%5 artırır (§13, S2).
- **Interrupt-driven firmware** beklemeleri kaldırır ama ISR döngüleri ekler. **DMA**, bayt başına ISR'ı sabit bir kurulum maliyetine ve kopyalamayı ×0,2'ye indirir. Örnek başına ISR'ı da ×0,2'ye düşürür (DMA ile çevresel birimden buffer'a transfer). Spec §31'deki "DMA yalnızca ilgili veri transferi yükünü azaltıyor mu?" sorusu bu ayrımla test edilir: DMA `computeCyc`'e dokunmaz.
- **Schedulability (`U_sched`):** Görev sayısı arttıkça super loop'ta jitter ve deadline kaçırma riski artar. Kullanılabilir CPU payı düşer. State Machine bunu yumuşatır, RTOS büyük ölçüde çözer ama %3 kernel yükü ve 6 KB RAM ister.

  | N (görev) | Super loop (k=0,06) | State Machine (k=0,04) | RTOS (k=0,008) |
  |---:|---:|---:|---:|
  | 2 | %94,3 | %96,2 | %99,2 |
  | 5 | %80,6 | %86,2 | %96,9 |
  | 9 | %67,6 | %75,8 | %94,0 |

### 5.3 CPU yükü göstergesi

`cpuLoad = throughput / (usable / t_op(f_eff))`, yani CPU'nun meşgul olduğu zaman oranıdır. CPU sınırındayken
`cpuLoad = U_sched` olur. UI, CPU çubuğunu **zamanlanabilir kapasiteye göre** gösterir (`cpuLoad / U_sched`). Kalan
`1 − U_sched` payı ayrı, taralı bir "scheduling headroom (unusable)" bölümü olarak çizilir. Oyuncu "CPU %89 ama
neden darboğaz?" sorusunun cevabını böylece görür.

---

## 6. Bellek modeli

```text
RAM_cap   = (sramKB + extSramKB) × 1024                       [B]
R'        = ramPerOps × bufferMult                            [B per op/s]
Cap_mem   = max(0, RAM_cap − staticB) / R'                     [ops/s]
RAM_used  = staticB + throughput × R'      RAM_demand = staticB + D × R'
```

- **Little's law:** Buffer'da bekleyen veri = varış hızı × bekleme süresi × öğe boyutu. Bekleme süresini ve öğe boyutunu `R` içinde sabitledik. Böylece RAM ihtiyacı throughput ile doğrusal büyür. Bu, spec §10.2'deki "yeterli RAM yoksa sistem bütün verileri tutamaz" davranışını steady-state'te modeller.
- **Statik RAM** (stack, global'ler, RTOS kernel, DMA tanımlayıcıları) bir **kurulum kapısıdır** (§10). Statik kullanım RAM'in %85'ini aşamaz.
- **Flash** yalnızca kurulum kapısıdır: `fw.flashKB × flashMult ≤ mcu.flashKB + flashExtKB`. Flash, throughput'u hiçbir zaman sınırlamaz.

---

## 7. Haberleşme modeli

```text
UART bytes/s = baud / 10                 (8N1: 1 start + 8 data + 1 stop bit)
SPI  bytes/s = Mbps × 10⁶ / 8 × 0,9       (%90 çerçeve verimi)
linkBps      = max(UART, SPI)            (en hızlı link uplink'i taşır, toplanmaz)
Cap_comms    = linkBps / B               [ops/s]
busUtil      = throughput × B / linkBps
```

Haberleşme darboğazının dört çözüm sınıfı vardır: daha hızlı link (UART/SPI), daha az bayt (Binary Framing,
Delta Encoding), cihaz üzerinde daha fazla işlem (Event Detection, Aggregation) veya daha az talep.

---

## 8. Güç ve termal model

Güç ve ısı **aynı mekanizmayla** etki eder: CPU'nun çıkabileceği en yüksek clock'u kısarlar (throttling).

```text
fixed_mW   = boardmW + sensors × sensormW + linkmW + extramW
E_cycle    = nJPerCycle × (1 + voltPerClockLevel × clockLevel)            [nJ/döngü]
activity(f)= sleep ? u + (1 − u) × sleepRatio : 1
             u = min(D, Cap_mem, Cap_comms, Cap_cpu(f)) / (usable / t_op(f))
P(f)       = fixed_mW + E_cycle × f[MHz] × activity(f)                    [mW]   (1 nJ × 1 MHz = 1 mW)

Thermal_cap_mW = (maxC − ambientC) / rth × 1000
f_power    = max f : P(f) ≤ supply_mW          (bisection, 64 iterasyon)
f_thermal  = max f : P(f) ≤ Thermal_cap_mW     (P(64·f_nom) ≤ sınır ise ∞)
f_eff      = max(0,1 × f_nom, min(f_nom, f_power, f_thermal))
limitReason= f_eff ≥ f_nom ? none : (f_thermal ≤ f_power ? thermal : power)

Cap_power   = Cap_cpu(max(f_power, 0,1·f_nom))
Cap_thermal = Cap_cpu(max(f_thermal, 0,1·f_nom))
T          = ambientC + rth × P(f_eff) / 1000                            [°C]
```

Tasarım notları:

- **Voltaj, clock *ayarına* bağlıdır, kısılmış clock'a değil.** PLL'i yükselttiğinizde çekirdek voltajı da yükselir. Termal sınırdaki bir sistemde clock seviyesi artırmak döngü başına enerjiyi artırır ve **etkin clock'u düşürür** (§13, S8). Dynamic Clock Scaling (DVFS) bu cezayı ×0,4'e indirir.
- **Sleep yalnızca Power Management ile vardır.** Super loop hiç uyumaz (`activity = 1`). Power Management ile CPU boşta kaldığı oranda %15 güçte uyur. Bu yüzden Power Management, CPU'nun boşta olduğu durumlarda (haberleşme veya bellek darboğazında) en etkilidir.
- **Cap_power ve Cap_thermal "clock tavanlarıdır".** CPU'nun, güç veya termal bütçenin izin verdiği en yüksek clock'ta ulaşacağı kapasiteyi ops/s olarak verirler. `Cap_power > Cap_cpu` ise güç bütçesinde clock artırmak için yer var demektir.
- **Clock tabanı %10:** Güç ve ısı ne kadar aşılırsa aşılsın gelir sıfıra inmez (graceful degradation).
- **Çifte ceza yok:** Güç ve ısı aynı `f_eff`'i belirler. Biri bağlayıcıyken diğeri ek ceza üretmez.

---

## 9. Throughput, gelir, darboğaz ve kayıp dağılımı

```text
Throughput X = min(D, Cap_cpu, Cap_power, Cap_thermal, Cap_mem, Cap_comms)
Income       = X × v                Potential = D × v
Efficiency   = X / D                Lost      = Potential − Income
Binding      = talebin altındaki en küçük kapasite (yoksa null: talep sınırlı)
```

**Waterfall kayıp dağılımı (Constraint Ladder):** Talebin altındaki kapasiteler küçükten büyüğe sıralanır
(`c₁ ≤ c₂ ≤ … ≤ cₙ < D`). Her kaynağa bir sonraki basamağa kadar olan kayıp atanır:

```text
loss_i = c_{i+1} − c_i      (c_{n+1} = D)        Σ loss_i = D − X   (aynı kayıp iki kez sayılmaz)
```

Örnek (simülasyon, 46:04): `D = 11.250`, `thermal 7.526 < cpu 9.059 < power 10.170 < memory 10.330`:

| Basamak | Kaynak | Kayıp (ops/s) | Kayıp (kredi/sn) | Anlamı |
|---|---|---:|---:|---|
| 1 | Thermal | 1.533 | 2.271 | Isı çözülürse CPU sınırına kadar çıkılır |
| 2 | CPU | 1.108 | 1.642 | Sonra CPU bağlar |
| 3 | Power | 160 | 237 | Sonra besleme |
| 4 | Memory | 923 | 1.368 | En son bellek |
| | **Toplam** | **3.724** | **5.518** | = Potential 16.670 − Income 11.152 |

Yorum: Güç ve termal basamakları clock tavanı olduğu için ladder, **clock ile çözülen** yolu tarif eder.
Firmware ile CPU döngüsünü azaltan bir çözüm (ör. FPU), clock'tan türeyen üç kapasiteyi (`cpu`, `power`,
`thermal`) **birlikte** yükseltir. Preview her zaman gerçek sonucu gösterdiği için bu nüans oyuncuyu yanıltmaz.

**Durum eşikleri (UI):** kullanım < %70 Healthy, %70–90 Approaching, ≥ %90 Potential bottleneck, binding = Active bottleneck.
Kaynak kullanımı `talep yükü / kapasite` olarak hesaplanır (CPU için `D / Cap_cpu`, bellek için `RAM_demand / RAM_cap` vb.).

---

## 10. Kurulum kapıları ve satın alma geçerliliği

Bir satın alma, aşağıdakilerin **hepsi** sağlanıyorsa geçerlidir:

1. `level < maxLevelOf(def, stats)` (statik veya platform kaynaklı üst sınır)
2. `reqsMet`: `requires` ve hedef seviyenin `levelRequires`'ı sağlanmış
3. Yükseltme emekliye ayrılmamış (`retiredBy`)
4. `credits ≥ cost(level)`
5. Satın almadan **sonraki** snapshot'ta yeni bir ihlal yok:

| Kapı | Koşul | Neden |
|---|---|---|
| `flash` | `flashUsedKB > flashCapKB` | Kod sığmıyor |
| `sram` | `staticB > 0,85 × RAM_cap` | Buffer ve stack için %15 pay kalmalı |
| `power` | `fixed_mW > 0,7 × supply_mW` | Çevre birimleri bütçenin %70'inden fazlasını yiyemez |
| `thermal` | `fixed_mW > 0,7 × Thermal_cap_mW` | Aynı kural, termal bütçe için |

Kapılar fiziksel olarak imkânsız sistemleri ve en kötü "gelirim %90 düştü" sürprizlerini engeller.
Gelir düşüren ama mümkün olan satın almalar (trade-off'lar) **engellenmez**. Preview uyarır ve onay ister.

**Maliyet:** `cost(L) = table[L]` veya `ceil(base × growth^L)` (L = mevcut seviye, 0'dan başlar).

---

## 11. Ekonomi entegrasyonu

| Konu | Kural |
|---|---|
| Online gelir | `credits += income × dt`. Gelir iki satın alma arasında sabit olduğu için her `dt` kesindir. |
| Tick | Simülasyon 10 Hz'de UI'a yayın yapar. Kredi, gerçek geçen süreyle (`performance.now()`) entegre edilir. Render 60 FPS'te ama ekonomiden bağımsız. |
| Arka plan sekmesi | Uygulama açıkken geçen süre **tam verimle** sayılır (tarayıcı throttling'i önemsizdir, çünkü entegrasyon kesindir). Offline verimlilik yalnızca uygulama kapalıyken uygulanır. Bkz. [DECISIONS.md](DECISIONS.md) OD-02. |
| Tıklama | `1 + 0,02 × income` kredi. Saniyede 15'ten fazla basış yok sayılır. |
| Offline | `income_kayıt × clamp(now − savedAt, 0, 8 sa) × offlineEff`. Negatif süre 0 sayılır. Ödül verildikten hemen sonra yeni zaman damgasıyla kaydedilir. |
| Preview | `evaluate(levels + {id: L+1})`. Δgelir, Δkapasite, yeni binding ve yeni ihlaller gösterilir. Durum değişmez. |

---

## 12. Soyutlamalar ve bilinçli basitleştirmeler

Uzman oyuncu bu farkları görecektir. Bu yüzden Encyclopedia'da "Game abstraction" notu olarak açıkça gösterilirler.

| # | Gerçek dünya | Oyun modeli | Neden |
|---|---|---|---|
| 1 | Veri akışları kuyruklar, gecikme ve jitter içerir | Steady-state: kapasiteler ve `min()` | Preview = sonuç, offline tutarlı, test edilebilir |
| 2 | RAM ihtiyacı kuyruk derinliğine ve gecikmeye bağlıdır | Little's law, sabit `R` (B per op/s) | Tek parametre, doğru yönde ölçekleniyor |
| 3 | Super loop batch gönderim yapabilir | Her örnekte UART'ı bekler (en kötü durum) | İlk darboğaz dersini netleştirir |
| 4 | Zamanlanabilirlik görev periyotlarına ve önceliklerine bağlıdır (RMS, EDF) | `U_sched = 1/(1 + k(N−1))` sezgisi | Liu–Layland sınırından esinlenir ama birebir değildir. Görev simülasyonu gerektirmez. |
| 5 | Dinamik güç ≈ C·V²·f. V, f ile birlikte artar. | `E_cycle × (1 + α × clockLevel)` | Monoton ve öğretici. Overclock'un termal bedelini gösterir. |
| 6 | Sıcaklığın termal kütlesi vardır, yavaş değişir | Tek termal direnç, steady-state. Gösterge yalnızca görsel olarak gecikir. | Ekonomi anlık ve öngörülebilir kalır. Turbo Boost (Phase 7) termal kütleyi kullanabilir. |
| 7 | Yetersiz güç brownout ve reset üretir | Clock kısılır (throttling) | Graceful degradation. Spec §10.7: darboğazlar geliri "yavaşlatmalı ancak normal koşullarda tamamen durdurmamalıdır". |
| 8 | ISR maliyeti çok değişkendir | Örnek başına 800 döngü (8× oversampling ve bus işlemi varsayımı) | DMA'nın etkisini anlamlı kılar |
| 9 | Flash dolunca derleme başarısız olur | Kurulum kapısı | Gerçekçi ve throughput'u karıştırmaz |
| 10 | Veri değeri soyut bir kavram | `valuePerOp` (edge analytics ile artar) | Cihaz üzerinde işlem yapmanın değerini tek sayıyla ifade eder |
| 11 | Clock sıfıra inebilir | %10 tabanı | Gelir asla sıfır olmaz |
| 12 | 8-bit clock adımları kristal değişimidir | 8→20 MHz, 2 MHz adımlar (AVR datasheet sınırı) | Gerçek bir 8-bit sınırı |
| 13 | 32-bit PLL çok ince ayarlanabilir | 16→168 MHz, 10 adım (STM32F4 sınıfı) | Okunabilir seviyeler |
| 14 | UART 230400 baud üstüne çıkabilir | Gateway sınırı 230400 baud | SPI'ı anlamlı kılar |

---

## 13. Örnek senaryolar ve elle doğrulama

Bütün değerler `greedy-noclick` botunun gerçek oyun akışından alındı (`node sim.ts moments`). Formüller elle
yeniden hesaplanarak model doğrulandı.

### S1. Başlangıç (0:00)

```text
D       = 1 × 10 = 10 ops/s
t_op    = 4000/8 MHz (0,500 ms) + kopya 96/8 MHz (0,012 ms) + ADC 0,250 ms + UART 12 B / 960 B/s (12,500 ms) = 13,262 ms
U_sched = 1/(1 + 0,06 × 1) = 0,943
Cap_cpu = 0,943 / 13,262 ms = 71,1 ops/s          Cap_comms = 960 / 12 = 80 ops/s
Cap_mem = (2048 − 700) / 3 = 449 ops/s
P       = 39 mW sabit + 3,0 nJ × 8 MHz = 63 mW / 250 mW;   T = 25 + 150 × 0,063 = 34,5 °C
X = min(10, 71,1, 73,7, 73,8, 449, 80) = 10  →  Income = 10 × 0,1 = 1,00 kredi/sn ✓
```

Sistem talep sınırlı. İlk alımlar (sensör, örnekleme hızı) doğrudan gelir getirir.

### S2. İlk darboğaz: bloklayan UART (1:35)

5 sensör × 30 Hz = 150 ops/s, Moving Average aktif (`C = 5.500`, `v = 0,15`, 3 görev), UART 19200 baud.

```text
t_op    = 0,688 (compute) + 0,012 (kopya) + 0,250 (ADC) + 6,250 (UART: 12 B / 1.920 B/s) = 7,200 ms
U_sched = 1/(1 + 0,06 × 2) = 0,893      Cap_cpu = 0,893 / 7,200 ms = 124 ops/s  ← binding
Income  = 124 × 0,15 = 18,6/s     Potential = 150 × 0,15 = 22,5/s     Kayıp = 3,9/s (%17)
CPU zamanı: %87 UART bekleme · %3 ADC bekleme · %10 işlem
```

What-if önizlemesi (gerçek çıktı):

| Aday | Maliyet | Gelir sonrası | Δ | Geri ödeme | CPU kapasitesi |
|---|---:|---:|---:|---:|---:|
| Processing Task L2 (Calibration) | 1.200 | 27,1 | +8,47 | 2:21 | 113 (değer ↑, CPU ↓) |
| Polling Optimization L1 | 150 | 22,5 | +3,90 | 0:38 | 170 |
| UART Upgrade L2 (38400) | 300 | 22,5 | +3,90 | 1:16 | 219 |
| Interrupt-driven Firmware | 8.000 | 22,5 | +3,90 | 34:12 | 1.004 |
| Clock Speed L1 (10 MHz) | 50 | 19,0 | +0,37 | 2:15 | 126 |
| Compiler Optimization -O1 | 6.000 | 19,0 | +0,36 | 276:05 | 126 |
| Sensor Expansion L5 | 235 | 18,6 | 0 | — | 124 |

Doğrulanan davranışlar: (a) darboğazdayken üretim yükseltmesi gelir getirmez ama düşürmez de. (b) Clock artırmak
bekleme baskınken neredeyse etkisizdir. (c) Darboğazın üç farklı fiyat ve headroom profilinde çözümü var.
(d) Değer artıran bir aşama CPU'yu daha da sıkıştırsa bile net kazanç sağlar.

### S3. Interrupt-driven Firmware (7:30 → 7:33)

| | Önce (bloklayan) | Sonra (interrupt) |
|---|---:|---:|
| t_op | 0,556 compute + 0,003 kopya + 0,140 ADC + 0,700 UART = 1,399 ms | 0,556 compute + 0,068 ISR + 0,003 kopya = 0,627 ms |
| Cap_cpu | 576 ops/s | 1.286 ops/s |
| Binding | CPU (+ güç clock tavanı 762) | yok (comms = 800 = talep, bus %100) |
| Gelir | 193,7/s | 268,8/s (+%39) |
| Statik RAM / Flash | 700 B / 22,5 KB | 828 B / 24,5 KB |

Bir sonraki darboğaz kendiliğinden belirir. UART artık %100 dolu ve CPU yalnızca %50 meşgul. 9:25'te talep
arttığında haberleşme bağlar.

### S4. Bellek darboğazı (14:17)

```text
RAM_cap = (2 + 2) KB = 4.096 B,   static = 828 B
R'      = (3 + 0,5 + 1) × 0,7 (Ring Buffers) = 3,15 B per op/s
Cap_mem = (4.096 − 828) / 3,15 = 1.037 ops/s < D = 1.200   → binding = memory (eff %86)
SRAM Expansion L2 (+4 KB): (8.192 − 828) / 3,15 = 2.338 ops/s → gelir 523 → 605/s
```

### S5. Güç bütçesi clock'u kısıyor (35:28)

```text
f_nom   = 16 × (1 + 0,95 × 3) = 61,6 MHz;   E_cycle = 2,0 × (1 + 0,1 × 3) = 2,6 nJ
fixed   = 111 mW;   sleep yok → activity = 1
f_power = (250 − 111) / 2,6 = 53,5 MHz  < f_nom   → limitReason = power, P = 250/250 mW
```

Henüz throughput'u kesmiyor (talep 7.000 < 8.347), ama güç paneli burada açılır: "Power is capping your clock".

### S6. Termal darboğaz (46:04)

Heat Sink yokken `Thermal_cap = 60/150 = 400 mW`. Sensor Fusion ve PLL L6 (107 MHz) sonrası
`f_thermal = 89,1 MHz`, `T = 85 °C`, gelir 16.670 potansiyelin 11.152'si (%67). Waterfall tablosu §9'da.
Heat Sink (`rth × 0,55` → 727 mW) sonrası gelir 13.400/s olur ve binding CPU'ya geçer.

### S7. Power Management: uyku termal sınırı kaldırıyor (67:22 → 67:23)

| | Önce | Sonra |
|---|---:|---:|
| f_eff | 147,1 MHz (thermal) | 168 MHz (sınırsız) |
| P / Thermal_cap | 727 / 727 mW | 634 / 727 mW |
| T | 85,0 °C | 77,3 °C |
| Binding | thermal | comms |
| Gelir | 41.720/s | 43.350/s |

168 MHz'de CPU zamanın ~%69'unda meşgul, kalan ~%31'de %15 güçle uyuyor (`activity = 0,69 + 0,31 × 0,15 = 0,74`). Ortalama dinamik güç düşüyor ve aynı termal bütçede tam clock'a çıkılabiliyor.

### S8. Trade-off: termal sınırda overclock (66:34 → 66:35)

```text
Önce : PLL L9 = 152,8 MHz, E_cycle = 2,0 × 1,9 = 3,8 nJ → f_thermal = (727,3 − 139) / 3,8 = 154,8 MHz > f_nom → sınırsız (T = 84,4 °C)
Sonra: PLL L10 = 168 MHz,  E_cycle = 2,0 × 2,0 = 4,0 nJ → f_thermal = (727,3 − 139) / 4,0 = 147,1 MHz → kısıldı
Gelir: 43.350 → 41.720/s (−%3,8)
```

Preview bunu kırmızı uyarıyla gösterir: "Clock ↑ but thermal-limited: effective clock 152.8 → 147.1 MHz, income −3.8%".
Doğru hamle önce soğutma, uyku veya DVFS'tir. Bu, "daha fazla MHz her zaman daha iyi değildir" dersidir.

### S9. RTOS → Era 3 (73:24)

`N = 9` görev: `U_sched` 0,758 (State Machine) → 0,940 (RTOS). Bedeli: +6 KB statik RAM, +16 KB flash, %3 CPU yükü.
CPU tavanı yükseldiği için sistem bu kez **güç** sınırına dayanır (155,7 MHz). Bir sonraki karar, Improved Power
Supply L3'tür (2 W).

### S10. MVP içeriğinin sonu (~85 dk)

Bütün yükseltmeler alınmış: 16 sensör × 1 kHz = 16.000 ops/s talep. 168 MHz CPU **12.090 ops/s**'de bağlıyor
(eff %75,6, gelir 57.300/s). Diğer kaynaklarda bol pay var (güç 182K, termal 117K, haberleşme 357K ops/s).
Tek çekirdekli MCU'nun tavanına ulaşıldı. Bu, Era 3+'ın (çok çekirdek, DSP, dağıtık sistem) doğal vaadidir.

---

## 14. Doğrulama durumu

`node prototype/balance-model/sim.ts checks` (2026-12-07, son çalıştırma: **ALL CHECKS PASSED**):

| Kontrol | Sonuç |
|---|---|
| Determinizm: aynı bot iki kez → aynı satın alma günlüğü | ✅ |
| Tick bağımsızlığı: 600 sn, 60 Hz / 5 Hz / tek adım → aynı kredi (725,8K) | ✅ |
| Snapshot sağlamlığı: ziyaret edilen her durumda (16 koşu) sonlu, negatif olmayan değerler, `X ≤ D`, gelir > 0 | ✅ |
| Hiçbir üretim alımı geliri %5'ten fazla düşürmüyor (en kötü −%2,96) | ✅ |
| Ekonomik kilitlenme yok: 7 strateji botu + 8 rastgele bot, satın almalar arası ≤ 20 dk (en kötü 15:12, idle bot) | ✅ |
| Bilgi: naif `max-gain` stratejisi (maliyeti yok sayar) 23. dakikada 100.000'lik bir aşamayı beklemeye başlıyor | ⚠️ UI dersi, [BALANCING.md](BALANCING.md) §4 |
| Offline: negatif süre → 0, süre 8 saatle sınırlı | ✅ |
| Bilgi: en kötü altyapı trade-off'u −%44 (termal sınırda SPI L1, kapılardan geçiyor) | ⚠️ Bilinen konu, [BALANCING.md](BALANCING.md) |

**v1.0 notu:** Spec §31'deki satın alma, kayıt, çevrimdışı ve preview testleri artık Vitest'te (`tests/`, 91 test).
Phase 0 kontrollerinin oyun koduna karşılığı `npm run balance -- checks` ([BALANCING.md §0.5](BALANCING.md)).

---

# Tam oyun genişlemeleri (v1.0)

Bütün genişlemeler aynı ilkeye uyar: her kısıt ops/s'ye çevrilir, `X = min(D, kapasiteler)`, kayıp waterfall ile
dağıtılır (§9). Yeni stat'ların başlangıç değerleri nötrdür, bu yüzden Era 1–2 değişmez.

## 15. Çok çekirdek ve çok düğüm (Era 3–5)

```text
nodes = sys.nodes      cores = cpu.cores      P = nodes × cores
D           = nodes × wl.sensors × wl.sampleHz                    her düğümün kendi sensörleri var
parEff      = 1 / (1 + par.sync × (P − 1))                        par.sync başlangıçta 0,05
Cap_cpu(f)  = nodes × cores × (1 − cpu.overheadFrac) / (cycles/f + waits) × U_sched × parEff
Cap_memory  = nodes × (RAM − statik) / R                          RAM düğüm başınadır
bytes/op    = wl.bytesPerOp × (1 + net.overhead × (nodes − 1))    koordinasyon trafiği, net.overhead = 0,1
Cap_comms   = max(UART, SPI, ağ) × link.mult / bytes/op           bütün düğümler tek uplink'i paylaşır
ağ (B/s)    = net.mbps × 10⁶ / 8 × net.eff
```

- **Paralellik bedava değil:** her ek çekirdek ve düğüm koordinasyon maliyeti getirir. 8 düğüm × 4 çekirdekte
  (P = 32) başlangıç değeriyle `parEff = 1/(1 + 0,05 × 31) ≈ %39`. Message Queues, Task Synchronization, CAN Bus,
  Clock Synchronization (PTP), Distributed Load Balancing ve Heterogeneous Scheduler `par.sync`'i düşürür. Kartın CPU satırında ve teşhis notunda "parallel efficiency" gösterilir.
- **Ağ ölçeklenmez:** düğüm eklemek talebi doğrusal artırır, ama uplink paylaşılır ve her düğüm koordinasyon baytı
  ekler. Bu yüzden Era 4'te haberleşme (CAN, Industrial Ethernet, offloading) yeniden darboğaz olur.
- **Güç ve ısı:** güç bütçesi bütün sistem içindir (`pwr.sharedmW` + düğüm × düğüm gücü). Termal sınır düğüm başınadır:
  her kartın kendi soğutması var, `fThermal` tek düğümün gücünden çözülür.
- **Additional Controller Node** Era 4'ün anahtarıdır: ilk seviye `sys.era = 4` yapar, her seviye bir düğüm ve
  `rel.faultBase` +0,004 ekler (§18).

## 16. Bellek bant genişliği (Era 5–6)

```text
traffic  = wl.memTraffic × mem.trafficMult          işlem başına ana bellekten geçen bayt
Cap_membw = nodes × mem.bwMBps × 10⁶ / traffic      (traffic = 0 ise ∞)
```

Ağır işleme aşamaları (Real-time Control Loop, sinyal zincirleri, sinir ağları) `wl.memTraffic` ekler. İlk trafik
Era 3'te gelir ama bant genişliği bol kalır. Kaynak Era 5'te bağlamaya başlar.
Çözümler: DDR Memory ve HBM Stacked Memory (`mem.bwMBps` ↑); Instruction & Data Cache, Multi-level Cache,
Zero-copy Processing, Memory Compression ve INT8 Quantization (`mem.trafficMult` ↓); Model Pruning (`wl.nnMacs` ↓). Era 5–6'nın baskın darboğazı budur ([BALANCING.md §0.3](BALANCING.md)).

## 17. Hızlandırıcılar (Era 5–6)

Workload'un iki yeni bileşeni var: DSP sınıfı iş (`wl.dspCycles`, CPU eşdeğeri döngü) ve sinir ağı çıkarımı
(`wl.nnMacs`, multiply-accumulate sayısı).

```text
hızlandırıcı yoksa: CPU döngüsü += wl.dspCycles × cpu.dspMult + wl.nnMacs × cpu.cyclesPerMac (başlangıç 4)
DSP varsa:          bu iş CPU'dan çıkar, Cap_dsp = nodes × acc.dspRate / wl.dspCycles
NPU varsa:          Cap_npu = nodes × acc.npuMacs / wl.nnMacs
Cap_accel = min(Cap_dsp, Cap_npu)
hızlandırıcı gücü = acc.*mW × (g + (1 − g) × kullanım)      g = pwr.accelGating (1 = gating yok, 0,3 = Power Gating)
```

Hızlandırıcıyı satın almak CPU'yu rahatlatır ama yeni bir kaynak açar. DSP Instruction Extension gibi ara adımlar
(`cpu.dspMult`, `cpu.cyclesPerMac` ↓) işi CPU'da ucuzlatır. FPGA, DSP kapasitesini artırır. NPU ve ölçekleme
seviyeleri `acc.npuMacs`'ı büyütür. Power Gating boşta duran hızlandırıcının gücünü kısar, termal bütçeye yer açar.

## 18. Güvenilirlik (Era 3+)

```text
missRate  = min(0,5; rel.deadlineBase × rel.deadlineMult × max(0, wl.tasks − 2) × cpuPressure²)
faultRate = min(0,5; rel.faultBase × rel.faultMult × √nodes)
reliability = (1 − missRate) × (1 − faultRate) × (1 − extraLoss)
successful  = throughput × reliability
income      = successful × valuePerOp × (1 − outage)
```

- **Deadline miss:** gerçek zamanlı iş yükü (Real-time Control Loop seviyeleri `rel.deadlineBase` ekler) CPU
  baskısının karesiyle kaçırılan son tarih üretir. Fazla görev ve dolu CPU kötüleştirir. Message Queues, Clock
  Synchronization (PTP) ve Heterogeneous Scheduler `rel.deadlineMult`'u düşürür. Yani CPU'yu %100'e kadar doldurmak
  artık bedava değil: Era 3'te "headroom bırakmak" bir karar hâline gelir.
- **Fault:** External SDRAM ve her ek düğüm bit flip, bozuk çerçeve ve reset ihtimali ekler (`rel.faultBase`).
  CRC Error Detection, Fault Recovery, ECC Memory, Redundant Controller, Fault-tolerant Firmware, Memory Management
  Unit ve Self-healing Firmware `rel.faultMult`'u düşürür.
- **Kayıp ayrımı:** snapshot `lossDeadlineOps` ve `lossFaultOps` değerlerini ayrı verir. Kaynak panelinde
  "Reliability" satırı Era 3'te açılır.
- `cpuPressure = min(1, throughput / Cap_cpu(f_eff))`. Waterfall kapasite kayıplarını, güvenilirlik ise tamamlanan
  işlemlerin başarısızlığını anlatır. İkisi toplanmaz, sırayla uygulanır.

## 19. Olaylar, perk'ler ve ekstra modifier'lar

Stat pipeline'ı (§2) yükseltmelerden sonra iki ek modifier listesi alır:

| Kaynak | Modifier'lar | Ne zaman |
|---|---|---|
| Prestij perk'leri | `econ.incomeMult`, `econ.costMult`, `wl.computeCycles`, `mcu.nJPerCycle`, `rnd.speed`, `rel.offlineEff`… | Her zaman |
| Aktif sistem olayları | `rel.extraLoss` (Buffer Overflow, Data Corruption), `link.mult` (Bus Congestion), `th.rth` (Thermal Hotspot), `econ.outage` (Watchdog Reset)… | Olay sürdüğü sürece, yalnızca çevrimiçi |

- Olaylar **geçicidir** ve **yalnızca mümkün olduğunda** çıkar. Her olayın tehlike fonksiyonu snapshot'a bakar
  (ör. Buffer Overflow yalnızca RAM bağlayıcıyken, Bus Congestion yalnızca bus %95'ten doluyken). 30 oyun saniyesinde
  bir tohumlu RNG ile zar atılır, en fazla 2 olay aynı anda sürer. Ayrıntı: [CONTENT.md](CONTENT.md#sistem-olayları).
- Çevrimdışı hesap **olaysız snapshot** (`baselineSnapshot`) kullanır ve `rel.offlineEff` ile çarpar (en fazla 1).
- What-if preview aktif olayları hesaba katar: önizleme ile gerçek alım aynı sonucu verir (test edilir).

## 20. Çağ geçişleri ve oyunun sonu

`sys.era` bir stat'tır. Her çağın anahtar yükseltmesi onu ayarlar: 32-bit MCU Upgrade (2), RTOS (3), Additional
Controller Node (4), High-performance SoC (5), Neural Processing Unit (6). Çağlar ekleyicidir: sıfırlama yok, eskiyen yükseltmeler
`retiredBy` ile mağazadan kalkar ama etkileri sürer (D-020). Son yükseltme **Custom ASIC** `sys.complete = 1` yapar:
oyun bu anı kaydeder (`completedAt`), log ve bildirim "System complete" der, nesil penceresi prestiji önerir.

## 21. Son görev: uçuş değerlendirmesi

Son görevin sondası aynı `computeStats` + `evaluate` hattından geçer, yalnızca seviye kümesi ve katalog farklıdır
(ayrıntı: [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md) §11):

```text
flightStats = computeStats(BASE, [...CATALOGUE, space_env, ...MISSION_UPGRADES], flightLevels, perks + koşullar + olaylar)
stormFault  = rel.stormFault × env.flux × env.shield × rel.stormMult
faultRate   = min(0,5; (rel.faultBase + stormFault) × rel.faultMult × √nodes)
linkBps     = max(uart, spi, net, link.dsMBps × 10⁶) × link.mult
```

- `space_env` beslemeyi 45 W'a indirir, ortamı −20 °C yapar, termal direnci ×2,5 artırır ve yerin bağlantılarını
  derin uzay bağlantısıyla değiştirir.
- Koşullar her tam fırtına saniyesinde sabittir: `env.flux` (akı × storm scale), ortam sıcaklığı eklentisi (güvenli
  konumda +90 °C), `link.mult` (mesafe, ×1 → ×0,6), yanan düğümler (`sys.nodes` −k), reboot ve Safe Mode
  (`econ.outage`), aktif uçuş olaylarının modifier'ları.
- Bilim hızı = başarılı ops/s × downlink payı; karartmada SSR taşan veriyi biriktirir (`SSR_DRAIN` oranında boşaltır).
  Not referansı S₀ aynı adımda aynı mesafede fırtınasız entegre edilir.
- Yerde `env.flux = 0`, `link.dsMBps = 0`: yer sonuçları değişmez (golden testler).
- Görev hiçbir zaman çevrimdışı entegre edilmez. `advance` görev sınırlarına (tam saniyeler, olay yaşları, uplink
  varışları, reboot sonu, Integrity 0, SSR boşalması, faz sonları) tam olarak adım atar; sonuç zamanın bölünmesinden
  bağımsızdır (`tests/mission.test.ts`).
