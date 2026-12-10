# Firmware Architect: Final Mission "Carrington" (tasarım)

> **Sürüm:** 1.1 · **Tarih:** 2026-12-09 · **Durum:** uygulandı (kararlar: DECISIONS.md D-048…D-056, D-058, D-060, D-061)
> **Kapsam:** Oyun sonu genişlemesi (DLC tarzı): Custom ASIC'ten sonra açılan görev, hazırlık, fırlatma, final boss
> (güneş fırtınası), final ekranı ve ödüller.
> **Sayılar kalibre edildi** (`npm run balance:mission`, §13). Kesin değerlerin kaynağı `src/core/content/mission.ts`,
> üretilmiş özeti [CONTENT.md](CONTENT.md) "Era 7". Oyun sonu referansı `tests/fixtures/complete-save.json`
> (greedy-noclick, 7:41'de tamamlanmış sistem): gelir 26,1T/sn, 8 düğüm, 16 çekirdek, darboğaz yok.

---

## 0. Tek paragrafta

Oyuncu altı çağ boyunca tek bir sistemi büyüttü ve sonunda kendi ASIC'ini yaptı. Bir uzay ajansı bu ASIC'i bir derin
uzay sondasında uçurmak istiyor. Oyuncu sondanın **uçuş konfigürasyonunu** seçer: sınırlı RTG gücüne sığacak,
radyasyona dayanacak ve Dünya'ya yeterince veri gönderecek bir sistem. Fırlatmadan sonra **donanım donar**, yalnızca
firmware güncellemesi (OTA) yapılabilir. Yolculuğun ortasında 1859 Carrington olayı sınıfında bir güneş fırtınası
gelir. 12 dakika boyunca dört dalga, sistemin her kaynağını aynı anda zorlar. Elle yapılan müdahaleler ışık
gecikmesiyle ulaşır, otomasyon ise anında çalışır. Sonda fırtınayı atlatırsa heliopause'a doğru yoluna devam eder
ve oyun gerçek bir finalle biter: *"Your firmware is still running."*

**Ana fikir:** Bütün oyun büyümekti, final ise **ayakta kalmak**. Oyuncunun altı çağda aldığı güvenilirlik ve
otomasyon kararları ilk kez hepsi birlikte sınanır.

---

## 1. Tasarım hedefleri ve kısıtlar

| # | Hedef | Bu tasarımda nasıl |
|---|---|---|
| 1 | Konseptten çıkmamak | Uzay, gömülü sistemlerin gerçek uç noktası: radyasyon (SEE), sınırlı güç, sonradan değişmeyen donanım, ışık gecikmesi. Fantastik bir düşman yok. |
| 2 | Altı çağın yatırımını ödüllendirmek | Fırtına mevcut stat'ları kullanıyor: `rel.faultMult`, watchdog süreleri, `auto.faultRecovery`, güç/termal clock tavanları. CRC, ECC, Redundant Controller, Self-healing ve Automatic Fault Recovery doğrudan işe yarıyor (§7). |
| 3 | Mevcut ilkeleri bozmamak (`events.ts` başlığı) | Fırtına olayları da yalnızca **mümkün olduğunda** çıkar, her biri onu önleyen kararı söyler, geçicidir ve elle ya da otomatik çözülür. |
| 4 | Kalıcı kayıp yok, kilitlenme yok (spec §31) | Kaybetmek "Safe Mode" demek: dalganın başına dönülür. Görev içindeki hasar görev bitince silinir. Yanlış donanım seçimi yedek sondayla ("Build a spare probe") düzeltilebilir (§8). |
| 5 | Çevrimdışı ceza yok | Fırtına yalnızca oyun açıkken ilerler. Sekme gizlenince donar (D-029 ile uyumlu). |
| 6 | Deterministik ve test edilebilir | Fırtına `events.seed` ile tohumlanır. Aynı kayıt ve aynı girdiler aynı sonucu verir. Botlar headless çalıştırabilir. |
| 7 | Tekrar oynanabilirlik | Her prestij neslinde fırtına güçlenir (Solar Cycle), kalıcı bir ödül perk'i birikir (§10). |
| 8 | Makul kapsam | Yeni motor yok: aynı stat pipeline'ı ikinci bir seviye kümesiyle (uçuş seviyeleri) çalıştırılır. |

---

## 2. Yerleşim

- **Açılma:** `sys.complete = 1` olduğu anda (Custom ASIC). Teklif oyuncunun önüne bir **pencere** olarak gelir
  (nesil başına bir kez, ekranda başka pencere yokken; `discovered` içindeki `mission_offer` anahtarı). "Not now" ile
  kapatılırsa Görev sekmesi açık kalır ve teklif orada bekler (D-058).
- **Çağ:** Üst bardaki çağ çipine **Era 7: Deep Space** eklenir. Bu çağ diğerleri gibi `sys.era`'yı değiştirmez:
  yer sistemi Era 6'da kalır, Era 7 yalnızca sondayı kapsar.
- **İsteğe bağlı:** Prestij görev olmadan da yapılabilir. Görev her nesilde bir kez oynanır.
- **Yer sistemi çalışmaya devam eder.** Görev boyunca yer sistemi kredi kazanmayı sürdürür. Bu kredi görev
  yükseltmelerini ve fırlatma sonrası OTA yamalarını öder. Sonda kredi değil **bilim verisi** üretir: Dünya'ya ulaşan
  başarılı işlemler (ayrı sayaç, nota girer).

---

## 3. Akış

```text
 Custom ASIC ─▶ [Teklif] ─▶ [Hazırlık] ─▶ Launch ─▶ [Cruise] ─▶ [Fırtına: 4 dalga] ─▶ [Final ekranı] ─▶ Prestij önerisi
                              ▲   (donanım + firmware)  (donanım donar)     │   │
                              │                                             │   └─ Integrity 0 ─▶ [Safe Mode] ─▶ dalganın başı
                              └──────────── Spare Flight Unit ◀─────────────┘
```

| Faz | Süre (×1) | Oyuncu ne yapıyor |
|---|---|---|
| Teklif | anlık | Pencerede görev brifingini okur, "Accept the mission" der. |
| Hazırlık | 30–45 dk (hedef) | Görev araştırmaları, görev yükseltmeleri, uçuş konfigürasyonu. Normal hız seçimi geçerli. |
| Launch + Cruise | ~3 dk | Kısa sahne: fırlatma, sistem kontrolü, mesafe ve ışık gecikmesi artmaya başlar. İlk "uzay" snapshot'ı ve bilim verisi akışı. |
| Fırtına | 12 dk (×1'e kilitli, §12.4) | Boss. |
| Final | 1–2 dk | Final ekranı, özet, ödüller. |

---

## 4. Hazırlık

### 4.1 Uçuş konfigürasyonu

Sonda, yer sisteminin bir kopyası, ama **küçültülebilir**. Oyuncu ölçeklenebilir yükseltmelerin uçuş seviyesini yer
seviyesinin altına indirebilir. Uçuş seviyesi yer seviyesini hiçbir zaman geçemez.

| Ayar | Yükseltme | Aralık | Ne değişir |
|---|---|---|---|
| Controller nodes | `node_expansion` | 0…yer seviyesi (1–8 düğüm) | En büyük güç kalemi (~12 W/düğüm). Fault oranı `√nodes` ile büyür. |
| Cores | `multi_core` | 0…2 | CPU kapasitesi ve güç |
| DSP / FPGA / NPU | `dsp_coprocessor`, `fpga_fabric`, `npu_scaling` | 0…yer seviyesi | Hızlandırıcı kapasitesi ve güç |
| Sensors | `sensor_expansion` | 0…yer seviyesi | Talep, güç |

Kurallar:
- Başka bir uçuş yükseltmesinin koşulu olan seviye düşürülemez (ör. Redundant Controller varken `node_expansion` ≥ 1).
  Arayüz bunu kurulum kapıları gibi kilitli gösterir.
- Panel bir **sonda özeti** gösterir: sakin uzayda gönderilen bilim verisi ve görev hedefi, güç ve RTG payı, saat,
  fırtına zirvesinde hata oranı, radyasyon maruziyeti (çok düşük…çok yüksek) ve güvenli konumdaki sıcaklık (§11.3).
  Her görev yükseltmesi kartı bir sonraki seviyenin bilim, zirve hata oranı ve RTG payı üzerindeki etkisini gösterir.
- **Görev şartı (launch gate):** sakin uzayda başarılı throughput ≥ yer sisteminin başarılı throughput'unun %20'si.
  Amaç, "tek düğümlü minik sonda" ile fırtınayı bedavaya geçmeyi engellemek. Temel X-band bağlantı (10 MB/s) bu
  şartı karşılamaz: Deep Space Communications araştırması fiilen zorunludur.

### 4.2 Görev araştırmaları

| Araştırma | Maliyet | Süre | Koşul | Açar |
|---|--:|--:|---|---|
| Radiation Effects Engineering (`r_radiation`) | 4 Qa | 8 dk | Custom ASIC | Rad-hard Process, TMR, Radiation Shielding, Latch-up Protection |
| Deep Space Communications (`r_deep_space_comms`) | 3 Qa | 6 dk | Custom ASIC | Deep Space Link, Onboard Compression, Solid-state Recorder |
| Spacecraft Autonomy (`r_fdir`) | 6 Qa | 10 dk | Custom ASIC, Automatic Fault Recovery araştırması, Self-healing Firmware | FDIR, Memory Scrubbing |

### 4.3 Görev yükseltmeleri (Era 7, `MISSION_UPGRADES`)

Bunlar **yalnızca sondanın** stat'larını değiştirir, yer ekonomisine dokunmaz. `firmware: true` olanlar fırlatmadan
sonra da OTA ile alınabilir (§5.2).

| Yükseltme | Seviye | Maliyet | Etki | Trade-off |
|---|:-:|--:|---|---|
| **RTG Power Source** (`rtg`) | 3 | 2 / 5 / 12 Qa | Uçuş güç bütçesi 45 W → 70 / 100 / 130 W | Yalnızca pahalı |
| **Radiation-hardened Process** (`rad_hard_process`) | 1 | 8 Qa | `rel.stormMult` ×0,35, `rel.latchMult` ×0,3 | `mcu.nJPerCycle` ×1,4, `mcu.baseClockMHz` ×0,75: rad-hard çipler yavaş ve aç |
| **Triple Modular Redundancy** (`tmr`) | 2 | 4 / 10 Qa | L1 Selective: `rel.stormMult` ×0,5 · L2 Full: toplam ×0,25 | L1 `wl.computeCycles` ×1,4 · L2 toplam ×2,2 ve `pwr.boardmW` ×1,3 |
| **Radiation Shielding** (`radiation_shielding`) | 3 | 1,5 / 3 / 6 Qa | `env.shield` ×0,8 / seviye (akı maruziyeti) | `th.rth` ×1,08 / seviye: kalkan ısıyı da tutar |
| **Latch-up Protection** (`latchup_protection`) | 1 | 2,5 Qa | SEL olayları 2 sn'de kendiliğinden power-cycle olur, gecikme yok | `pwr.boardmW` ×1,03 |
| **Memory Scrubbing** (`memory_scrubbing`), fw | 1 | 2 Qa | SEU tehlikesi ×0,4 | `mem.trafficMult` ×1,1 |
| **Deep Space Link** (`deep_space_link`) | 3 | 2,5 / 6 / 15 Qa | Downlink 10 MB/s (X-band) → 40 (Ka-band HGA) / 100 (high-power Ka) / 250 MB/s (optik) | Yalnızca pahalı |
| **Onboard Compression** (`onboard_compression`), fw | 1 | 3 Qa | `wl.bytesPerOp` ×0,3 | `wl.computeCycles` ×1,08 |
| **Solid-state Recorder** (`ssr`) | 1 | 2,5 Qa | Downlink'in taşıyamadığı veri kaybolmaz, saklanır, link boşalınca gönderilir; fırtına bitince kalanı da gönderir | 1 W |
| **FDIR** (`fdir`), fw, automation | 1 | 12 Qa | Her fırtına olayı 2 sn sonra sondanın kendisi tarafından düzeltilir, ışık gecikmesi yok. SEFI kesintisi −%50 | Pahalı, araştırma zinciri uzun |

Ölçülen (§13): makul set (`prepared`: iki araştırma, RTG, latch-up, TMR L1, Ka-band, compression, SSR) 21,5 Qa ve
18 dk; otomasyon seti (`hands-off`, FDIR dahil) 26,5 Qa ve 25 dk. Design Reuse perk'i maliyeti düşürür.

**Bilinçli gerilim:** Sertleştirmenin her biçimi güç ya da CPU harcar (rad-hard ×1,4 enerji, Full TMR ×3 döngü).
RTG bütçesi oyun sonu sistemin tamamına yetmez. Oyuncu "kaç düğüm uçurayım, ne kadar sertleştireyim" sorusunu
cevaplamak zorunda kalır. Tek doğru cevap olmamalı: botlarla ölçülecek (§13).

---

## 5. Fırlatma ve OTA

### 5.1 Launch

- "Launch" butonu bir onay ister: *"Hardware is frozen after launch. Only firmware can be updated."*
- Fırlatmadan sonra görev donanımı ve uçuş konfigürasyonu kilitlenir (`m.base` fırlatma anının kopyasıdır). Yer
  sistemi alımları serbesttir ve sondayı etkilemez.
- Auto-buyer'lar uçuş tarafına hiç dokunmaz.

### 5.2 OTA firmware yamaları

- Yalnızca **görev firmware'leri** (Memory Scrubbing, Onboard Compression, FDIR) OTA ile gönderilebilir. Önceki
  çağların firmware'leri sondaya yer seviyesiyle uçar (karar: kapsamı dar tutmak, D-052).
- Krediyle ödenir. Etkisi **ışık gecikmesi + kurulum** sonra başlar: gecikme anlık değerdir (§6.3), kurulum 3 sn
  kesinti (`econ.outage = 1`) getirir, çünkü sonda yeni imajla reboot eder.
- Bu, fırtına sırasında bir yamayı göndermenin bilinçli bir risk olduğu anlamına gelir. Safe Mode'da sonda zaten
  dinlemededir: yamalar anında kurulur, yoldaki yamalar da o anda uygulanır.

### 5.3 Cruise

3 dakikalık kısa bir faz (seçilen hızla oynar). Uzay ortamı devreye girer (§11.1), bilim verisi akmaya başlar, ışık
gecikmesi 1 sn'den 5 sn'ye çıkar. Fırtına bir **Space Weather Alert** dalgasıyla başlar (G5 sınıfı): bu ilk 60 sn'de
akı düşüktür, oyuncu son OTA'larını gönderebilir.

---

## 6. Final boss: Carrington Storm

### 6.1 Zaman çizelgesi (12:00, ×1)

| Zaman | Dalga | Akı `flux(t)` | Ana tehdit | Işık gecikmesi | Neyi sınar |
|---|---|---|---|--:|---|
| 0:00–1:00 | **Alert** | 0 → 0,2 | Uyarı, son OTA fırsatı | 5 sn | — |
| 1:00–4:00 | **1. Proton Storm** | 0,3 → 0,7 | SEU, bellek bit flip'leri, veri bozulması | 5 sn | ECC, CRC, Scrubbing, TMR, Rad-hard |
| 4:00–6:30 | **2. Latch-up Barrage** | 0,6 | SEL: ani akım, güç bütçesi taşar, brownout | 15 sn | Latch-up Protection, RTG marjı, Power Management, Redundant Controller |
| 6:30–8:30 | **3. Safe Attitude** | 0,5 | Sonda cihazları korumak için döner: radyatör güneşe bakar (`th.ambientC` +90 °C), anten Dünya'dan kayar (downlink ×0,3) | 25 sn | Soğutma, DVFS, Autonomous Optimization, SSR |
| 8:30–11:00 | **4. CME Shock Front** | 1,0 (zirve) | Hepsi birden, artı SEFI (sistem kilitlenir) ve her dakikanın 20.–40. saniyesinde radyo karartması | 40 sn | Watchdog, Fault Recovery, FDIR, Automatic Fault Recovery, SSR |
| 11:00–12:00 | **Recovery** | 1,0 → 0 | Akı söner, integrity toparlanır, birikmiş veri gönderilir | 40 sn | — |

Dalga sırası her kaynağı **tek tek** öne çıkarır, son dalga hepsini birleştirir: CPU (TMR yükü), bellek (karartmada
buffer), haberleşme (downlink), güç (SEL), ısı (attitude), güvenilirlik (SEE). Altı darboğaz türünün altısı da sahnede.

### 6.2 Fırtına olayları

`FlightEventDef`, mevcut `EventDef`'i üç alanla genişletir: `damage` (integrity/sn), `waves` (çıkabildiği evreler) ve
`burns` (yalnızca SEL). Fırtınada zar **10 sn'de bir** atılır (yerde 30), en fazla **3** olay aynı anda sürer (yerde 2).
Tehlikeler oyun dakikası başına beklenen olay sayısıdır. Yer olayları sondada da kendi koşullarıyla çıkar.

| Olay | Tehlike `h` | Süre | Modifier | Hasar/sn | Elle düzeltme | Önleyen |
|---|---|--:|---|--:|---|---|
| **Single Event Upset** (`seu`), evre 1–5 | `36 × E × rel.scrub` | 40 sn | `rel.extraLoss` +0,08 | 0,4 | Re-sync state | ECC, CRC, Scrubbing, TMR, Rad-hard, Shielding |
| **Single Event Latch-up** (`sel`), evre 2–5 | `0,4 × flux × env.shield × rel.latchMult × √nodes` | 30 sn* | `pwr.sharedmW` +6 W, `rel.extraLoss` +0,05 | 1,0 | Power-cycle node | Latch-up Protection (2 sn'de kendisi çözer), Rad-hard, RTG payı |
| **Single Event Functional Interrupt** (`sefi`), yalnız evre 4 | `24 × E` | 30 sn; Watchdog 8, Fault Recovery 3; FDIR ×0,5 | `econ.outage` = 1 | 1,5 | Hard reset | Watchdog Timer, Fault Recovery, FDIR |
| Yer olayları (Buffer Overflow, Bus Congestion, Thermal Hotspot, Brownout, Memory Leak, Deadlock, Task Starvation, Data Corruption) | yerdeki kendi koşulları | yerdeki | yerdeki | 0,3–1,0 | yerdeki | yerdeki |

Radyo karartması bir olay değil, evre 4'ün koşuludur (downlink 0; SSR veriyi saklar).

#### Kesin çarpmalar (set piece, D-058)

Zar tamamen sertleştirmeye bağlı olsaydı her şeyi alan oyuncu 12 dakikada **sıfır olay** görüyordu (maruziyet 0,0008;
en sertleştirilmiş bot 0,024). Bu yüzden fırtınanın üç sabit anı vardır. Bunlar sonda neyden yapılmış olursa olsun
gelir; sertleştirme önleyemez, yalnızca otomasyon (Latch-up Protection, Automatic Fault Recovery, FDIR) Dünya'nın
araya girmesine gerek bırakmaz. Olay sınırı (3) bunlara uygulanmaz, aynı olay zaten sürüyorsa yenisi eklenmez.

| Fırtına saniyesi | Evre | Çarpma | Olay |
|--:|---|---|---|
| 100 | Proton Storm | Proton burst | SEU |
| 270 | Latch-up Barrage | Heavy-ion strike | SEL |
| 580 | CME Shock Front | Şok cephesi sondaya çarpar (sahnedeki cephe sondaya ulaştığı an) | SEU |

SEFI hiçbir zaman kesin çarpma değildir: "Zero Downtime" başarımı ulaşılabilir kalır. CME için SEU + Data Corruption
denendi; 12 tohumda hazırlıksız bot bir koşuyu bitiremedi ve `prepared` ile `slow-hands` safe mode'a düştü, bu yüzden
tek olaya inildi. Safe Mode'dan dönüşte evre baştan oynandığı için o evrenin çarpması da yeniden gelir.

#### Parçacık çarpmaları ve koruma katmanları

Çarpmalar **sayılır, zarla atılmaz** (deterministik ve zaman bölünmesinden bağımsız):

```text
çarpma/sn = HIT_RATE (2) × flux × √nodes
kalkan    = 1 − env.shield
sertleştirme (rad-hard, TMR) = env.shield × (1 − rel.stormMult)
hata düzeltme (ECC, CRC, MMU, self-healing, scrubbing) = env.shield × rel.stormMult × (1 − rel.faultMult × rel.scrub)
mantığa ulaşan = env.shield × rel.stormMult × rel.faultMult × rel.scrub
```

Sayaçlar (`m.hits`, `m.autoFixed`, `m.cmdFixed`) simülasyonu değiştirmez, yalnızca oyuncuya yatırımın ne işe
yaradığını gösterir: tam korumalı sonda bir fırtınada ~2.400 çarpmanın %99,98'ini durdurur, sahnede her katman kendi
renginde parlar (kalkan mavi halka, sertleştirme yeşil, hata düzeltme mor, ulaşan beyaz/kırmızı kıvılcım).

`E = flux × env.shield × rel.stormMult × rel.faultMult × √nodes` sondanın **radyasyon maruziyetidir**. Önceki çağlardan
gelen `rel.faultMult` (CRC, ECC, MMU, Fault-tolerant Firmware, Redundant Controller, Self-healing) burada doğrudan sayılır.

\* **SEL'in bedeli:** 30 sn içinde çözülmeyen SEL, bir düğümü **görevin sonuna kadar** yakar (`sys.nodes` −1, integrity
−15). Redundant Controller ilk yanan düğümü karşılar (failover, integrity −5). Hasar yalnızca görev için geçerlidir.

### 6.3 İmza mekaniği: ışık gecikmesi

- Fırtına olay kartındaki "Fix" butonu artık bir **uplink komutu** gönderir. Kart bir geri sayım gösterir:
  *"Command in flight: 12 s"*. Komut, gönderildiği andaki gecikme kadar sonra uygulanır.
- Gecikme dalgayla artar: 5 → 15 → 25 → 40 sn (gerçekte dakikalar ve saatler, oyunda okunabilir olsun diye
  sıkıştırıldı. Ansiklopedi bunu "Game abstraction" notuyla söyler).
- **Sondanın kendi düzeltmeleri gecikmesizdir:** Automatic Fault Recovery (mevcut, 5 sn), Latch-up Protection
  (yalnız SEL, 2 sn), FDIR (her olay, 2 sn). Self-healing Firmware yanmayan olayların sürelerini yarıya indirir.
- Sonuç: 40 sn gecikmeyle elle oynamak dalga 4'te yetişmez. Otomasyon yatırımları, oyun boyunca ilk kez **konfordan
  zorunluluğa** dönüşür (BALANCING §0.6'daki "otomasyonu hiçbir bot almıyor" bulgusuna da cevap).

### 6.4 Mission Integrity

```text
I(0)  = 100
dI/dt = − Σ_aktif damage_e  + (aktif olay yoksa 0,3)            I ∈ [0, 100]
I = 0  ─▶ Safe Mode (§8)
```

### 6.5 Bilim verisi ve not

```text
science rate = başarılı throughput × downlink oranı     (karartmada 0; SSR varsa taşan veri birikir, sonra gönderilir)
S   = fırtına boyunca Dünya'ya ulaşan toplam veri (ops); fırtına bitince SSR'da kalan veri de sayılır
S₀  = aynı sondanın aynı anda, aynı mesafede, fırtınasız döndüreceği veri (her adımda birlikte entegre edilir)
R   = min(1, S / S₀)
not = GRADES[max(bilime göre kademe, Safe Mode sayısı)]
```

| Not | Şart |
|:-:|---|
| **S** | R ≥ 0,90 |
| **A** | R ≥ 0,75 |
| **B** | R ≥ 0,55 |
| **C** | Fırtına atlatıldı |

Her Safe Mode notu bir kademe düşürür. Not, konfigürasyonun büyüklüğünü değil **dayanıklılığını** ölçer: ilk
taslaktaki "görev hedefine göre" notlandırma büyük sondalara bedava S veriyordu (oranlar %171–335), bu yüzden
referans aynı sondanın sakin hali yapıldı (D-050). Görev hedefi yalnızca fırlatma kapısıdır.

### 6.6 Fırtına HUD'ı

Fırlatmadan sonra tezgâh **sonda sahnesini** gösterir (`src/render/probe.ts`: yıldızlar, mesafeyle küçülen Güneş,
sonda, parçacık akısı, CME cephesi, downlink ve yoldaki komutlar). "Probe / Ground" düğmesi yer kartına geçirir.
Sahnenin altında bir bant: altı evreyi ve üç kesin çarpmayı gösteren zaman şeridi, evre adı ve kalan süre, Integrity
çubuğu, sakin uzaya göre bilim yüzdesi, ışık gecikmesi, akı, çarpma sayacı ve durdurulan pay, sıradaki evre, karartma
uyarısı ve **aşırı ısınma** uyarısı (termal kısıt saati nominalin %90'ının altına indirince; ayrıca `hot`/`cool` log
kaydı ve toast). "Probe status" paneli uçuş olaylarını gösterir: komut gönderme, uplink geri sayımı, sondanın
kendi onarımına ya da düğümün yanmasına kalan süre. Yer olayları kendi yerinde kalır. Görev sekmesi ayrıntıları ve OTA
yamalarını taşır: yolculukta açık, fırtınada katlanmış "How the storm plays" kutusu, evre listesi (her evrenin neyi
sınadığı ve kesin çarpması) ve koruma katmanları dökümü (final panelinde ve final ekranında da). Kesin çarpma bir
toast ile duyurulur; toast sondadaki otomasyonun onu karşılayıp karşılamadığını söyler. Hazırlık panelinde güvenli
konumda saat kısılıyorsa ısı bedelini açıklayan bir not ve görev kartlarında "güvenli konumda saat" etkisi gösterilir. Constraint Ladder yer sistemini göstermeye devam eder.

---

## 7. Önceki çağların finaldeki rolü

| Çağ | Yükseltme | Finalde ne işe yarıyor |
|:-:|---|---|
| 1 | Watchdog Timer | SEFI kesintisi 30 → 8 sn |
| 1–2 | Protocol Optimization, Event Detection, Aggregation | Düşük `bytesPerOp` → dar downlink'e daha çok veri |
| 2 | Power Management, Dynamic Clock Scaling | SEL ve RTG sınırında clock'u daha az kısar |
| 2–5 | Heat Sink, Active Cooling, Advanced Heat Sink, Liquid Cooling | Dalga 3'te termal tavan |
| 3 | CRC Error Detection, Fault Recovery | `rel.faultMult` (SEU), SEFI kesintisi 8 → 3 sn |
| 4 | ECC Memory, Fault-tolerant Firmware | `rel.faultMult` (SEU) |
| 4 | Redundant Controller | İlk yanan düğümü karşılar |
| 4 | Automatic Fault Recovery | Gecikmesiz 5 sn otomatik düzeltme, FDIR araştırmasının koşulu |
| 5 | Memory Management Unit, Power Gating | `rel.faultMult`, güç marjı |
| 5 | Memory Compression | Karartmada buffer ihtiyacını azaltır |
| 6 | Self-healing Firmware | `rel.faultMult` ×0,3, olay süreleri yarıya, FDIR'in koşulu |
| 6 | Autonomous Optimization | Dalga 3'te voltaj ve clock'u kendisi ayarlar (`th.maxC` +5) |

Hepsi mevcut stat'lar üzerinden çalışır. Bu tablo için özel bir kod yazılmaz, yalnızca dengesi kontrol edilir.

---

## 8. Kaybetmek: Safe Mode ve kilitlenmesizlik

- **Integrity 0 → Safe Mode.** Sonda bilimi durdurur, yalnızca antenini Dünya'ya çevirip bekler. 30 sn'lik bir
  "Recovery" ekranı açılır: oyuncu bu sürede OTA firmware gönderebilir (gecikmesiz, sonda zaten bekliyor).
- Ardından fırtına **o dalganın başından** devam eder (dalga kontrol noktası; oyuncu "Resume now" ile beklemeyi
  kısaltabilir). Integrity 100'e döner. Bilim, SSR ve yanan düğümler dalga başındaki kontrol noktasına döner.
- **Uyarlanır zorluk:** her Safe Mode sonraki denemede fırtınayı %15 zayıflatır (en fazla %45). Arayüz bunu açıkça
  söyler: *"Space weather forecast: the storm is weakening."* Her Safe Mode notu bir kademe düşürür.
- **Yedek sonda:** Yanlış donanım seçimi oyuncuyu kilitlemesin diye, Safe Mode ekranında, görev sekmesinde ve
  cruise boyunca "Build a spare probe" seçeneği vardır. Görev hazırlık fazına döner, satın alınan görev yükseltmeleri korunur, bedeli
  görev yükseltmelerine harcanan kredinin %10'u. Uçuş konfigürasyonu ve donanım yeniden açılır.
- Kalıcı kayıp yok: görev içi hasar (yanan düğümler, integrity) final ekranından ya da yeni sondadan sonra silinir.
  Yer sistemi hiçbir koşulda etkilenmez.

---

## 9. Final ekranı

1. Fırtına söner. Log: *"The storm has passed."* Tam ekran final sahnesi kendiliğinden açılır (görev sekmesindeki
   "Watch the ending" ile tekrar izlenir).
2. **Sahne (canvas, pixel art):** yıldız alanı, sonda (altın MLI, RTG kolu, yüksek kazançlı anten). Sonda yavaşça
   sağa ve aşağı süzülür, Güneş küçülür, heliopause bir ışık perdesi olarak geçer.
3. **Uptime sayacı:** bir gerçek saniye 41 gün: *"Uptime 1 year, 250 days"*. Altında mesafe (AU) ve *"Your firmware
   is still running."*
4. **Yolculuğun özeti:** ulaşılan çağ, toplam işlem, çözülen darboğazlar, atlatılan olaylar, fırtına notu, gönderilen
   bilim, elle gönderilen komut sayısı, sistem zamanı; *"From one sensor on a breadboard… to a probe between the
   stars."* çerçevesiyle.
5. Butonlar: **"Next silicon generation"** (prestij penceresi), **"Keep watching"** (sahne kapanır, tezgâh sondayı
   göstermeye devam eder). "Skip" metinleri hemen gösterir; reduced-motion açıkken hepsi baştan görünür.

Ses: mevcut efektler (era, alert, fix) kullanılır; ayrı bir final parçası yok (D-055).

---

## 10. Ödüller ve tekrar oynanabilirlik

### 10.1 Flight Heritage (kalıcı perk, kazanılır)

- AP ile **satın alınmaz**. Her başarılı görevde 1 seviye verilir (nesil başına en fazla bir kez), en fazla 5.
- Seviye başına: gelir +%10 (çarpımsal) ve `rel.faultMult` ×0,9. Bütün nesillerde geçerli.
- `PerkDef`'e `granted: true` alanı eklenir. Perk penceresinde "Earned in flight" olarak gösterilir.

### 10.2 AP bonusu

Görevin notuna göre bir kerelik Architecture Points (nesil başına bir kez): **S+ 10 · S 8 · A 5 · B 3 · C 2**. Görev Kontrol'de toplanan
her üç yıldız +1 AP ekler (§14). Oyun sonunda
normal kazanç ~26 AP, yani bonus anlamlı ama prestij formülünü ezmiyor.

### 10.3 Solar Cycle: nesiller boyunca güçlenen fırtına

```text
storm scale = 1 + 0,25 × (Flight Heritage seviyesi)      (akı ve tehlikeler bu çarpanla büyür)
```

Prestij döngüsüne somut bir hedef verir (PROGRESS.md: "prestij döngüsü ölçülmedi, hedefsiz"). Heritage 5'te fırtına
2,25× güçtedir.

### 10.4 Başarımlar (10)

| Başarım | Şart |
|---|---|
| First Light | Sondayı fırlat |
| Carrington Survivor | Fırtınayı atlat |
| Autonomous Flight | Fırtınada hiç elle komut göndermeden kazan (mevcut "Hands Off" başarımıyla karışmasın diye adı değişti) |
| Zero Downtime | Fırtınada hiç SEFI kesintisi yaşamadan kazan |
| Rad-hard | S notu al (S+ da sayılır) |
| Lean Machine | Yalnızca temel 45 W RTG ile kazan |
| Solar Maximum | Flight Heritage 5'e ulaş |
| Mission Control | Tek uçuşta bütün Görev Kontrol görevlerinden en az bir yıldız |
| Flight Director | Tek uçuşta 21 yıldız |
| Beyond Flawless | S+ notu al |

### 10.5 Ansiklopedi (8 girdi)

Carrington Event (1859) · Single Event Effects (SEU, SEL, SEFI) · Triple Modular Redundancy · Memory Scrubbing ·
Radioisotope Thermoelectric Generator · Deep Space Network ve ışık gecikmesi · FDIR · Radiation-hardened Design.
Final ekranındaki uptime metni Voyager'a göndermedir. Ansiklopedide bunun için ayrı bir girdi de olabilir.

---

## 11. Simülasyon entegrasyonu

### 11.1 Uzay ortamı (launch'ta uçuş stat'larına eklenen temel modifier'lar)

| Stat | Değer | Not |
|---|---|---|
| `pwr.supplymW` | = 45.000 (RTG ile 70/100/130 K) | Yer sistemindeki 500 W'lık besleme uçmaz |
| `th.ambientC` | = −20 | Radyatif soğutma. Dalga 3'te +90 |
| `th.rth` | ×2,5 | Vakumda konveksiyon yok: ısı yalnızca radyatörle atılır |
| `link.uartBaud`, `link.spiMbps`, `net.mbps` | = 0 | Yerin bağlantıları yerine `link.dsMBps` = 10 (X-band). Mesafeyle düşer: fırtına başında ×1,0, sonunda ×0,6 |
| `env.flux` | fırtına eğrisi × storm scale × uyarlanır zorluk | Yeni stat (yerde 0) |
| `env.shield` | 1 (Shielding ile ×0,8 / seviye) | Yeni stat |
| `rel.stormFault`, `rel.stormMult`, `rel.latchMult`, `rel.scrub` | 0,3 / 1 / 1 / 1 | Yeni stat'lar |

### 11.2 Formül değişikliği

Yalnızca güvenilirlik formülü (SIMULATION_MODEL §18) genişler:

```text
stormFault = rel.stormFault × env.flux × env.shield × rel.stormMult
faultRate  = min(0,5; (rel.faultBase + stormFault) × rel.faultMult × √nodes)
```

Yerde `env.flux = 0` olduğu için mevcut sonuçlar değişmez (golden testler aynen geçiyor).

### 11.3 Fırtına dayanımı önizlemesi

Hazırlık paneli fırtınayı oynatmaz: dalga 4 zirvesinde (flux = 1 × storm scale, olaysız) beklenen `faultRate`
(`flightPeak`), maruziyet `E`'nin beş kademeli adı (eşikler `EXPOSURE_LEVELS`) ve güvenli konumda sıcaklıkla saat
kısıtı (`flightAttitude`). Arkasında aynı `evaluate` çağrısı vardır, ayrı bir model yok.

### 11.4 İki stat seti

```text
groundStats = computeStats(BASE, CATALOGUE, levels)                                         // değişmez
flightStats = computeStats(BASE, [...CATALOGUE, SPACE_ENV, ...MISSION_UPGRADES], flightLevels, perks + koşullar + olaylar)
```

`flightLevels` = yer seviyeleri (konfigürasyonla kısılmış; fırlatmadan sonra donmuş kopya) + `space_env` + görev
yükseltmeleri. Aynı `evaluate` fonksiyonu iki snapshot üretir; uçuş snapshot'ları anahtarlı bir önbellekte tutulur.

---

## 12. Teknik tasarım

### 12.1 Durum ve kayıt

```ts
interface MissionState {
  phase: 'prep' | 'cruise' | 'storm' | 'safe' | 'done';   // teklif = mission === null
  levels: Levels;            // görev yükseltmeleri (yalnızca sonda)
  config: Levels;            // uçuş konfigürasyonu (CONFIGURABLE)
  base: Levels | null;       // fırlatma anında donmuş yer seviyeleri (konfigürasyonla kısılmış)
  clock: number; t: number; stormT: number; wave: number;  // görev saati, faz saati, fırtına saati, evre
  goalRate: number; heritage: number;                       // fırlatmada sabitlenir
  integrity: number; science: number; baseline: number; totalScience: number; stored: number;
  events: ActiveEvent[]; uplink: UplinkCommand[]; otaOutage: number;
  burned: number; failoverUsed: boolean; checkpoint: MissionCheckpoint;
  safeModes: number; manual: number; sefi: number; spent: number; launches: number;
  grade: 'S' | 'A' | 'B' | 'C' | null; ratio: number; endingSeen: boolean;
}
// GameState.mission: MissionState | null; PrestigeState.perks.flight_heritage nesiller boyunca kalır
```

`SAVE_VERSION` = 2. Göç (`MIGRATIONS[1]`) yalnızca `mission: null` ekler. `validateMission` alan alan doğrular:
bilinmeyen kimlikler düşer, sınırlar kırpılır, konfigürasyonsuz fırlatılmış sonda hazırlığa döner, bitmiş sistem
(Custom ASIC) yoksa görev düşer. Prestij `mission`'ı sıfırlar.

### 12.2 Dosyalar

| Dosya | İş |
|---|---|
| `src/core/content/mission.ts` | Sabitler, uzay ortamı, 10 görev yükseltmesi, evreler ve koşullar, fırtına olayları, notlar, AP bonusu, ansiklopedi eşlemesi |
| `src/core/content/research.ts` | 3 görev araştırması (Era 7) |
| `src/core/content/prestige.ts` | `flight_heritage` (`granted: true`) |
| `src/core/content/achievements.ts`, `encyclopedia.ts` | 7 başarım, 8 girdi |
| `src/core/content/base.ts`, `src/core/sim/model.ts` | Yeni stat'lar, `faultRate` genişlemesi, `link.dsMBps` |
| `src/core/game/mission.ts` | Faz makinesi, uçuş değerlendirmesi ve önbelleği, satın alma ve OTA, fırlatma, yedek sonda, Safe Mode, uplink kuyruğu, entegrasyon ve sınırlar, not ve ödüller |
| `src/core/game/advance.ts` | Görev adımı ve sınırları; `tick` fırtınada ×1 kullanır; çevrimdışı görev atlanır |
| `src/core/game/save.ts`, `state.ts` | Sürüm 2, göç, doğrulama, yeni log mesajları |
| `src/ui/MissionPanel.tsx` | Görev sekmesi: teklif, hazırlık (sonda özeti, konfigürasyon, görev yükseltmeleri, fırlatma), uçuş (durum, OTA, yedek sonda), sonuç |
| `src/ui/Bench.tsx` | Sonda sahnesi, fırtına bandı, Safe Mode katmanı, "Probe status" paneli |
| `src/ui/Overlays.tsx` | Final ekranı |
| `src/ui/Modals.tsx`, `TopBar.tsx`, `StorePanel.tsx`, `App.tsx` | Fırlatma ve yedek sonda onayı, kazanılan perk, hız kilidi, Görev sekmesi, mobil uyarı |
| `src/render/probe.ts` | Sonda sahnesi ve final kipi |
| `src/app/actions.ts`, `feedback.ts` | Görev eylemleri; evre bildirimleri, sesler, final ekranını açma |
| `src/i18n/*` | EN/TR metinler (`mission` bölümü), `mission-tr.ts`, `content-tr.ts`, `ency-tr.ts`, log çizimi |
| `tools/balance/mission.ts` | Görev botları, kontroller, fixture üretimi, iz |
| `tests/mission.test.ts`, `tests/fixtures/complete-save.json` | Görev testleri ve tamamlanmış sistem kaydı |

### 12.3 Deterministiklik

Fırtına zarları `events.seed` RNG'sinden çekilir. Uplink kuyruğu görev saatine bağlıdır. Aynı kayıt + aynı komut
dizisi aynı integrity ve aynı `S` değerini verir; zamanın nasıl bölündüğü sonucu değiştirmez (`tests/mission.test.ts`).

### 12.4 Hız ve sekme

- Fırtına (12 dk) hız seçiminden bağımsız olarak **×1'de** oynar: boss bir tepki sahnesidir, ×10'da 72 sn'ye inmemeli.
  Hazırlık ve cruise normal hızdadır.
- Sekme gizlenince döngü zaten durur (D-029). Görev çevrimdışı ilerlemeye dahil edilmez, fırtına olduğu yerde donar
  ve dönüşte kaldığı yerden devam eder.

---

## 13. Denge hedefleri ve doğrulama

### 13.1 Görev botları (`tools/balance/mission.ts`, `npm run balance:mission`)

Botlar aynı tamamlanmış sistemden (fixture) başlar, gerçek kredi ve araştırma süresiyle hazırlanır, sondayı
yapılandırır, fırlatır ve fırtınayı ×1'de uçar. "Tepki", oyuncunun bir olayı fark edip komut göndermesine kadar geçen
süredir; komut yine ışık gecikmesini bekler.

| Bot | Davranış |
|---|---|
| `prepared` | İki araştırma, RTG, latch-up, TMR L1, Ka-band, compression, SSR; hedefi %25 payla karşılayan en az düğüm; 10 sn tepki |
| `unprepared` | Yalnızca hedefi karşılamak için bağlantı + sıkıştırma, bütün düğümler, 10 sn tepki |
| `hands-off` | Automatic Fault Recovery, Self-healing, FDIR, latch-up, SSR, scrubbing; hiç elle komut yok |
| `minimal` | Bağlantı + sıkıştırma, hedefi ancak karşılayan düğüm sayısı |
| `hardened` | `prepared` + rad-hard ve kalkan (ısı bedeli) |
| `big-probe` | Bütün düğümler, RTG L3, sertleştirme |
| `slow-hands` | `prepared` gibi ama 25 sn tepki |

### 13.2 Kontroller (`npm run balance:mission -- checks`, `npm run check` içinde)

| Kontrol | Eşik | Sonuç |
|---|---|---|
| Makul setin hazırlık süresi (×1) | ≤ 45 dk | 18:15 |
| `prepared` ilk denemede geçer | not ≥ B | S, Safe Mode yok |
| `unprepared` ilk denemede kaybeder, sonra geçer | Safe Mode 1–3 | 2 Safe Mode, B |
| `hands-off` | not ≥ A | S |
| `minimal` fırtınayı bedavaya geçmez | not < S | B |
| Tek dominant strateji yok | `prepared` ile `hands-off` arasında R farkı ≤ 15 puan | %95 / %99 |
| Her bot bitirir | kilitlenme yok | hepsi |

12 farklı tohumla (elle ölçüm, kesin çarpmalarla): `prepared` ve `hands-off` 12/12 S; `hardened` 12/12 A;
`unprepared` çoğunlukla C, koşu başına ortalama 3,2 Safe Mode; `minimal` B–C; `big-probe` 8 S / 4 A; `slow-hands`
9 S / 3 A. Kesin çarpmalar `prepared`'ın en düşük bütünlüğünü ortalama 53'ten 38'e indirdi. Her şeyi alan sonda:
3 kesin çarpma, hepsi sondada onarılır; güvenli konumda Full TMR ve 3 kat kalkan yüzünden 113 °C'de saat %10'a
kısılır ve not A'da kalır (bilinçli trade-off; artık bant ve hazırlık paneli bunu söylüyor). Ölçülmeyenler: rastgele
botlar ve Heritage 5 fırtınası (§16).

### 13.3 Testler

- `tests/mission.test.ts`: teklif, konfigürasyon sınırları, görev yükseltmesinin yere dokunmaması, fırlatma kapısı,
  donanımın donması, OTA gecikmesi ve reboot, hız kilidi, çevrimdışı donma, komut gecikmesi, zaman bölünmesinden
  bağımsızlık, Safe Mode geri sarması, yedek sonda, not tablosu, ödüller ve prestij.
- `tests/save.test.ts`: v1 kaydı görevsiz yüklenir; bozuk görev onarılır ya da düşer.
- `tests/content.test.ts`, `tests/i18n.test.ts`: görev içeriğinin tutarlılığı, araştırma ağacı, TR kapsamı, log çizimi.
- Yer sistemi değişmedi: `sim-golden` testleri aynen geçiyor.
- E2E (`npm run e2e`): fixture'dan hazırlanmış bir kayıt yüklenir, Görev sekmesi açılır, fırlatılır, sonda sahnesi ve
  fırtına bandı görünür.

---

## 14. Görev Kontrol: evre minigame'leri (D-060)

Uçuşun her evresinde 20–60 saniyelik, isteğe bağlı bir görev. Sonda sahnesinin üstünde oynanır; sahnede yalnızca kısa
teknik etiketler, altında açıklama ve dokunmatik kumandalar bulunur.

| Evre | Görev (EN / TR) | Ne yapılır | Tam donanımlı sondada |
|---|---|---|---|
| Yolculuk | Launch / Fırlatma | Üç kademeyi yakıt bittiği anda ayır, sonra dönmüş takımyıldızı tanı | aynı |
| Uyarı | Batten down / Fırtınaya hazırlık | 5 hazırlıktan 3'ünü seç; her biri sonraki bir görevi kolaylaştırır | FDIR: 4 seçim |
| Proton | Bit hunt / Bit avı | Satır ve sütun parity'sinin kesiştiği hücreyi bul | ECC + scrubbing tekil hataları düzeltir, çift hatalar kalır |
| Latch-up | Breaker board / Sigorta panosu | Gerçek latch-up'ı geçici sıçramadan ayır, doğru hattı kapatıp aç | koruma bariz olanları temizler, sinsi olanlar kalır |
| Güvenli konum | Late steering / Gecikmeli kumanda | Geç ulaşan komutlarla anteni Dünya'da tut, ısınma yayından kaçın | lazer: dar hedef, daha az ısınma |
| CME | Dead reckoning / Kör uçuş | Karartmadan önce program yaz, çalışmasını izle | FDIR: 6 adım, daha çok tehdit |
| Toparlanma | Carrier lock / Sinyal kilidi | Kayan taşıyıcı frekansı alıcıda tut | aynı |

Kurallar:

- **Cezasız.** Geçmek, bırakmak ya da kaybetmek hiçbir şeyi değiştirmez; fırtına eskisi gibi sürer. Evre sürdükçe yeniden
  denenebilir, en iyi sonuç sayılır. Bırakılan oyun kaydedilmez.
- **Ödül.** Görev başına 3, toplam 21 yıldız. Üç yıldız 1 AP (uçuş sonunda ödenir). 18 yıldızla alınan **S notu S+ olur**.
  Fırtınada yeni kazanılan her yıldız Mission Integrity'ye 4 ekler.
- **Gecikmeli kumanda soğutur.** Güvenli konumda alınan her yıldız ortam ısınmasını 15 °C azaltır (90 → 75 / 60 / 45 °C).
  Her şeyi alan sondada iki yıldız kısılmayı bitirir; evrenin başında oynanırsa not A'dan (%85) S'ye (%92–95) çıkar,
  yani S+ her donanımla ulaşılabilir. Yıldızsız sonda için hiçbir şey değişmez.
- **Elle komut sayılmaz:** "Autonomous Flight" başarımı bozulmaz.
- Yükseltmeler görevi silmez, kolay yarısını üstlenip zor yarısını bırakır.
- Oyun sırasında yolculuk ×1'e iner; oyun duraklatılınca ya da bir pencere açılınca minigame de durur. Fırtına durmaz.
- Safe Mode çalışan oyunu keser, yıldızlar kalır; dönüşte evrenin görevi yeniden sunulur. Yeni fırlatmada yıldızlar sıfırlanır.

Dosyalar: `src/core/content/minigames.ts` (tanımlar, eşikler), `src/core/minigames/` (oyunlar: saf, tohumlu, 60 Hz sabit
adım), `src/core/game/control.ts` (görevle bağ), `src/render/minigames.ts` (çizim), `src/ui/Minigame.tsx` (arayüz).
Zorluk: `npm run balance:minigames` ([BALANCING.md](BALANCING.md) §0.10). Deneme: geliştirici modunda "Son görev"
(evreye atlama; *Evreyi geç*, *3 yıldızla geç*, *Görevi bitir*).

### 14.1 Fırlatma sahnesi (D-061)

Fırlatmaya basınca tam ekran bir sahne oynar (~11 sn + ~6 sn). Görüntü tezgâhtaki karttan büyür, sonunda yine
tezgâhtaki sonda görünümüne küçülür:

1. Oyuncunun **kendi kartı** küçülüp sondanın gövdesine girer, altın panel kapanır.
2. Şafakta rampa, geri sayım, ateşleme, kalkış. Gökyüzünde "Roketi sen mi uçuracaksın?" sorusu çıkar: *Kumandayı al*
   Fırlatma minigame'ini başlatır (sahnenin ikinci yarısı minigame'den sonra gelir), *İzle* devam eder. 12 sn cevap
   gelmezse kendiliğinden devam eder.
3. Uzayda kaplama ayrılır, kollar ve anten açılır, Dünya küçülüp mavi noktaya döner, ilk sinyal gider.

Sahne boyunca oyun saati durur (×10 hızda yolculuk kaçmasın). Geç / Esc her an atlar. "Hareketi azalt" açıkken hiç
oynamaz. Dosyalar: `src/render/launch.ts`, `src/render/rocket.ts`, `src/ui/Cinema.tsx`.

### 14.2 Nasıl oynanır? (D-062)

Bir minigame ilk kez açıldığında önce **örnek oynanış** gösterilir: gerçek oyun, sonda sahnesinde kendi kendine ve
doğru biçimde oynanır. Bakılacak yer beyaz çerçeveyle belirir, gerisi kararır; bir el nereye basıldığını gösterir.
Altında oyunun amacı, o an gösterilen adımı yanan üç kısa adım ve bir ipucu yazar. Gösteri (16–21 sn) oyuncu *Anladım,
başla* (Space / Enter) diyene kadar döner; ardından her zamanki 3 saniyelik geri sayım gelir.

- Gösteri ekrandayken oyun saati durur: fırtına ilerlemez, evrenin süresi kaçmaz.
- Cihaz başına bir kez kendiliğinden gelir (`firmware-architect/lessons`); sonra teklif kartındaki ve tekrar çubuğundaki
  *Nasıl oynanır?* ile açılır. 2 yıldızın altında biten oyunun sonuç kartı da ipucunu hatırlatır.
- Gösteri, sondanın donanımına göre değişir (ör. bellek taraması varsa çift bit hatası).

Dosyalar: `src/core/minigames/lesson.ts` (senaryolar: saf, deterministik), `drawLesson` (`src/render/minigames.ts`),
`LessonBar` (`src/ui/Minigame.tsx`), metinler `t.mission.control.lessons`.

---

## 15. Kararlar

Açık kararların hepsi önerilen biçimde kabul edildi ve [DECISIONS.md](DECISIONS.md)'ye işlendi:

| # | Konu | Karar | Kayıt |
|---|---|---|---|
| MD-01 | Fırtınada hız | ×1'e kilit | D-053 |
| MD-02 | Görev sırasında yer ekonomisi | Çalışmaya devam eder | D-049 |
| MD-03 | Kaybedince dönüş noktası | Dalganın başı | D-051 |
| MD-04 | Görev prestij için zorunlu mu | Hayır | D-048 |
| MD-05 | Işık gecikmesinin ölçeği | 5–40 sn | D-053 |
| MD-06 | Uçuş konfigürasyonunun derinliği | 6 ölçeklenebilir yükseltme | D-054 |
| MD-07 | Görev adı | Final Mission: Carrington | D-048 |

Uygulama sırasında verilenler: sakin referansa göre not ve Safe Mode kademe cezası (D-050), OTA kapsamı (D-052),
sunum ve ses (D-055), ödüller ve başarım adı (D-056).

---

## 16. Durum

M1–M5 tamamlandı: çekirdek, denge, arayüz, sanat ve metinler, dokümanlar. Bilinçli olarak yapılmayanlar:

- Rastgele görev botları ve "Heritage 5 fırtınası geçilebilir" kontrolü (§13.2'nin ilk taslağında vardı).
- Görev için yeni ses efektleri ve final müziği (D-055).
- Final ekranında Era 1 kartının küçük resmi (metin çerçevesiyle değiştirildi).
- "Signal reacquired" geri sayımı (fırtına dönüşte doğrudan devam eder).
