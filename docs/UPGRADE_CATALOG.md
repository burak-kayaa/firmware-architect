# Firmware Architect: Upgrade Catalogue (MVP)

> **Sürüm:** v0.1 (Phase 0) · **Tarih:** 2026-12-07 · **v1.0 notu eklendi**
> **v1.0 notu:** Bu doküman Era 1–2'nin 25 yükseltmesinin **tasarım gerekçelerini** anlatır ve öyle kalıyor. Bu 25
> yükseltmenin maliyetleri ve Era 1–2'deki etkileri oyunda aynen duruyor (etkiler golden testle doğrulanır). Beşine
> sonraki çağlar için seviye eklendi: Sensor Expansion 15 → 30, Sampling Rate 12 → 20, Clock Speed (PLL) 10 → 14,
> Flash Expansion 2 → 4, Improved Power Supply 3 → 4. Tam oyunun 87 yükseltmesi, araştırmaları ve diğer içeriği
> koddan üretilen [CONTENT.md](CONTENT.md) dosyasındadır. Aşağıdaki "Kaynak" satırı Phase 0 içindir: oyunun
> içeriği artık `src/core/content/upgrades.ts`'tedir.
> **Kapsam:** D. Initial Upgrade Catalogue. 25 yükseltme, 8 kategori, Era 1–3 girişi.
> **Kaynak:** Sayıların tek kaynağı [`prototype/balance-model/content.ts`](../prototype/balance-model/content.ts).
> Bu doküman ondan türetildi ve birlikte güncellenir. Mağaza metinleri İngilizcedir (oyun dili).

## 0. Okuma kılavuzu

| Alan | Anlamı |
|---|---|
| **Kind** | `Production`: talebi veya işlem başına değeri artırır. `Infrastructure`: kapasiteyi artırır veya işlem başına maliyeti düşürür. |
| **Maliyet** | Seviye başına kredi. Formül tipinde `ceil(taban × büyüme^L)`, L = mevcut seviye. |
| **Görünür olur** | Progressive disclosure tetiği ([GAME_DESIGN.md §B.7](GAME_DESIGN.md)). |
| **İlk satın alma** | Simülasyonda 4 "bilinçli" stratejinin (greedy, bottleneck-solver, hardware-first, firmware-first) ilk satın alma zamanlarının aralığı (dk:sn). `g` = greedy-noclick. Tıklayan oyuncu ilk 10 dakikada ~2 dk önde gider. |
| **Tüketim** | Yükseltmenin harcadığı ikincil kaynaklar: flash, statik RAM, güç, CPU döngüsü. Kurulum kapıları bunlara bakar. |
| **Görsel** | Karttaki değişim. Her donanım yükseltmesi fiziksel, her firmware yükseltmesi davranışsal bir değişim üretir (spec §18.2). |

Sayı biçimi: dokümanda Türkçe (1.134 · 2,5M), oyunda İngilizce (1,134 · 2.5M).

---

## 1. Özet tablo

| # | ID | Name | Kategori | Kind | Era | Seviye | Maliyet aralığı | Ön koşul | İlk satın alma (L1) |
|---:|---|---|---|---|:-:|:-:|---|---|---|
| 1 | `sensor_expansion` | Sensor Expansion | Sensing | Prod. | 1 | 15 (8-bit: 7) | 10 → 622.183 | — | 0:10 |
| 2 | `sampling_rate` | Sampling Rate Upgrade | Sensing | Prod. | 1 | 12 (8-bit: 8) | 25 → 2,5M | — | 0:29 |
| 3 | `processing_task` | Additional Processing Task | Sensing | Prod. | 1 | 7 (8-bit: 4) | 120 → 8M | — | 1:00–1:31 |
| 4 | `clock_speed` | Clock Speed Upgrade | Processing | Infra | 1 | 6 | 50 → 2.043 | — (32-bit ile emekli) | 0:58–3:12 |
| 5 | `compiler_optimization` | Compiler Optimization | Processing | Infra | 1 | 3 | 6.000 → 2M | — | 8:16–14:28 |
| 6 | `mcu_32bit` | 32-bit MCU Upgrade | Processing | Infra | 1→2 | 1 | 250.000 | — | 23:05–26:46 |
| 7 | `clock_speed_32` | Clock Speed Upgrade (PLL) | Processing | Infra | 2 | 10 | 20.000 → 1,37M | 32-bit MCU | 26:18–29:18 |
| 8 | `fpu_enable` | Hardware FPU | Processing | Infra | 2 | 1 | 4M | 32-bit MCU | 50:39–68:54 |
| 9 | `polling_optimization` | Polling Optimization | Firmware | Infra | 1 | 2 | 150 → 2.500 | — (Interrupt ile emekli) | 1:23–2:33 |
| 10 | `interrupt_firmware` | Interrupt-driven Firmware | Firmware | Infra | 1 | 1 | 8.000 | — | 7:33–14:41 |
| 11 | `state_machine` | State Machine Firmware | Firmware | Infra | 1 | 1 | 30.000 | Interrupt | 15:30–40:32 |
| 12 | `dma_controller` | DMA Controller | Firmware | Infra | 2 | 1 | 1,5M | 32-bit + Interrupt | 56:25–74:14 |
| 13 | `rtos` | RTOS | Firmware | Infra | 2→3 | 1 | 10M | 32-bit + State Machine | 73:24–80:04 |
| 14 | `sram_expansion` | SRAM Expansion | Memory | Infra | 1 | 6 (8-bit: 3) | 800 → 12M | — | 3:54–7:17 |
| 15 | `flash_expansion` | Flash Expansion | Memory | Infra | 1 | 2 (8-bit: 1) | 15.000 → 400.000 | — | 19:43–68:55 |
| 16 | `buffer_optimization` | Buffer Optimization | Memory | Infra | 1 | 3 | 2.500 → 800.000 | — | 6:43–40:28 |
| 17 | `uart_upgrade` | UART Upgrade | Communication | Infra | 1 | 5 (8-bit: 4) | 50 → 120.000 | — | 1:05–1:43 |
| 18 | `binary_protocol` | Protocol Optimization | Communication | Infra | 1 | 2 | 20.000 → 2M | — | 11:39–25:37 |
| 19 | `spi_link` | SPI Communication | Communication | Infra | 2 | 2 | 2M → 8M | 32-bit (L2: DMA) | 65:55–78:15 |
| 20 | `power_supply` | Improved Power Supply | Energy | Infra | 1 | 3 | 150.000 → 5M | — | 35:19–41:13 |
| 21 | `power_management` | Power Management | Energy | Infra | 2 | 1 | 2M | Interrupt | 51:19–83:16 |
| 22 | `dynamic_clock_scaling` | Dynamic Clock Scaling | Energy | Infra | 2 | 1 | 8M | Power Mgmt + 32-bit | 81:11–92:11 |
| 23 | `heat_sink` | Heat Sink | Cooling | Infra | 2 | 1 | 600.000 | — | 46:58–63:39 |
| 24 | `active_cooling` | Active Cooling | Cooling | Infra | 2 | 1 | 4M | Heat Sink | 67:56–81:53 |
| 25 | `watchdog_timer` | Watchdog Timer | Reliability | Infra | 1 | 1 | 15.000 | — | 66:04–85:36 |

**Spec §29 ile eşleme:** MVP listesindeki 20 yükseltmenin tamamı var. "Basic Task Scheduler veya RTOS" yerine
RTOS seçildi, çünkü State Machine zaten ara basamak. 5 ek yükseltmenin gerekçesi:

| Ek | Neden gerekli |
|---|---|
| Clock Speed Upgrade (PLL) | 32-bit MCU'nun kendi clock hattı. 8-bit clock seviyeleri 32-bit'e taşınamaz (D-015). |
| Hardware FPU | Era 2'nin geç CPU çözümü. Güç/ısı üretmeyen tek CPU kazancı. |
| Protocol Optimization | Haberleşme darboğazının firmware çözümü. Bu olmadan donanım tek seçenek kalır. |
| Dynamic Clock Scaling | Termal sınırdaki overclock trade-off'unun çözümü ([SIMULATION_MODEL.md](SIMULATION_MODEL.md) S8). |
| Watchdog Timer | Spec §22'deki offline verimliliğini yükselten yükseltme. Reliability kategorisinin MVP temsilcisi. |

---

## 2. Sensing (Production)

### 2.1 Sensor Expansion (`sensor_expansion`)

> *"Wire another sensor to a free ADC channel. More sensors, more samples, more credits."*

| | |
|---|---|
| Kategori / Era | Sensing · Production · Era 1 |
| Seviye | 15. Platform sınırı: 8-bit MCU'da 7 (8 ADC kanalı), 32-bit'te 15. |
| Maliyet | `10 × 2,2^L`: 10 · 22 · 49 · 107 · 235 · 516 · 1.134 ‖ 2.495 · 5.488 · 12.073 · 26.560 · 58.432 · 128.551 · 282.811 · 622.183 (toplam 1,14M) |
| Etki | +1 sensör → talep `+sampleHz` ops/s |
| Tüketim | +4 mW sabit güç/sensör. Talep arttığı için CPU, RAM ve haberleşme yükü artar. |
| Trade-off | Darboğaz varken gelir getirmez. Güç sınırındayken sensör gücü clock'u kısar (en kötü −%2,96, kural ≤ −%5). |
| Görünür olur | Başlangıç |
| İlk satın alma | L1 0:10 · L4 1:19–1:49 · L7 3:45–4:14 · **L8–L11 32-bit'ten hemen sonra (23:09–27:42, "patlama" anı)** · L15 39:57–49:58 |
| Görsel | Kartta yeni bir sensör sprite'ı belirir (termistör, LDR, potansiyometre, IMU, mikrofon, nem, basınç… sırayla). MCU'nun ADC pinine bakır iz çizilir ve sensörden paket noktaları akmaya başlar. |

### 2.2 Sampling Rate Upgrade (`sampling_rate`)

> *"Sample every sensor more often. Faster sampling means more operations per second."*

| | |
|---|---|
| Kategori / Era | Sensing · Production · Era 1 |
| Seviye | 12 (8-bit: 8 → 200 Hz; 32-bit: 12 → 1 kHz) |
| Seviyeler | 15 · 20 · 30 · 50 · 75 · 100 · 150 · 200 ‖ 300 · 500 · 750 · 1000 Hz |
| Maliyet | 25 · 70 · 200 · 600 · 2.000 · 6.000 · 30.000 · 80.000 ‖ 100.000 · 300.000 · 900.000 · 2,5M (toplam 3,92M) |
| Etki | `sampleHz` = seviye değeri → talep = sensör × Hz |
| Tüketim | Doğrudan yok. Talep artışı bütün kaynakları zorlar. |
| Trade-off | Sensör eklemeye göre güç maliyeti yok, ama her sensörü birden etkiler. Darboğazda kazanç 0. |
| Görünür olur | Başlangıç |
| İlk satın alma | L1 0:29 · L4 2:28–3:11 · L7 9:25–16:12 · L9 27:40–29:05 · L12 48:38–81:57 |
| Görsel | Sensör LED'lerinin yanıp sönme hızı ve paket yoğunluğu artar. Yüksek Hz'de paketler "akan bir çizgiye" dönüşür. |

### 2.3 Additional Processing Task (`processing_task`)

> *"Do more with every sample. Each processing stage makes your data more valuable, at the cost of CPU time and memory."*

İşleme aşamaları talebi değil **işlem başına değeri** artırır. Her aşama +1 görev ekler (zamanlama yükü).
Değer çarpanları, CPU tam darboğazdayken bile aşamanın net +%5–10 kazandıracağı şekilde ayarlandı.

| L | Aşama (Level name) | Maliyet | +Döngü/op | Değer | Bayt | +RAM (B per op/s) | +Flash | Platform | İlk satın alma |
|:-:|---|---:|---:|:-:|:-:|---:|---:|:-:|---|
| 1 | Moving Average Filter | 120 | 1.500 | ×1,5 | — | 0,5 | 1 KB | 8-bit | 1:00–1:31 |
| 2 | Calibration & Linearization | 1.200 | 2.500 | ×1,6 | — | — | 2 KB | 8-bit | 2:43–4:30 |
| 3 | Event Detection | 10.000 | 2.000 | ×1,4 | **×0,6** | — | 1,5 KB | 8-bit | 6:16–9:08 |
| 4 | Signal Statistics | 100.000 | 3.500 | ×1,5 | — | 1 | 2 KB | 8-bit | 14:02–18:12 |
| 5 | Data Aggregation | 400.000 | 3.000 | ×1,4 | **×0,5** | 2 | 3 KB | 32-bit | 33:26–37:31 |
| 6 | Sensor Fusion | 2,5M | 15.000 | ×2,1 | — | 2 | 12 KB | 32-bit | 45:46–58:06 |
| 7 | Spectral Analysis (FFT) | 8M | 60.000 | ×3,2 | **×2** | 8 | 24 KB | 32-bit | 62:03–74:32 |

| | |
|---|---|
| Kategori / Era | Sensing · Production · Era 1 (L5–L7 32-bit ister: `mcu.stageMaxLevel`) |
| Toplam | Değer ×47,4 (0,1 → 4,74 kredi/op). Maliyet toplamı 11,0M. |
| Trade-off | CPU headroom'unu yer. RAM ve flash kapılarına yaklaştırır. FFT haberleşme yükünü ikiye katlar, Event Detection ve Aggregation azaltır. |
| Görünür olur | İlk alım veya 60 kredi |
| Görsel | MCU'nun yanında küçük "pipeline" şeridi uzar ve her aşama bir blok olarak eklenir (MA → CAL → EVT → STAT → AGG → FUS → FFT). Paketlerin rengi değer arttıkça soğuk renkten sıcak renge geçer. FFT'de MCU üstünde mini spektrum çubukları oynar. |

---

## 3. Processing

### 3.1 Clock Speed Upgrade (`clock_speed`, 8-bit)

> *"Swap in a faster crystal. More cycles per second, more power per cycle."*

| | |
|---|---|
| Kategori / Era | Processing · Infrastructure · Era 1 · **32-bit MCU alınınca emekliye ayrılır** |
| Seviyeler | 10 · 12 · 14 · 16 · 18 · 20 MHz (AVR datasheet sınırı) |
| Maliyet | `50 × 2,1^L`: 50 · 105 · 221 · 464 · 973 · 2.043 (toplam 3.856) |
| Etki | `f_nom = 8 × (1 + 0,25 × L)` MHz |
| Tüketim | Dinamik güç ∝ f. Ayrıca döngü başına enerji seviye başına +%6 (voltaj). |
| Trade-off | Bloklayan firmware'de neredeyse etkisiz (zaman beklemede geçiyor). Bunu öğretmek için ucuz. |
| Görünür olur | İlk alım veya 60 kredi |
| İlk satın alma | L1 0:58–3:12 · L6 5:27–16:20 |
| Görsel | Kristal sprite'ı değişir (HC-49 kutu, üstünde MHz yazısı). MCU'nun "nabız" animasyonu hızlanır. |

### 3.2 Compiler Optimization (`compiler_optimization`)

> *"Rebuild with stronger optimization. Faster code, but -O2 and above grow the binary."*

| L | Level name | Maliyet | Döngü | Flash | İlk satın alma |
|:-:|---|---:|:-:|:-:|---|
| 1 | -O1 | 6.000 | ×0,80 | ×0,95 | 8:16–14:28 |
| 2 | -O2 | 80.000 | ×0,85 | ×1,12 | 19:37–55:42 |
| 3 | -O3 + LTO | 2M | ×0,90 | ×1,12 | 53:48–73:24 |

| | |
|---|---|
| Kategori / Era | Processing · Infrastructure (firmware benzeri) · Era 1 |
| Etki | Yalnızca hesaplama döngülerini (`computeCyc`) etkiler. ISR, kopya ve beklemeler değişmez. |
| Trade-off | **Kod boyutu ve hız.** -O2 ve -O3 flash'ı %12'şer büyütür. 8-bit'te -O2 sonrası flash %99,8'e dayanır ve beş yükseltme flash kapısına takılır. Bu, Flash Expansion'ı gerekli kılan andır (19:37 → 19:56). |
| Görünür olur | Flash > %70 veya 5.000 kredi |
| Görsel | Firmware panelinde `-O1/-O2/-O3` rozeti. Flash çubuğu büyür. MCU'nun "nabız" animasyonu daha kısa ve keskin olur. |

### 3.3 32-bit MCU Upgrade (`mcu_32bit`): çağ geçişi

> *"Migrate to a 32-bit ARM Cortex-M class microcontroller. A new board, a new era."*

| | |
|---|---|
| Kategori / Era | Processing · Infrastructure · Era 1 → **Era 2: Advanced Microcontroller** |
| Maliyet | 250.000 |
| Etki (platform değişimi) | Clock tabanı 16 MHz (PLL hattı, 168 MHz'e kadar) · mimari ×0,4 döngü (2,5× verim) · ISR ×0,7 · 2,0 nJ/döngü · SRAM 32 KB · Flash 64 KB · sensör slotu 15 · örnekleme 1 kHz'e kadar · işleme aşaması 7'ye kadar · UART 230400'e kadar · SRAM genişletme 6, flash genişletme 2 seviye · kart gücü 25 → 40 mW |
| Emekliye ayırdığı | 8-bit Clock Speed Upgrade (etkisi sıfırlanır, çünkü clock hattı değişir) |
| Trade-off | Pahalı bir biriktirme hedefi. Anlık kazanç çoğu zaman küçüktür (ör. 1:35'teki darboğazda +%8, çünkü UART beklemesi baskın; 25:31'de greedy bot için 0). Değeri **açtığı tavanlardan** gelir. Voltaj cezası 8-bit'ten yüksek (seviye başına %10). Güç ve ısı Era 2'nin problemleridir. |
| Görünür olur | Teaser: 8-bit clock maksimumu veya 50.000 kredi ("Next era: 32-bit MCU") |
| İlk satın alma | 23:05–26:46 (g 25:31) |
| Görsel | **Çağ geçişi animasyonu:** Breadboard kayar, yerine yeşil 2 katmanlı PCB gelir. DIP-28 MCU yerine LQFP-64 çip, 8 MHz kristal, regülatör, SWD header. Sensörler PCB kenarındaki konnektörlere taşınır. |

### 3.4 Clock Speed Upgrade (PLL) (`clock_speed_32`)

> *"Raise the PLL multiplier. Big gains in speed, but core voltage rises with every step."*

| | |
|---|---|
| Kategori / Era | Processing · Infrastructure · Era 2 · Ön koşul: 32-bit MCU |
| Seviyeler | 31 · 46 · 62 · 77 · 92 · 107 · 122 · 138 · 153 · 168 MHz (`16 × (1 + 0,95 L)`) |
| Maliyet | `20.000 × 1,6^L`: 20.000 · 32.000 · 51.200 · 81.920 · 131.072 · 209.716 · 335.545 · 536.871 · 858.994 · 1,37M (toplam 3,63M) |
| Tüketim | Döngü başına enerji `2,0 × (1 + 0,1 L)` nJ. L10'da 4,0 nJ (DVFS ile 2,8 nJ). |
| Trade-off | **Termal sınırda geliri düşürebilir.** Voltaj clock ayarına bağlı olduğu için kısılmış clock daha da düşer (S8: −%3,8). Preview kırmızı uyarı verir. |
| Görünür olur | 32-bit MCU |
| İlk satın alma | L1 26:18–29:18 · L5 40:31–47:58 · L10 66:35–82:19 |
| Görsel | MCU yanında PLL göstergesi (çarpan rakamı). Yüksek seviyelerde MCU sprite'ının üstünde ısı dalgası. |

### 3.5 Hardware FPU (`fpu_enable`)

> *"Enable the floating-point unit and drop the soft-float library."*

| | |
|---|---|
| Kategori / Era | Processing · Infrastructure · Era 2 · Ön koşul: 32-bit MCU |
| Maliyet | 4M |
| Etki | Hesaplama döngüleri ×0,55. Flash −1 KB (soft-float kütüphanesi kalkar). |
| Trade-off | Pahalı ama güç ve ısı üretmeyen tek CPU kazancı. Termal/güç sınırında clock artırmaktan iyidir. |
| Görünür olur | 32-bit MCU ve CPU kullanımı > %70 |
| İlk satın alma | 50:39–68:54 |
| Görsel | MCU çipinin üstünde küçük "FPU" bloğu yanar. Matematik yoğun aşamalarda (Fusion, FFT) pipeline blokları parlar. |

---

## 4. Firmware

### 4.1 Polling Optimization (`polling_optimization`)

> *"Stop spinning in tight loops. Poll smarter and waste less time waiting."*

| L | Level name | Maliyet | Bekleme süresi | İlk satın alma |
|:-:|---|---:|:-:|---|
| 1 | Non-blocking Polling | 150 | ×0,7 | 1:23–2:33 |
| 2 | Adaptive Polling | 2.500 | ×0,8 (toplam ×0,56) | 3:59–7:50 |

| | |
|---|---|
| Kategori / Era | Firmware · Infrastructure · Era 1 · **Interrupt-driven Firmware alınınca emekliye ayrılır** |
| Etki | ADC ve UART busy-wait süresini kısaltır (`fw.waitScale`) |
| Trade-off | Ucuz ve hızlı çözüm ama kısa ömürlü. Interrupt'a geçince değeri sıfırlanır. "Ucuz, kısa vadeli" ile "pahalı, kalıcı" seçiminin ilk örneği. |
| Görünür olur | İlk CPU darboğazı (~1:30) |
| Görsel | MCU'nun yanındaki "bekleme" kum saati ikonları küçülür. Paketlerin "dur-kalk" duraklamaları kısalır. |

### 4.2 Interrupt-driven Firmware (`interrupt_firmware`)

> *"Let the hardware call you. The CPU stops waiting and starts reacting."*

| | |
|---|---|
| Kategori / Era | Firmware · Infrastructure · Era 1 |
| Maliyet | 8.000 |
| Etki | Busy-wait'ler kalkar (`fw.blocking = 0`). Yerine ISR döngüleri gelir: örnek başına 800 + bayt başına 60 döngü. |
| Tüketim | +2 KB flash, +128 B statik RAM |
| Trade-off | 1:35'teki darboğazda CPU kapasitesini 8× artırır ama aynı anlık kazanç için Polling'den 53 kat pahalıdır (geri ödeme 34:12'ye karşı 0:38). Gerçek değeri sonraki 10 dakikada ortaya çıkar. Sonrasında darboğaz haberleşmeye kayar (S3). |
| Görünür olur | İlk CPU darboğazı |
| İlk satın alma | 7:33–14:41 |
| Görsel | Paket akışı "dur-kalk"tan sürekli akışa geçer. Kesme pinlerinde küçük şimşek ikonları çakar. Super loop animasyonu (dönen ok) kaybolur. |

### 4.3 State Machine Firmware (`state_machine`)

> *"Restructure the main loop into an explicit state machine. Fewer missed deadlines as tasks pile up."*

| | |
|---|---|
| Kategori / Era | Firmware · Infrastructure · Era 1 · Ön koşul: Interrupt-driven Firmware |
| Maliyet | 30.000 |
| Etki | Zamanlama katsayısı `k`: 0,06 → 0,04. 9 görevde kullanılabilir CPU %67,6 → %75,8. |
| Tüketim | +3 KB flash, +192 B statik RAM |
| Trade-off | Görev sayısı azken (≤ 3) etkisi küçük. İşleme aşamaları biriktikçe değerlenir. RTOS'un ön koşulu. |
| Görünür olur | Interrupt-driven ve ≥ 4 görev |
| İlk satın alma | 15:30–40:32 |
| Görsel | MCU üzerine gelindiğinde küçük durum diyagramı overlay'i. Durum LED'i, durumlar arası geçişte renk değiştirir. |

### 4.4 DMA Controller (`dma_controller`)

> *"Move data without the CPU. Peripherals stream straight into memory."*

| | |
|---|---|
| Kategori / Era | Firmware · Infrastructure · Era 2 · Ön koşul: 32-bit MCU + Interrupt-driven Firmware |
| Maliyet | 1,5M |
| Etki | Bayt başına UART ISR'ı (60 döngü/B) → işlem başına 80 döngülük DMA kurulumu. Kopya ×0,2, örnek ISR'ı ×0,2. **Hesaplama döngülerine dokunmaz.** |
| Tüketim | +1 KB statik RAM (tanımlayıcılar ve double-buffer), RAM ihtiyacı ×1,1, +3 KB flash |
| Trade-off | Hesaplama ağırlıklı yükte (FFT) etkisi sınırlı. Veri transferi ağırlıklı yükte büyük. SPI 8 MHz'in ön koşulu. |
| Görünür olur | 32-bit MCU ve ISR+kopya payı > CPU zamanının %15'i |
| İlk satın alma | 56:25–74:14 |
| Görsel | Paketler CPU çekirdeğinin içinden geçmek yerine yanındaki ayrı renkli "DMA şeridi"nden akar. CPU sprite'ı daha sakin yanıp söner. |

### 4.5 RTOS (`rtos`): çağ geçişi

> *"Adopt a real-time operating system. Preemptive scheduling, real priorities, a new class of problems."*

| | |
|---|---|
| Kategori / Era | Firmware · Infrastructure · Era 2 → **Era 3: Real-time Systems** · Ön koşul: 32-bit MCU + State Machine |
| Maliyet | 10M |
| Etki | `k`: 0,04 → 0,008 (9 görevde kullanılabilir CPU %75,8 → %94,0) |
| Tüketim | %3 CPU kernel yükü, **+6 KB statik RAM**, **+16 KB flash** (statik RAM ve flash kapılarına takılabilir) |
| Trade-off | Az görevle (< 5) kernel yükü kazancı yer. Bellek kapıları SRAM ve flash yatırımı ister. |
| Görünür olur | Era 2 + State Machine + ≥ 7 görev |
| İlk satın alma | 73:24–80:04 |
| Görsel | **Çağ geçişi:** Kartın üstünde gerçek zamanlı telemetri şeridi açılır (logic analyzer tarzı görev zaman çizelgesi, spec §14 Era 3). MCU çevresinde her görev için renkli bir "şerit" ve durum LED'i belirir. Paketler önceliğe göre renklenir. RTOS bir yazılım olduğu için fiziksel bir çip olarak çizilmez (spec §16.2). |

---

## 5. Memory

### 5.1 SRAM Expansion (`sram_expansion`)

> *"Add external SRAM. More room for buffers, more data in flight."*

| L | Ek SRAM | Toplam (32-bit) | Maliyet | Ek güç | Platform | İlk satın alma |
|:-:|---:|---:|---:|---:|:-:|---|
| 1 | +2 KB | 34 KB (8-bit: 4 KB) | 800 | — | 8-bit | 3:54–7:17 |
| 2 | +4 KB | 38 KB (8-bit: 8 KB) | 6.000 | — | 8-bit | 14:40–16:16 |
| 3 | +8 KB | 46 KB (8-bit: 16 KB) | 40.000 | — | 8-bit | 34:34–43:10 |
| 4 | +16 KB | 62 KB | 400.000 | +10 mW | 32-bit | 37:25–57:49 |
| 5 | +32 KB | 94 KB | 2,5M | +10 mW | 32-bit | 64:41–71:57 |
| 6 | +64 KB | 158 KB | 12M | +10 mW | 32-bit | 78:37–87:32 |

| | |
|---|---|
| Kategori / Era | Memory · Infrastructure · Era 1 (8-bit'te 3 seviye) |
| Etki | `RAM_cap` artar → bellek kapasitesi ve statik RAM kapısı rahatlar |
| Trade-off | Büyük çipler güç ve ısı ekler. Firmware alternatifi Buffer Optimization. |
| Görünür olur | RAM kullanımı > %70 |
| Görsel | Kartta SRAM çipleri belirir (SOIC-8 → TSOP). Bellek çubuğu yeni bir segment kazanır. |

### 5.2 Flash Expansion (`flash_expansion`)

> *"Add external flash. Room for bigger firmware."*

| L | Ek flash | Maliyet | Platform | İlk satın alma |
|:-:|---:|---:|:-:|---|
| 1 | +32 KB | 15.000 | 8-bit | 19:43–68:55 |
| 2 | +64 KB | 400.000 | 32-bit | 67:33–74:42 |

| | |
|---|---|
| Kategori / Era | Memory · Infrastructure · Era 1 |
| Etki | Yalnızca kurulum kapısı. Throughput'a doğrudan etkisi yok. |
| Trade-off | **Saf "enabler".** Hiçbir zaman anlık gelir getirmez. Kart, flash kapısına takılan yükseltmeleri listeler: "Unblocks: -O3 + LTO, Protocol Optimization…". |
| Görünür olur | Flash > %70 veya bir flash kapısı |
| Görsel | Kartta SPI flash çipi (SOIC-8). Flash çubuğu uzar. |

### 5.3 Buffer Optimization (`buffer_optimization`)

> *"Smarter buffers: less memory per sample in flight."*

| L | Level name | Maliyet | Buffer RAM | Ek | İlk satın alma |
|:-:|---|---:|:-:|---|---|
| 1 | Ring Buffers | 2.500 | ×0,70 | +0,5 KB flash | 6:43–40:28 |
| 2 | Packed Samples | 40.000 | ×0,75 | +0,5 KB flash | 37:25–55:37 |
| 3 | In-place Processing | 800.000 | ×0,80 | +300 döngü/op, +1 KB flash | 54:42–80:22 |

| | |
|---|---|
| Kategori / Era | Memory · Infrastructure (firmware benzeri) · Era 1 |
| Trade-off | SRAM Expansion'ın firmware alternatifi. Güç maliyeti yok. L3 CPU'dan döngü ister. |
| Görünür olur | RAM kullanımı > %70 |
| Görsel | Bellek çubuğundaki buffer segmenti daralır. Ring Buffers'ta MCU yanında dönen halka ikonu. |

---

## 6. Communication

### 6.1 UART Upgrade (`uart_upgrade`)

> *"Raise the baud rate. More bytes per second over the same two wires."*

| L | Baud | Bayt/sn | Maliyet | Platform | İlk satın alma |
|:-:|---:|---:|---:|:-:|---|
| 1 | 19200 | 1.920 | 50 | 8-bit | 1:05–1:43 |
| 2 | 38400 | 3.840 | 300 | 8-bit | 1:57–2:51 |
| 3 | 57600 | 5.760 | 1.500 | 8-bit | 3:32–7:10 |
| 4 | 115200 | 11.520 | 8.000 | 8-bit | 5:46–27:06 |
| 5 | 230400 | 23.040 | 120.000 | 32-bit (gateway sınırı) | 29:31–36:42 |

| | |
|---|---|
| Kategori / Era | Communication · Infrastructure · Era 1 |
| Tüketim | +1 mW/seviye |
| Trade-off | Bloklayan firmware'de CPU'yu da hızlandırır (daha kısa UART beklemesi). Bu, ilk darboğazın ucuz çözümüdür. 230400 üstü yok: SPI gerekir. |
| Görünür olur | İlk CPU darboğazı veya bus > %70 |
| Görsel | TX hattındaki paketler hızlanır ve sıklaşır. TX LED'i daha hızlı yanıp söner. |

### 6.2 Protocol Optimization (`binary_protocol`)

> *"Stop sending text. Pack your data and send only what changed."*

| L | Level name | Maliyet | Bayt/op | Ek | İlk satın alma |
|:-:|---|---:|:-:|---|---|
| 1 | Binary Framing | 20.000 | ×0,5 | +100 döngü, +1 KB flash | 11:39–25:37 |
| 2 | Delta Encoding | 2M | ×0,7 | +400 döngü, +1,5 KB flash | 52:20–82:41 |

| | |
|---|---|
| Kategori / Era | Communication · Infrastructure (firmware benzeri) · Era 1 |
| Trade-off | Haberleşmeyi CPU döngüsüyle takas eder. CPU darboğazındayken alınırsa geliri düşürebilir (küçük). Bloklayan modda UART beklemesini de kısaltır. |
| Görünür olur | Bus kullanımı > %70 |
| Görsel | Paketler küçülür (ASCII'de "S1:+023.45" etiketi ikili bloğa dönüşür). Delta'da yalnızca değişen paketler parlar. |

### 6.3 SPI Communication (`spi_link`)

> *"A dedicated high-speed SPI link to the gateway. Fast, but it needs power and code space."*

| L | Level name | Bayt/sn | Maliyet | Ek | Ön koşul | İlk satın alma |
|:-:|---|---:|---:|---|---|---|
| 1 | SPI @ 2 MHz | 225.000 | 2M | +120 mW, +20 KB flash (sürücü + gateway stack) | 32-bit MCU | 65:55–78:15 |
| 2 | SPI @ 8 MHz (DMA) | 900.000 | 8M | +20 mW | DMA Controller | 81:41–89:52 |

| | |
|---|---|
| Kategori / Era | Communication · Infrastructure · Era 2 |
| Etki | `linkBps = max(UART, SPI)`. L1, UART 230400'ün ~10 katı. |
| Trade-off | **En büyük trade-off'lu yükseltme.** +120 mW sabit güç, güç ve termal bütçeden yer. Termal sınırdaki sistemde geliri **−%44'e kadar** düşürebilir (preview uyarır). Kurulum kapısı: sabit güç bütçenin %70'ini aşamaz. |
| Görünür olur | 32-bit MCU ve UART maksimum seviyede |
| Görsel | Kartın kenarına 4 telli SPI konnektörü ve gateway modülü eklenir. Paketler kalın, çok şeritli bir yoldan akar. |

---

## 7. Energy

### 7.1 Improved Power Supply (`power_supply`)

> *"A beefier supply: more power budget for clocks, sensors and peripherals."*

| L | Besleme | Maliyet | İlk satın alma |
|:-:|---:|---:|---|
| 1 | 500 mW | 150.000 | 35:19–41:13 |
| 2 | 1 W | 800.000 | 48:19–70:29 |
| 3 | 2 W | 5M | 72:26–87:03 |

| | |
|---|---|
| Kategori / Era | Energy · Infrastructure · Era 1 (pratikte Era 2'de gerekir) |
| Başlangıç | 250 mW (USB, sınırlı) |
| Trade-off | Güç sınırını kaldırır ama daha yüksek clock daha fazla ısı demektir. Darboğaz çoğunlukla termale kayar. |
| Görünür olur | Güç > beslemenin %70'i veya güç kapısı |
| Görsel | USB kablosu → DC jack + LDO → indüktörlü buck dönüştürücü modülü. Güç LED'i parlaklaşır. |

### 7.2 Power Management (`power_management`)

> *"Sleep whenever there is nothing to do. Lower average power, same work."*

| | |
|---|---|
| Kategori / Era | Energy · Infrastructure · Era 2 · Ön koşul: Interrupt-driven Firmware |
| Maliyet | 2M |
| Etki | CPU boşta kaldığı süre boyunca %15 güçte uyur. Ortalama dinamik güç düşer, güç ve termal clock tavanları yükselir (S7: 147 → 168 MHz). |
| Tüketim | Uyanma maliyeti +40 döngü/örnek, +3 KB flash |
| Trade-off | CPU tamamen doluyken etkisizdir (uyuyacak boş zaman yok). En iyi haberleşme veya bellek darboğazında çalışır. |
| Görünür olur | Güç paneli açık + Interrupt-driven |
| İlk satın alma | 51:19–83:16 |
| Görsel | Paketlerin arasında MCU sprite'ı kararır ("uyku"). Güç LED'i "nefes alır". |

### 7.3 Dynamic Clock Scaling (`dynamic_clock_scaling`)

> *"Scale voltage with frequency. High clocks without the full voltage penalty."*

| | |
|---|---|
| Kategori / Era | Energy · Infrastructure · Era 2 · Ön koşul: Power Management + 32-bit MCU |
| Maliyet | 8M |
| Etki | Clock seviyesi başına voltaj cezası ×0,4 (32-bit: %10 → %4/seviye). 168 MHz'de döngü başına enerji 4,0 → 2,8 nJ. |
| Tüketim | +2 KB flash |
| Trade-off | Pahalı. Yalnızca yüksek PLL seviyelerinde ve güç/termal sınırda değerli. |
| Görünür olur | Power Management sahibi ve güç/ısı clock'u kısıyor |
| İlk satın alma | 81:11–92:11 |
| Görsel | Regülatör yanında hareketli voltaj çubukları. MCU'nun ısı dalgası azalır. |

---

## 8. Cooling

### 8.1 Heat Sink (`heat_sink`)

> *"Bolt an aluminium heat sink onto the MCU. Passive, silent, effective."*

| | |
|---|---|
| Kategori / Era | Cooling · Infrastructure · Era 2 (teknik olarak Era 1'de görünebilir, pratikte Era 2'de gerekir) |
| Maliyet | 600.000 |
| Etki | Termal direnç ×0,55: 150 → 82,5 °C/W. Termal bütçe 400 → 727 mW. |
| Trade-off | Yok (pasif). Isıyı çözer, darboğaz güce veya CPU'ya kayar. |
| Görünür olur | Sıcaklık > 65 °C veya termal kapı |
| İlk satın alma | 46:58–63:39 |
| Görsel | MCU'nun üstüne alüminyum kanatlı soğutucu sprite'ı. Isı dalgası animasyonu belirgin şekilde azalır. |

### 8.2 Active Cooling (`active_cooling`)

> *"Add a fan. Much better cooling, but the fan needs power too."*

| | |
|---|---|
| Kategori / Era | Cooling · Infrastructure · Era 2 · Ön koşul: Heat Sink |
| Level name | Cooling Fan |
| Maliyet | 4M |
| Etki | Termal direnç ×0,45: 82,5 → 37,1 °C/W. Termal bütçe 727 → 1.616 mW. |
| Tüketim | **+150 mW sabit güç** (fan) |
| Trade-off | Isıyı çözer ama güç bütçesinden yer. Zayıf beslemeyle alınırsa güç darboğazını tetikler (kurulum kapısı: sabit güç ≤ %70). |
| Görünür olur | Heat Sink sahibi ve sıcaklık > 75 °C |
| İlk satın alma | 67:56–81:53 |
| Görsel | Soğutucunun üstünde 4 kareli dönen fan. Dönüş hızı sıcaklıkla orantılı. |

---

## 9. Reliability

### 9.1 Watchdog Timer (`watchdog_timer`)

> *"A hardware watchdog resets the system if it ever hangs. It keeps running while you are away."*

| | |
|---|---|
| Kategori / Era | Reliability · Infrastructure · Era 1 |
| Maliyet | 15.000 |
| Etki | Offline verimlilik %50 → %75 |
| Tüketim | %0,5 CPU yükü (watchdog'u besleme), +0,5 KB flash |
| Trade-off | Online gelire katkısı yok, hatta −%0,5. Değeri tamamen offline. Kart bunu açıkça yazar: "Offline income ×1.5". |
| Görünür olur | İlk offline dönüşü veya 10.000 kredi |
| İlk satın alma | 66:04–85:36 (botlar offline'ı modellemediği için geç alıyor. İnsan oyuncu ilk ara vermeden önce alacaktır.) |
| Görsel | Kartta küçük "WDT" LED'i kalp atışı gibi yanıp söner. Offline dönüş ekranında "Watchdog kept the system alive" satırı. |

---

## 10. Kataloğun bilinen sorunları

Detaylar ve olası çözümler: [BALANCING.md §5](BALANCING.md).

| Konu | Durum |
|---|---|
| Flash Expansion L1/L2 hiçbir zaman anlık gelir getirmiyor | Tasarım gereği (enabler). UI "Unblocks" listesi şart. |
| SPI L2 hiçbir stratejide anlık gelir getirmiyor | MVP sonunda haberleşme artık darboğaz değil (CPU bağlıyor). L2 ileri çağların (çok çekirdek) hazırlığı. Kaldırılabilir veya Era 3'e taşınabilir ([DECISIONS.md](DECISIONS.md) OD-11). |
| Watchdog yalnızca offline değerli | Tasarım gereği. Botlar offline'ı modellemiyor. |
| SPI L1 termal sınırda −%44 | Bilinçli trade-off ama sert. Preview uyarısı zorunlu. Gerekirse SPI gücü 120 → 80 mW yapılabilir. |
| İçerik ~85. dakikada bitiyor | MVP hedefi (30–60 dk) aşıldı. Sonrası Era 3+ içeriği. |
