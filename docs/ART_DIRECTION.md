# Firmware Architect: UI/UX & Art Direction

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **Kapsam:** G. UI/UX and Art Direction. Ekran yerleşimi, metrikler, mağaza, darboğaz bildirimleri, pixel art yaklaşımı, evrim aşamaları, MVP asset listesi.
> G.1–G.9 Phase 0'da yazıldı ve büyük ölçüde uygulandı. Uygulamadaki farklar ve tam oyunun görsel evrimi:
> **[§G.10](#g10-uygulama-notları-v10)**. Güncel ekranlar: [screenshots/](screenshots/).
> Örnek ekranlardaki gelir, kapasite ve kaynak değerleri simülasyondaki gerçek anlardan alındı ([SIMULATION_MODEL.md §13](SIMULATION_MODEL.md)). Kredi bakiyesi ve toplam işlem sayısı temsilidir.

---

## G.1 Ekran yerleşimi

Spec §16'daki üç sütunlu düzen korunuyor. Sol sütun "ham metrik listesi" yerine **teşhis odaklı** bir sistem
paneli oluyor. Hedef çözünürlük 1280×720, ölçeklenebilir.

### G.1.1 Ana ekran (Era 2, 46:04, termal darboğaz)

```text
┌───────────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◆ 4.21M credits   ▲ 11,152/s   potential 16,670/s   ◕ efficiency 67%   ERA 2 · ADVANCED MCU   Σ 28.4M ops │
├────────────────────────────┬──────────────────────────────────────────┬───────────────────────────┤
│ SYSTEM                     │                                          │ UPGRADES                  │
│                            │                                          │ [Production] [Infrastructure]│
│ CONSTRAINT LADDER   ops/s  │                                          │ ⚡ Fixes bottleneck (2)    │
│ Demand  ███████████ 11,250 │                                          │ ┌───────────────────────┐ │
│ Memory  ██████████▒ 10,327 │            PIXEL-ART BOARD               │ │▣ Heat Sink        ⚡  │ │
│ Power   ██████████▒ 10,167 │            320×180 @ ×2                  │ │ Income 11.2K→13.4K/s │ │
│ CPU     █████████▒▒  9,059 │                                          │ │ 600,000 · pb 4:24    │ │
│ Thermal ███████▒▒▒▒  7,526⛔│   (ısı dalgası MCU üzerinde, paketler     │ │          [INSTALL]   │ │
│ → 7,526 ops × 1.48 = 11.2K/s│    termal sınırda birikiyor)             │ └───────────────────────┘ │
│                            │                                          │ ┌───────────────────────┐ │
│ RESOURCES                  │                                          │ │▣ Clock (PLL) L7       │ │
│ ⛔ Thermal 85°C  ████████▉ │                                          │ │ ⚠ thermal-limited     │ │
│ ◕ CPU   124%*  ████████▉  │                                          │ └───────────────────────┘ │
│ ◕ RAM   109%   ████████▉  │                                          │  … (kategori filtreleri)  │
│ ◔ Power  80%   ███████▏   │──────────────────────────────────────────│  Processing · Firmware ·  │
│ ◔ Bus    88%   ███████▉   │ CPU TIME  ██████████████████▌░░ sched     │  Memory · Comms · Energy ·│
│ ✓ Flash  52%   ████▋      │ 89.1/107.2 MHz (thermal) · load 78%      │  Cooling · Reliability    │
├────────────────────────────┴──────────────────────────────────────────┴───────────────────────────┤
│ ⛔ THERMAL BOTTLENECK — losing 2,271/s. MCU at 85°C, clock throttled 107 → 89 MHz.  [Diagnose ▸]   │
│ 46:04 Bought Clock Speed (PLL) L6 · 45:46 Bought Sensor Fusion · 40:31 Bought Clock Speed (PLL) L5 │
└───────────────────────────────────────────────────────────────────────────────────────────────────┘
 * Kaynak satırları talep oranıdır: CPU 124% = 11,250 / 9,059 ops/s. %100'ü aşan değer, o kaynağın talebi taşıyamadığını
   (darboğaz zincirinde sırada olduğunu) gösterir. Bağlayıcı olan yalnızca Thermal'dir (⛔).
```

### G.1.2 İlk dakika (progressive disclosure)

```text
┌────────────────────────────────────────────────────────────────────────┐
│ ◆ 12 credits     ▲ 1.0/s                                               │
├────────────────────────────────────────────┬───────────────────────────┤
│                                            │ UPGRADES                  │
│        breadboard · MCU · 1 sensor         │ ┌───────────────────────┐ │
│        LED yanıp sönüyor, paketler akıyor  │ │▣ Sensor Expansion  L0 │ │
│                                            │ │ +1 sensor · +1.0/s    │ │
│        [ USER ]  ← tıklanabilir buton      │ │ 10 credits [INSTALL]  │ │
│                                            │ └───────────────────────┘ │
│ CPU ███▏ 14%                               │ ┌ Sampling Rate 15 Hz ─┐ │
└────────────────────────────────────────────┴───────────────────────────┘
```

Sol panel, Potential, Efficiency ve Constraint Ladder ilk CPU darboğazında (~1:30) **animasyonla açılır**.
Kısa bir "What's this?" kartı eşlik eder ([GAME_DESIGN.md §B.7](GAME_DESIGN.md)).

### G.1.3 Dar ekran (Phase 5, responsive)

< 1000 px genişlikte sütunlar sekmelere dönüşür: **[System] [Board] [Upgrades]**. Üst bar ve darboğaz banner'ı
her zaman görünür. Board sekmesinde kart tam genişlik ×2 ölçekte çizilir. Mobil, MVP kabul kriteri değildir
ama layout baştan buna engel olmayacak şekilde kurulur.

---

## G.2 Metrikler

### G.2.1 Üst bar (spec §16.1)

| Metrik | Gösterim | Not |
|---|---|---|
| Total Credits | `◆ 4.21M credits` | Kısa format (K, M, B, T). Ayarlardan bilimsel gösterime geçilebilir. |
| Actual Income | `▲ 11,152/s` | Satın alma sonrası değişimde kısa yeşil/kırmızı flash |
| Potential Income | `potential 16,670/s` | İlk darboğaza kadar gizli |
| Efficiency | `◕ efficiency 67%` | Durum ikonu ve rengiyle |
| Era | `ERA 2 · ADVANCED MCU` | Tıklanınca çağ zaman çizelgesi |
| Total Operations | `Σ 28.4M ops` | Kariyer sayacı |

### G.2.2 Kaynak satırları

| Satır | Değer | Formül | Ne zaman açılır |
|---|---|---|---|
| CPU | `124%` | `D / Cap_cpu` (talep oranı, %100'ü aşabilir) | Başlangıç |
| RAM | `109%` | `RAM_demand / RAM_cap` (talep oranı) | Kullanım > %70 |
| Flash | `52%` | `flashUsed / flashCap` | > %70 veya 5.000 kredi |
| Bus | `88%` | `D × B / linkBps` (talep oranı) | > %70 |
| Power | `80%` | `P / supply` + clock kısılıyorsa "capping clock" etiketi | > %70 |
| Temperature | `85°C` | Steady-state `T` (gösterge 2 sn'de yumuşak geçer, yalnızca görsel) | > 65 °C |
| Reliability (MVP) | `Offline 50%` | Offline verimlilik | Watchdog görünür olunca |

CPU, RAM ve Bus satırları **talep oranıdır**: bütün talep karşılansaydı kaynağın ne kadar dolu olacağını gösterir.
Böylece "darboğaz zincirinde sırada ne var?" sorusu da cevaplanır. Gerçek anlık kullanım (throughput'a göre)
tooltip'te gösterilir. Power, Temperature ve Flash gerçek değerlerdir.

**Durum dili** (spec §16.3: renk tek başına bilgi taşımaz):

| Durum | Koşul | Renk | İkon | Etiket | Çubuk deseni |
|---|---|---|---|---|---|
| Healthy | < %70 | yeşil `#3DDC84` | ✓ | OK | düz |
| Approaching | %70–90 | sarı `#F2C94C` | ◔ | Near limit | düz |
| Potential bottleneck | ≥ %90 | turuncu `#F2994A` | ◕ | Next bottleneck | çapraz tarama |
| Active bottleneck | binding | kırmızı `#EB5757` | ⛔ | BOTTLENECK −X/s | yoğun tarama + yavaş nabız |

### G.2.3 Constraint Ladder (waterfall)

Oyunun imza bileşeni. Talepten throughput'a kadar her kısıt bir basamaktır. Kırmızı kuyruk o kaynağın kaybıdır.
"Bunu çözersem ne kazanırım?" sorusunu tek bakışta cevaplar.

```text
CONSTRAINT LADDER                                ops/s       lost
Demand      ████████████████████████████████    11,250
Memory      █████████████████████████████▒▒▒    10,327     −1,368/s
Power       █████████████████████████████▒       10,167       −237/s
CPU         ██████████████████████████▒▒▒          9,059     −1,642/s
Thermal ⛔  █████████████████████▒▒▒▒▒             7,526     −2,271/s   ← fix this first
Throughput  █████████████████████                  7,526  →  11,152 credits/s (67%)
```

Basamağın üzerine gelmek o kaynağın teşhis panelini açar. Darboğaz yokken ladder tek satıra iner:
`Demand-limited — add workload (Production)`.

### G.2.4 CPU zaman çubuğu

```text
CPU TIME PER SAMPLE (8 MHz, blocking super loop)
[██▌▏░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░]
 compute 10%  ·  ADC wait 3%  ·  UART wait 87%
```

Era 2'de bölümler: `compute · ISR · copy · scheduling headroom (taralı, kullanılamaz)`.
Bu çubuk, bloklayan I/O'yu ve schedulability'yi **görünür** kılar ve oyunun ilk dersini taşır.

---

## G.3 Geliştirme mağazası

### G.3.1 Kart anatomisi (spec §16.4)

```text
┌────────────────────────────────────────────────────────┐
│ [16px ikon] Interrupt-driven Firmware   FIRMWARE · L0/1 │
│ Let the hardware call you. The CPU stops waiting       │
│ and starts reacting.                                   │
│ ────────────────────────────────────────────────────── │
│ CPU capacity   124 → 1,004 ops/s      ×8.1             │
│ Income         18.6 → 22.5 /s         +3.9 ▲           │
│ Bottleneck     CPU → none ✓                ⚡ Fixes it  │
│ Costs          +2 KB flash · +128 B RAM                │
│ ────────────────────────────────────────────────────── │
│ 8,000 credits · payback 34:12 · ready in 7:10          │
│                                           [ INSTALL ]  │
└────────────────────────────────────────────────────────┘
```

- **Beklenen etkiler** gerçek simülasyondan gelir (preview = gerçek sonuç).
- **Payback** (`maliyet / Δgelir`) ve **ready in** (`(maliyet − kredi) / gelir`) her kartta görünür. Simülasyon, maliyeti yok sayıp hep en büyük kazancı seçen stratejinin 23. dakikada 1,8 saatlik bir hedefe kilitlendiğini gösterdi ([BALANCING.md §4](BALANCING.md)). Bu iki sayı o tuzağı önler.
- **Dezavantajlar** ayrı satırda ve renkle değil, ikonla işaretlenir (⚠).

### G.3.2 Kart durumları

| Durum | Görünüm | Örnek |
|---|---|---|
| Teaser (kilitli) | Gri siluet, ad ve "Unlocks when…" | `32-bit MCU: unlocks at 50,000 credits` |
| Ön koşul eksik | Kilit ikonu + eksik ön koşul (tıklanınca o karta gider) | `Requires: State Machine` |
| Kurulum kapısı | ✖ + fiziksel neden + çözüm | `Firmware won't fit: 32.98 / 32 KB → Flash Expansion` |
| Alınamaz (kredi) | Maliyet soluk, "ready in" sayacı | `ready in 2:41` |
| Alınabilir | Normal, INSTALL aktif | |
| Önerilen | ⚡ "Fixes bottleneck" rozeti. En iyi payback'e sahip çözüm üstte. | |
| Gelir düşürür | Kırmızı Δ, ⚠ açıklama ve "daha iyi önce" önerisi, INSTALL onay ister | aşağıda |
| Maksimum | "MAX" rozeti, kart daralır | |
| Emekli | Mağazadan kalkar, "History" sekmesinde görünür | 8-bit Clock Speed |

Gelir düşüren kart (simülasyondaki S8 anı):

```text
┌────────────────────────────────────────────────────────┐
│ Clock Speed Upgrade (PLL)        L9 → L10 · 168 MHz    │
│ ⚠ Thermal-limited: effective clock 152.8 → 147.1 MHz   │
│ Income         43.4K → 41.7K /s       −3.8% ▼          │
│ Better first:  Power Management · Active Cooling       │
│ 1.37M credits                         [ INSTALL… ]     │
└────────────────────────────────────────────────────────┘
```

### G.3.3 Sıralama ve filtreleme

Varsayılan: **Production | Infrastructure** sekmeleri, Infrastructure içinde kategori filtreleri. Kartlar **katalog
sırasında sabit** durur, satın alınca veya alınabilir olunca yer değiştirmez; tamamen kurulan kart yerinde "✓ Kurulu" olarak kalır (D-044). Aktif darboğazı çözen en iyi
üç kart yerinde "⚡ Darboğazı çözer: X" rozetiyle işaretlenir; ayrı bir şerit yoktur.

---

## G.4 Darboğaz bildirimleri ve teşhis

### G.4.1 Bildirim katmanları

| Katman | Ne zaman | Biçim |
|---|---|---|
| Board vurgusu | Binding varken sürekli | Darboğazdaki bileşenin etrafında kırmızı, yavaş nabızlı çerçeve. Paketler önünde **birikir**. |
| Alt banner | Binding değişince ve 3 sn kalıcı olunca | `⛔ THERMAL BOTTLENECK — losing 2,271/s … [Diagnose ▸]` |
| Toast | Yeni kaynak türü ilk kez bağlayınca | "New problem: MEMORY. Your buffers are full." + What's this? |
| Ladder | Her zaman | Bağlayıcı basamak ⛔ |
| Ses (Phase 5) | Binding değişince, en fazla 10 sn'de bir | Kısa, alçak bir "uyarı blip"i |

**Gürültü kuralları:** Art arda satın almalarda banner 3 sn debounce edilir. Aynı kaynak için toast oturumda bir
kez gösterilir. Ekran okuyucu için `aria-live="polite"` kullanılır ve en fazla 10 sn'de bir okunur.

### G.4.2 Teşhis paneli (spec §17)

```text
┌ DIAGNOSTICS ─────────────────────────────────────────────────────────────┐
│ ⛔ CPU BOTTLENECK                                  losing 3.9/s (17%)     │
│ Your processor cannot keep up with 150 samples/s.                        │
│ Why: 87% of CPU time is spent waiting for the UART to send bytes.        │
│ [CPU TIME BAR ██▌▏░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ UART wait 87%]        │
│                                                                          │
│ Options (sorted by payback)        cost   income   payback  after        │
│  ⚡ Polling Optimization             150   +3.9/s     0:38  no bottleneck │
│  ⚡ UART Upgrade (38400)             300   +3.9/s     1:16  no bottleneck │
│  ⚡ Interrupt-driven Firmware      8,000   +3.9/s    34:12  no bottleneck │
│     Clock Speed (10 MHz)              50   +0.4/s     2:15  still CPU     │
│     → waiting dominates: a faster clock barely helps                     │
│ Watch next: COMMS at 94% of UART capacity                                │
└──────────────────────────────────────────────────────────────────────────┘
```

Kurallar: en az iki çözüm. Tek bir zorunlu çözüm yok. Çözümler donanım ve firmware karışık. "Neden" satırı her
kaynak için alt neden verir:

| Kaynak | "Why" alt nedenleri |
|---|---|
| CPU | Zaman dağılımı (compute / ISR / copy / waits / scheduling headroom) |
| Memory | Statik ve buffer dağılımı, işlem başına buffer baytı |
| Comms | İşlem başına bayt, link türü ve hızı, protokol |
| Power | En büyük tüketiciler (CPU dinamik, fan, SPI, sensörler), clock tavanı |
| Thermal | Sıcaklık, termal direnç, clock tavanı, "uyku var mı?" |

### G.4.3 What-if önizlemesi (spec §17)

Kart üzerine gelince veya teşhis satırına tıklayınca:

```text
Installing Interrupt-driven Firmware
                   Current   Expected
CPU demand            121%        15%
RAM demand             60%        66%
Bus demand             94%        94%   ◕ next bottleneck
Throughput          124/s      150/s
Income/s             18.6       22.5    +3.9
```

Önizleme gerçek oyun durumunu değiştirmez ve satın alma sonrası değerlerle birebir aynıdır (aynı fonksiyon).

---

## G.5 Renk, tipografi ve erişilebilirlik

### G.5.1 Palet (spec §18 önerisinden türetildi)

| Rol | Renkler |
|---|---|
| Arka plan / paneller | `#14161A` · `#1E2127` · `#2A2E36` · kenar `#3A3F4A` |
| Metin | birincil `#E6E8EB` · ikincil `#A7ADB7` · soluk `#6B7280` |
| PCB yeşili | `#0F3D2E` · `#145A3E` · `#1F7A52` · silkscreen `#DDE5DC` |
| Breadboard | `#E9E4D4` · `#C9C2AE` · delik `#8E8775` |
| Bakır / altın izler | `#8C5523` · `#B87333` · `#D9A441` |
| Çip gövdesi / pinler | `#1B1B1F` · `#2B2B31` · pin `#B8BCC4` |
| Veri akışı (mavi) | `#39A0FF` · vurgulu `#8BD1FF` |
| Yüksek değerli paket | `#FFD166` → `#FF9F1C` |
| Durum | yeşil `#3DDC84` · sarı `#F2C94C` · turuncu `#F2994A` · kırmızı `#EB5757` · bilgi `#56CCF2` |
| Isı | `#FF6B35` → `#FFB38A` |

Board paleti ~24 renkle sınırlıdır. UI renkleri ayrıdır.

### G.5.2 Tipografi

- **UI metni:** IBM Plex Sans (SIL OFL, self-hosted). **Sayılar:** IBM Plex Mono (tabular rakamlar, değişirken titremez).
- **Board üstü etiketler:** Projeye özel 5×7 pixel font sprite'ı. Harici font lisansı gerekmez.
- Gövde metni pixel font ile yazılmaz. Okunabilirlik retro hissinden önce gelir.

### G.5.3 Erişilebilirlik (spec §34)

| Özellik | MVP |
|---|---|
| Renk + ikon + etiket + desen (renk körlüğü) | ✅ |
| Metin kontrastı WCAG AA (≥ 4.5:1) | ✅ |
| UI ölçeği %90–150, board tam sayı ölçek | ✅ |
| Reduced motion (partikül ↓, ısı dalgası ve nabız kapalı) | ✅ |
| Klavye: Tab ile kart gezinme, Enter = INSTALL, `1–8` kategori, `D` teşhis | ✅ |
| Ekran okuyucu: darboğaz değişimleri `aria-live`, kartlarda tam metin | ✅ (temel) |
| Sayı biçimi: kısa / bilimsel | ✅ |

---

## G.6 Pixel art yaklaşımı

| Konu | Karar |
|---|---|
| Çözünürlük | Board 320×180 dahili piksel. Yalnızca tam sayı ölçek. |
| Izgara | PCB ve iz tile'ları 8×8. Bileşenler 8–40 px. |
| Çizgi | Bileşenlerde 1 px koyu dış hat. İzlerde ve zeminde dış hat yok. |
| Işık | Sol üstten. Çiplerde 1 px üst parlama, pinlerde 1 px gölge. |
| Animasyon | 2–6 kare. LED'ler 2 kare + 1–2 px additive glow. Fan 4 kare. |
| Paketler | 2×2 (normal), 3×3 (yüksek değer). Değer kademesine göre 4 renk. |
| Isı dalgası | Prosedürel: sıcak bileşenin üstündeki satırların sinüsle yatay kaydırılması. Sprite gerekmez. |
| Firmware'in temsili | **Fiziksel çip olarak gösterilmez** (spec §16.2): veri akışı biçimi, LED desenleri, MCU üstü overlay'ler, şeritler. |
| Araç | Aseprite (ücretli) veya LibreSprite/Pixelorama (ücretsiz) → sprite sheet + JSON |

Spec §18.1 animasyonlarının karşılığı:

| Animasyon | Uygulama |
|---|---|
| PCB'de hareketli paketler | İz yolları boyunca partiküller. Hız ve yoğunluk `log(throughput)` ile ölçeklenir, en fazla 200. |
| Sensörden MCU'ya sinyaller | Sensör → ADC izi. Örnekleme hızı arttıkça sıklaşır. |
| Durum LED'leri | Power (sabit), Heartbeat (clock'la hızlanır), TX/RX (bus kullanımı), Error (darboğaz) |
| Clock yükseldikçe hızlanan sinyaller | MCU nabzı ve heartbeat LED periyodu `1/f`'ye bağlı (logaritmik) |
| DMA'nın veri akışını değiştirmesi | Paketler CPU'yu atlayıp ayrı renkli DMA şeridinden akar |
| Haberleşme hatları | TX hattında paket katarları. Bus doluyken paketler kuyrukta bekler. |
| Dönen fan | 4 kare. Hız sıcaklıkla orantılı. |
| Aşırı ısınma | Isı dalgası + MCU sprite'ı kırmızıya kayar (palet kaydırma) |
| Yeni bileşenin yerleşmesi | 4 karelik "pop-in" + toz partikülü + kısa lehim kıvılcımı |
| Çağ değişimi | 1,5 sn'lik dönüşüm sekansı: eski kart kayar, yeni kart parça parça "lehimlenir" |

---

## G.7 Evrim aşamaları

| Aşama | Zaman (sim) | Kart | Öne çıkan yeni görseller |
|---|---|---|---|
| 0. Hello World | 0:00 | Küçük breadboard | DIP-28 MCU, 1 sensör, 1 LED, USB kablosu, birkaç jumper |
| 1. Full Breadboard | ~4 dk | Dolu breadboard | 8 sensör, kristal, SRAM çipi, kablo yığını |
| 2. Interrupts | ~8 dk | Aynı breadboard | Akış sürekli hâle gelir, kesme kıvılcımları, durum LED'leri |
| 3. Advanced MCU (Era 2) | ~25 dk | Yeşil 2 katman PCB | LQFP-64 MCU, konnektörler, SRAM ve flash çipleri, SWD header |
| 4. Power & Heat | ~35–50 dk | Kalabalık PCB | Buck dönüştürücü, soğutucu, ısı dalgası, kalın güç izleri |
| 5. High Bandwidth | ~65–70 dk | Genişleyen PCB | SPI gateway modülü, fan, DMA şeridi |
| 6. Real-time (Era 3) | ~75 dk | Modüler kart | Gerçek zamanlı telemetri şeridi (logic analyzer tarzı görev zaman çizelgesi), görev başına durum LED'leri, birden fazla aktif modül (spec §14) |
| 7+ (Phase 7) | — | Bağlı kartlar → raf sistemi | CAN ile bağlı ikinci kontrolcü, DSP/FPGA modülleri, NPU, haberleşme omurgası (spec §18.2) |

Her aşama geçişinde oyuncu, kartın **fiziksel olarak büyüdüğünü** görür. Spec §36'daki "bir sonraki evrimi görmek
istiyorum" hissi bunun üzerine kurulur.

---

## G.8 MVP asset listesi

| # | Asset | Boyut (px) | Kare | Adet | Öncelik |
|---:|---|---|:-:|:-:|:-:|
| 1 | Breadboard (Era 1) | 160×96 | 1 | 1 | P0 |
| 2 | Jumper kablo ve breadboard tile'ları | 8×8 | 1 | ~12 | P0 |
| 3 | PCB tile seti (zemin, kenar, köşe, via, silkscreen) | 8×8 | 1 | ~30 | P0 |
| 4 | Bakır iz tile'ları (düz, köşe, T, kesişim, 1–2 px) | 8×8 | 1 | ~16 | P0 |
| 5 | MCU 8-bit DIP-28 | 40×16 | 2 | 1 | P0 |
| 6 | MCU 32-bit LQFP-64 (+FPU overlay) | 24×24 | 2 | 1 (+1) | P0 |
| 7 | Kristal (HC-49 ve SMD) | 8×4 | 1 | 2 | P1 |
| 8 | Sensörler (termistör, LDR, pot, IMU, mikrofon, nem, basınç, hall) | 12×12 | 2 | 8 | P0 |
| 9 | SRAM çipleri (SOIC-8, TSOP) | 12×8 · 16×10 | 1 | 2 | P0 |
| 10 | SPI flash (SOIC-8) | 12×8 | 1 | 1 | P0 |
| 11 | UART header / USB-seri modül | 16×10 | 1 | 1 | P0 |
| 12 | SPI gateway modülü + konnektör | 24×16 | 2 | 1 | P0 |
| 13 | Güç: USB, DC jack, LDO, buck modülü | 8–20 | 1 | 4 | P0 |
| 14 | Heat sink | 24×24 | 1 | 1 | P0 |
| 15 | Fan | 24×24 | 4 | 1 | P0 |
| 16 | Durum LED'leri (5 renk) | 3×3 | 2 | 5 | P0 |
| 17 | Pasif dekor (kondansatör, direnç, header) | 4–8 | 1 | ~6 | P1 |
| 18 | DVFS / regülatör göstergesi | 8×8 | 4 | 1 | P1 |
| 19 | Veri paketleri (4 değer kademesi) | 2×2 · 3×3 | 1 | 8 | P0 |
| 20 | Kesme kıvılcımı | 5×5 | 3 | 1 | P0 |
| 21 | Kurulum "pop-in" + toz | 8×8 | 4 | 1 | P0 |
| 22 | Telemetri şeridi çerçevesi (Era 3) | 120×16 | 1 | 1 | P1 |
| 23 | Upgrade ikonları | 16×16 | 1 | 25 | P0 |
| 24 | Kategori ikonları | 12×12 | 1 | 8 | P0 |
| 25 | Kaynak ikonları (CPU, RAM, Flash, Bus, Power, Temp) | 12×12 | 1 | 6 | P0 |
| 26 | Durum ve kapı ikonları (✓ ◔ ◕ ⛔ + flash/sram/power/thermal) | 9×9 | 1 | 8 | P0 |
| 27 | Kredi ikonu ve çağ rozetleri | 12×12 · 32×16 | 1 | 1 + 3 | P0 |
| 28 | Pixel font (5×7, ~96 glif) | 5×7 | 1 | 1 sheet | P0 |
| — | Isı dalgası, darboğaz çerçevesi, uyku karartması, çağ geçişi | prosedürel | — | 0 | P0 |

**Toplam:** ~150 küçük sprite/kare (P0 ~130). Tek bir pixel artist için tahmini 1–2 hafta. Asset'ler tek bir
atlas'ta toplanır (< 512 KB). Phase 1–3'te düz renk dikdörtgen placeholder'lar kullanılır, oyun asset'lere bağımlı
olmadan oynanabilir.

---

## G.9 Ses (spec §26, Phase 5)

| Olay | Ses | Not |
|---|---|---|
| Tıklama (USER butonu) | Hafif dijital tık / röle | Pitch ±%5 varyasyon, en fazla 8/sn |
| Satın alma | Kısa "lehim + onay" | Donanım ve firmware için iki varyant |
| Veri akışı | Çok alçak, ritmik "data chirp" | Throughput'a göre yoğunluk. Varsayılan kısık. |
| Darboğaz | Alçak uyarı blip'i | En fazla 10 sn'de bir |
| Teknoloji açılışı | Yükselen 3 notalık arpej | |
| Çağ geçişi | 2–3 sn'lik jingle | |
| Ortam | Fan uğultusu + hafif elektronik hum (döngü) | Fan varsa. Sıcaklıkla hafif değişir. |

SFX ve müzik ayrı ayrı kapatılabilir (spec §26). Yüksek frekanslı ve tekrar eden sesler yasak.

---

## G.10 Uygulama notları (v1.0)

![Başlangıç ekranı](screenshots/start.png)

| Phase 0 kararı | Uygulanan | Not |
|---|---|---|
| Sprite sheet + JSON (Aseprite) | Her parça Canvas2D ile koddan çizilir. Metinler için 5×7 piksel font (`render/font.ts`). | Asset dosyası yok. Lehim maskesi rengi tek palet değişimiyle bütün karta uygulanır. |
| Paket sayısı en fazla 200 | Doğma hızı `min(30, 1,5 + 4,5 × log10(1 + throughput))` paket/sn, 4 değer kademesi rengi | Darboğazdaki kaynakta paketler yavaşlar, kuyruğa girer ve bir kısmı kırmızı sönerek düşer. |
| Çağ değişimi: kart kayar, parça parça lehimlenir | 1,5 sn'lik silme geçişi, ardından yeni parçalar pop-in ile gelir | Yeni parçada flaş, toz ve köşe kıvılcımları. Yeni parça eklemeyen alımlar çekirdekte "firmware flash" taraması yapar. |
| Isı: MCU sprite'ı kırmızıya kayar | Sıcaklığa göre kırmızı ton + %55 ısının üstünde satır titremesi | Azaltılmış harekette titreme kapalı. |
| Firmware fiziksel çip değil | Uygulandı | Polling kapısı (interrupt yokken paketler bekler), interrupt kıvılcımları, RTOS görev izi, LED desenleri. |
| — | Darboğaz çerçevesi | Bağlayıcı kaynağa karşılık gelen parçanın etrafında yanıp sönen kırmızı çerçeve ve köşe parantezleri. |
| — | NPU karoları, DVFS çubukları, telemetri ekranı | Era 3+ görselleri. |

**Evrim aşamaları (tam oyun):**

| Aşama | Ne zaman (×1) | Kart |
|---|---|---|
| Breadboard | 0:00 | DIP MCU, kristal, sensörler ve jumper kablolar, USB-serial modülü, LED'ler; sonra watchdog, SRAM ve flash breakout'ları, güç parçaları |
| PCB | Era 2 (~25 dk) | Yeşil PCB, LQFP MCU, SWD header, bellek çipleri, DMA şeridi, soğutucu ve fan, güç katı, durum LED'leri |
| PCB + gerçek zaman | Era 3 (~1 sa 16 dk) | Telemetri ekranında RTOS görev izi, harici SDRAM, CAN, sensör hub'ı |
| Rack | Era 4 (~2 sa 53 dk) | Ana kartın altında backplane'e takılı 7'ye kadar düğüm kartı, düğüm LED'leri, Ethernet |
| SoC | Era 5 (~4 sa 12 dk) | Büyük SoC paketi, DDR, DSP, FPGA, soğuk plaka, radyatör ve borular |
| NPU | Era 6 (~6 sa 10 dk) | NPU karoları, HBM yığınları, kamera |
| ASIC | Oyunun sonu (~7 sa 41 dk) | Ortada "FA" yazılı özel ASIC |

**Arayüz:**

- **Yazı:** IBM Plex Sans (arayüz) ve IBM Plex Mono (tablo sayıları). Cümle düzeni (sentence case), büyük harf etiket yok.
- **Durum:** renk + 7×7 piksel ikon + tarama deseni (ok, warn, next, bad). Renk körlüğünde de ayırt edilir.
- **Yerleşim:** ≥ 1280 px'te üç sütun ve en az 660 px'lik orta sütun (kart 2× ölçekte). 1001–1279 px'te kart + sekmeli
  yan panel. ≤ 1000 px'te System / Board / Store sekmeleri. Banner altta, bildirimler alt ortada.
- **Başlangıç ekranı:** solda başlık, açıklama ve üç hız kartı, sağda canlı breadboard (tasarımın "kahramanı" kartın kendisi).
- **İkon:** 32×32 pixel-art QFP çip, yeşil kart üzerinde (`public/icons/`, `npm run icons`).
- **Lehim maskesi renkleri:** yeşil, mavi, siyah, kırmızı, mor, beyaz, altın. Başarım sayısıyla açılır, Achievements penceresinden seçilir.

| Era 2 | Era 6 | Mobil |
|---|---|---|
| ![Era 2](screenshots/era2.png) | ![Era 6](screenshots/era6.png) | ![Mobil](screenshots/mobile.png) |
