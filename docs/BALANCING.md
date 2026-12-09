# Firmware Architect: Balancing Report

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **§0 (tam oyun):** `tools/balance/` oyunun gerçek kodu (`src/core`) üzerinde çalışır. Son çalıştırma 2026-12-07, 16/16 kontrol geçti.
> **§1–7 (Phase 0 kaydı):** `prototype/balance-model` ile yapılan ilk ayar. Era 1–2 sayıları hâlâ geçerli: golden test,
> oyun içeriğinin Era 1–2'de referans modelle birebir aynı sonucu verdiğini doğruluyor.
> **§0.9 (son görev):** `tools/balance/mission.ts`, 2026-12-09, 7/7 kontrol geçti.
> Bütün sayılar bot simülasyonu çıktısıdır. **Gerçek oyuncu verisi değildir.**

---

## 0. Tam oyun (v1.0)

### 0.1 Pacing (×1, gerçek zaman, olaylar kapalı)

`npm run balance` çıktısı. Bütün botlar aynı satın alma kuralını kullanır, yalnızca seçimleri farklıdır
(bot tanımları: `tools/balance/bots.ts`, stratejiler §2'deki gibi). Araştırmayı her bot en ucuz uygun düğümden başlatır.

| Bot | Era 2 | Era 3 | Era 4 | Era 5 | Era 6 | Bitiş | En uzun bekleme | Alım |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| greedy-active (4 tık/sn) | 23:42 | 1:14 | 2:51 | 4:10 | 6:08 | **7:39** | 17:19 | 211 |
| greedy-noclick | 25:31 | 1:16 | 2:53 | 4:12 | 6:10 | **7:41** | 17:19 | 211 |
| bottleneck-solver | 25:24 | 1:23 | 3:30 | 5:51 | 7:53 | 9:33 | 17:38 | 212 |
| hardware-first | 23:05 | 1:20 | 3:02 | 4:18 | 6:19 | 7:52 | 18:35 | 211 |
| firmware-first | 26:46 | 1:21 | 3:07 | 4:24 | 6:34 | 8:00 | 18:59 | 210 |
| cheapest-first | 39:20 | 2:15 | 5:01 | 7:59 | 11:04 | 13:03 | 19:18 | 219 |
| idle-15min (15 dk'da bir bakar) | 50:00 | 2:20 | 5:05 | 6:50 | 9:35 | 11:50 | 30:00 | 208 |
| random #1–#4 | 1:14–1:54 | 3:20–4:12 | 6:46–8:49 | 9:45–12:13 | 12:35–15:05 | 14:42–17:17 | 20:50–55:18 | 215–218 |
| max-gain (bilgi amaçlı) | 2:30 | 6:12 | 8:47 | 10:12 | 14:18 | bitiremez | 2:01:00 | 179 |

Süreler dk:sn (Era 2) ve sa:dk (diğerleri). Gelir örnekleri (greedy-noclick): 1. dk 6/sn, 15. dk 605/sn, 1. saat 17,8K/sn,
4. saat 139M/sn. Oyun sonunda gelir ~26T/sn, toplam ~10¹⁶ kredi.

**Okuma:** Bilinçli stratejiler (greedy, solver, hardware-first, firmware-first) 7,5–9,5 saatte bitiriyor. Donanım ve
firmware öncelikli iki zıt strateji arasında fark %2. Tek dominant strateji yok, ikisi de uygulanabilir (spec §32).
Rastgele alım yapan botlar bile 17 saatte bitiriyor: kalıcı kilitlenme yok (spec §31).

### 0.2 Hızlar (greedy-noclick)

| Hız | Era 2 | Era 3 | Era 4 | Era 5 | Era 6 | Bitiş | En uzun bekleme |
|:-:|--:|--:|--:|--:|--:|--:|--:|
| ×1 | 25:31 | 1:16 | 2:53 | 4:12 | 6:10 | 7:41 | 17:19 |
| ×3 | 8:30 | 25:31 | 57:52 | 1:24 | 2:04 | 2:34 | 8:03 |
| ×10 | 2:33 | 7:39 | 17:21 | 25:14 | 37:18 | 46:22 | 2:24 |

Süreler gerçek zamandır. Hız yalnızca zamanı çarptığı için bitiş süresi hızla neredeyse tam bölünüyor. Başlangıç
ekranındaki tahminler (×1 8–13 sa, ×3 2,5–4,5 sa, ×10 45–80 dk) bilinçli ve yavaş botların aralığından geliyor.

### 0.3 Çağlara göre (greedy-noclick)

| Çağ | Süre | Alım (anlık kazançsız) | En uzun bekleme | Bağlayıcı kaynakta geçen süre |
|---|--:|--:|--:|---|
| 1 Bare Metal | 25:31 | 40 (13) | 4:08 | yok %68, CPU %28, bus %3 |
| 2 Advanced MCU | 51:02 | 43 (19) | 8:23 | yok %56, bus %17, CPU %17, sıcaklık %6 |
| 3 Real-time | 1:37 | 50 (18) | 10:28 | CPU %38, yok %38, sıcaklık %16, RAM %5 |
| 4 Distributed | 1:18 | 14 (5) | 14:50 | sıcaklık %54, CPU %42, güç %3 |
| 5 High-performance | 1:58 | 34 (9) | 17:12 | yok %55, bellek bant genişliği %39, CPU %6 |
| 6 Intelligent | 1:30 | 30 (5) | 17:19 | bellek bant genişliği %60, hızlandırıcı %21, yok %19 |

"Yok" talep sınırlı demektir: bütün kapasiteler yetiyor, daha fazla workload almak gerekiyor. Her çağın kendi baskın
darboğazı var (CPU → bus/CPU → CPU/ısı → ısı/CPU → bellek bant genişliği → bellek bant genişliği/hızlandırıcı).
"Anlık kazançsız" alımlar headroom ve enabler'lardır (bir sonraki darboğazı açarlar).

### 0.4 Sistem olayları (greedy-noclick, ×1)

| Olaylar | Era 4 | Bitiş | Görülen olay | 4. saat geliri |
|---|--:|--:|--:|--:|
| kapalı | 2:53 | 7:41 | 0 | 139M/sn |
| oluşur, çözülmez | 2:57 | 7:45 | 13 | 110M/sn |
| oluşur, ~10 sn'de elle çözülür | 2:57 | 7:45 | 14 | 110M/sn |

Olaylar bitiş süresini %1'den az uzatıyor. Ceza değil, sistemin zayıf noktasını gösteren bir işaret olarak tasarlandı (D-034).

### 0.5 Denge kontrolleri (`npm run balance -- checks`)

| Kontrol | Eşik | Sonuç |
|---|---|---|
| İlk satın alma | ≤ 15 sn | 0:10 |
| İlk darboğaz | ≤ 5 dk | 1:35 |
| Era 2 | ≤ 40 dk | 25:31 |
| Era 4 (spec: 5 saatte belirgin evrim) | ≤ 5 sa | 2:53 |
| Oyun bitirilebilir (×1, bilinçli oyuncu) | ≤ 18 sa | 7:41 |
| Aktif stratejilerde en uzun bekleme (6 bot) | ≤ 20 dk | 17:19–19:18 |
| Idle oyuncuda en uzun bekleme | ≤ 45 dk | 30:00 |
| Rastgele botlarda kilitlenme yok (4 bot) | bitirir | 14:42–17:17 |

### 0.6 Bilinen konular

- **Otomasyon yükseltmelerini hiçbir bot almıyor** (Bottleneck Analyzer, auto-buyer'lar, Fault Recovery, Research
  Automation, Autonomous Optimization). Botlar anlık gelir artışına bakıyor, bunlar konfor yükseltmeleri. Oyuncu
  davranışını ölçmek playtest işi.
- **Geç çağlarda bekleme uzuyor** (Era 5–6'da 17 dk). Idle oyun için kabul edilebilir, aktif oyuncu ×3 veya ×10 seçebilir.
- **Prestij döngüsü ölçülmedi.** 2. nesil ve sonrası için bot yok. Perk'ler testli ama nesil süreleri bilinmiyor.
- **Max-gain botu bitiremiyor:** her zaman en büyük gelir artışını alan naif strateji ucuz altyapıyı atlıyor. Bu bilinçli:
  oyun "yalnızca geliri artıranı al" stratejisini cezalandırıyor, darboğaz düşüncesini ödüllendiriyor.

---

### 0.9 Son görev: Final Mission "Carrington" (2026-12-09)

`npm run balance:mission` (tablo), `-- checks` (kontroller), `-- trace <bot>` (fırtına izi), `-- fixture` (tamamlanmış
sistem kaydını yeniden üretir). Botlar `tests/fixtures/complete-save.json`'dan başlar (greedy-noclick, 7:41'de bitmiş
sistem, gelir 26,1T/sn), gerçek kredi ve araştırma süresiyle hazırlanır ve fırtınayı ×1'de uçar.

| Bot | Hazırlık | Düğüm | Not | Bilim | Safe Mode | Min. Integrity | Elle komut | Harcama |
|---|--:|:-:|:-:|--:|:-:|--:|--:|--:|
| prepared | 18:15 | 4 | S | %95 | 0 | 47 | 9 | 21,5 Qa |
| unprepared | 9:20 | 8 | C | %76 | 3 | 1 | 24 | 11,5 Qa |
| hands-off | 25:30 | 4 | S | %99 | 0 | 98 | 0 | 26,5 Qa |
| minimal | 5:30 | 5 | B | %76 | 2 | 0 | 22 | 5,5 Qa |
| hardened | 21:45 | 4 | A | %88 | 0 | 42 | 7 | 27,0 Qa |
| big-probe | 29:45 | 8 | S | %93 | 0 | 1 | 12 | 39,5 Qa |
| slow-hands | 15:05 | 4 | S | %94 | 0 | 15 | 9 | 16,5 Qa |

Kontroller: makul hazırlık ≤ 45 dk; `prepared` ilk denemede ≥ B; `unprepared` 1–3 Safe Mode ile biter; `hands-off`
≥ A; `minimal` S alamaz; `prepared` ile `hands-off` arası ≤ 15 puan; her bot biter. 12 tohumda `prepared` ve
`hands-off` 12/12 S, `hardened` 12/12 A (kalkanın ısı bedeli güvenli konumda saati kısıyor: bilinçli trade-off).

Ayar geçmişi: hedefe göre not büyük sondalara bedava S veriyordu → sakin referansa göre not (D-050); güvenli konumda
ısı etkisizdi → ortam +90 °C; SSR'da kalan veri notu %89'da kesiyordu → fırtına sonunda sayılır; tek tohumda şanslı
hazırlıksız bot → Safe Mode kademe cezası; SEU/SEFI tehlikesi ×1,2, SEL hasarı 1,5 → 1,0, Safe Mode zayıflaması
%10/%30 → %15/%45 (hazırlıksız sondayı 3–5 yerine 2–4 Safe Mode'a indirdi).

# Phase 0 kaydı

Aşağıdaki bölümler Phase 0'da `prototype/balance-model` ile yazıldı. Era 1–2 için hâlâ geçerli, Era 3+ hedefleri
(§1.1'deki ❌ satırları) tam oyunla karşılandı (§0).


## 1. Hedefler ve sonuçlar

### 1.1 Spec §28 hedefleri

| Süre | Spec hedefi | Ölçüt | Simülasyon (greedy-noclick · bilinçli strateji aralığı) | Durum |
|---|---|---|---|:-:|
| İlk 15 sn | İlk gelir ve geliştirme hedefi | İlk alım | 0:10 · tıklayarak 0:01 | ✅ |
| İlk 1 dk | Birden fazla geliştirme | Alım sayısı @60 sn | 4–6 · tıklayarak 10 | ✅ |
| İlk 5 dk | İlk anlamlı darboğaz | İlk darboğaz (eff < %95) | 1:35 · 0:51–2:30 | ✅ |
| İlk 15 dk | Donanım ve firmware arasında seçim | CPU/UART (1:35–10:00), bellek (14:17) kararları | UART/Clock ↔ Polling/Interrupt, SRAM ↔ Buffer Opt. | ✅ |
| İlk 30 dk | Yeni teknoloji aşaması | Era 2 (32-bit MCU) | 25:31 · 23:05–26:46 | ✅ |
| İlk 1 saat | Birden fazla kaynak türünü yönetme | 5 kaynağın hepsi bağlamış mı? | CPU 1:35 · comms 9:25 · memory 14:17 · thermal 46:04 · power 47:23 | ✅ |
| İlk 5 saat | Belirgin sistem evrimi | — | İçerik ~85 dk'da bitiyor | ❌ MVP dışı (OD-10) |
| İlk 24 saat | Uzun vadeli teknoloji hedefleri | — | — | ❌ Phase 7 |

### 1.2 İç hedefler

| Hedef | Eşik | Sonuç | Durum |
|---|---|---|:-:|
| Aktif oyuncuda iki alım arası en uzun boşluk | ≤ 10 dk | 5:54–7:52 (bilinçli stratejiler) | ✅ |
| Idle oyuncuda (15 dk'da bir bakan) en uzun boşluk | ≤ 20 dk | 15:12 | ✅ |
| Hiçbir oyuncu kalıcı takılmaz (rastgele dahil) | ≤ 20 dk boşluk | 15 koşunun hepsi geçti | ✅ |
| Üretim alımı geliri düşürmez | ≥ −%5 | En kötü −%2,96 | ✅ |
| En az iki strateji uygulanabilir | Era 3'e ulaşma | hardware-first 77:41 · firmware-first 75:56 | ✅ |
| Tek dominant strateji yok | Era 3 farkı | 4 bilinçli strateji 71:35–80:04 (±%6) | ✅ |
| Era 3 (RTOS) | 60–90 dk | 71:35–80:04 | ✅ |

---

## 2. Strateji botları

Spec §28.2'deki stratejilere idle, rastgele ve tıklayan oyuncu eklendi. Bütün botlar aynı kuralla satın alır:
kurulum kapısına takılan aday seçilemez.

| Bot | Karar kuralı | Spec §28.2 karşılığı |
|---|---|---|
| `greedy-active` | `greedy-noclick` + ilk 10 dk saniyede 4 tık | — (aktif oyuncu) |
| `greedy-noclick` | En küçük `bekleme + maliyet/Δgelir` skoru. Anlık kazançsız (enabler) alımlar için 2 adımlı lookahead. %5'ten fazla gelir kaybını basamak olarak kabul etmez. | "En iyi yatırım geri dönüş süresini seç" |
| `bottleneck-solver` | Bağlayıcı kapasiteyi artıran en ucuz alım. Darboğaz yoksa en ucuz üretim, yoksa greedy. | "Aktif darboğazı çöz" |
| `hardware-first` | Greedy, firmware benzeri yükseltmelerin skoru ×4 | "Donanım öncelikli ilerle" |
| `firmware-first` | Greedy, donanım yükseltmelerinin skoru ×4 | "Firmware öncelikli ilerle" |
| `cheapest-first` | Geliri %5'ten fazla düşürmeyen en ucuz alım | "En ucuz geliştirmeyi satın al" |
| `idle-15min` | İlk 5 dk aktif, sonra 15 dk'da bir bakar, alabildiğini alır | — (idle oyuncu) |
| `max-gain` *(naif, bilgi amaçlı)* | Maliyeti yok sayar, en büyük Δgelir'i bekler | "En yüksek gelir artışını sağlayanı satın al" |
| `random#1…8` | Tohumlu rastgele. ~10 dk içinde alınabilecek olanlara öncelik verir, seçtiğini bitirene kadar bekler. | — (deadlock testi) |

---

## 3. Sonuçlar

### 3.1 Pacing (gelir, kredi/sn)

| Bot | İlk alım | Alım @60 sn | İlk darboğaz | Era 2 | Era 3 | @1 dk | @5 dk | @15 dk | @30 dk | @60 dk | @90 dk | @120 dk | Max boşluk | Alım |
|---|---|:-:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|:-:|
| greedy-active | 0:01 | 10 | 2:01 | 23:42 | 71:35 | 22,5 | 185 | 605 | 1.613 | 17,8K | 57,3K | 57,3K | 7:29 | 89 |
| greedy-noclick | 0:10 | 4 | 1:35 | 25:31 | 73:24 | 6,0 | 112 | 605 | 1.613 | 17,8K | 57,3K | 57,3K | 7:29 | 89 |
| bottleneck-solver | 0:10 | 6 | 0:51 | 25:24 | 80:04 | 7,2 | 96 | 448 | 1.966 | 15,2K | 57,3K | 57,3K | 5:54 | 89 |
| hardware-first | 0:10 | 4 | 1:35 | 23:05 | 77:41 | 6,0 | 95 | 403 | 1.966 | 17,8K | 57,3K | 57,3K | 7:52 | 89 |
| firmware-first | 0:10 | 4 | 1:08 | 26:46 | 75:56 | 6,0 | 77 | 403 | 1.613 | 17,7K | 57,3K | 57,3K | 7:30 | 89 |
| cheapest-first | 0:10 | 6 | 2:30 | 39:20 | — | 6,0 | 48 | 269 | 538 | 5.292 | 8.467 | 23,7K | 5:10 | 84 |
| idle-15min | 0:10 | 4 | 1:35 | 50:00 | — | 6,0 | 112 | 112 | 403 | 1.613 | 14,2K | 43,4K | 15:12 | 81 |
| max-gain (naif) | 0:10 | 1 | — | — | — | 2,0 | 3,0 | 10,8 | 15,1 | 15,1 | 15,1 | 15,1 | 96:36 | 6 |

Rastgele botların 120. dakikadaki geliri: 1.479 · 1.361 · 806 · 538 · 907 · 806 · 2.117 · 1.411. Hepsi ilerliyor ama yavaş.

Gelir eğrisi kabaca her 15 dakikada ×2,5–3 büyüyor (605 → 1.613 → 17,8K → 57,3K). 85. dakikadan sonra düz, çünkü içerik tükeniyor (§5.6).

### 3.2 Bağlayıcı kaynakta geçen süre (Era 3'e veya 90. dakikaya kadar)

| Bot | none | CPU | Comms | Thermal | Memory | Power |
|---|---:|---:|---:|---:|---:|---:|
| greedy-noclick | %58 | %21 | %13 | %4 | %2 | %1 |
| bottleneck-solver | %50 | %29 | %13 | %1 | %4 | %2 |
| hardware-first | %66 | %16 | %9 | %3 | %3 | %3 |
| firmware-first | %35 | %38 | %19 | %4 | %3 | %1 |
| idle-15min | %53 | %19 | %17 | — | — | %11 |

"none" = talep sınırlı (üretim alımı zamanı). Bu sürenin büyük kısmı alımlar arasındaki kısa aralıklardır.

---

## 4. Strateji bulguları

1. **Dominant strateji yok.** Bilinçli stratejiler (tıklayan greedy dahil) Era 3'e 71:35–80:04 aralığında ulaşıyor. Firmware-first daha uzun süre CPU darboğazında yaşıyor (%38) ama Era 3'e hardware-first'ten önce varıyor.
2. **Darboğaz çözücü erken geride kalır, sonra yakalar.** 15. dakikada greedy'nin gerisinde (448'e karşı 605), 30. dakikada hardware-first ile birlikte en yüksek (1.966). Çünkü en iyi payback'i değil, en ucuz çözümü seçiyor.
3. **En ucuzu almak tuzaktır ama kilitlemez.** Era 2 39:20, 120 dakikada Era 3 yok. Ucuz ama değersiz seviyelere para harcıyor.
4. **Idle oyun uygulanabilir.** 15 dakikada bir bakan oyuncu Era 2'ye 50. dakikada ulaşıyor. Tasarlandığı gibi daha yavaş ama ilerliyor.
5. **Tıklama ilk dakikayı hızlandırır, sonra önemsizleşir.** Era 2 ~2 dk önce. 15. dakikadan sonra gelir farkı yok.
6. **Naif "en büyük kazanç" stratejisi bir UI dersi verdi.** 23:40'tan itibaren 100.000'lik bir aşamayı (1,8 saatlik bekleme) bekliyor. Bu sırada 49 kredilik ve +5/sn getiren alımlar orada duruyor. Ekonomik bir kilitlenme değil (gelir pozitif, sonunda alır). Ama mağaza **payback** ve **ready in** göstermezse oyuncu bu tuzağa düşebilir. → [ART_DIRECTION.md §G.3](ART_DIRECTION.md). Ayrıca progressive disclosure, pahalı hedefleri erkenden göstermediği için bu tuzağı küçültür.
7. **Alımların %38'i anlık gelir getirmiyor** (greedy-noclick: 89 alımın 34'ü). Bunlar headroom (bir sonraki darboğazı önleyen kapasite) ve enabler (kapı açan) alımlar. Sistemik tasarım için doğal ama hissiyat riski taşıyor (A.2 #3) → OD-16.

---

## 5. Bilinen sorunlar ve ayar kolları

| # | Sorun | Etki | Ayar kolu / öneri |
|---:|---|---|---|
| 5.1 | **Bellek ve güç kısa süre bağlıyor** (greedy'de %2 / %1) | İki kaynak türü "uğrayıp geçiyor" | SRAM L2/L3 artışlarını küçült veya Sensor Fusion'ın RAM ekini artır. Power Supply L1'i 400 mW yap. Playtest'te "bellek kararı" hissedilmiyorsa uygulanır. |
| 5.2 | Anlık kazançsız alımlar (%38) | "Boşa para" hissi | UI (OD-16). Denge tarafında küçük anlık bonuslar (ör. SRAM'in +%1 değer) **önerilmez**, çünkü modelin dürüstlüğünü bozar. |
| 5.3 | **SPI L1 termal sınırda −%44** (hardware-first, 55:37) | Sert sürpriz | Preview uyarısı zorunlu. Gerekirse SPI gücü 120 → 80 mW veya SPI'a Heat Sink ön koşulu. |
| 5.4 | Termal sınırda PLL L10 −%3,8 | Bilinçli ders (S8) | Uyarı metni "Better first: Power Management · Active Cooling". |
| 5.5 | SPI L2 hiçbir zaman kazanç getirmiyor. Flash Expansion saf enabler. Watchdog yalnızca offline. | Ölü veya görünmez değer | OD-11 (SPI L2 → Era 3), "Unblocks" ve "Offline ×1.5" etiketleri |
| 5.6 | **İçerik ~85. dakikada bitiyor.** Gelir 57.300/sn'de düzleşiyor (168 MHz CPU bağlıyor). | 5 sa/24 sa hedefleri yok | OD-10. Era 3+ (çok çekirdek) bu tavanı aşar. |
| 5.7 | Botlar offline dönüşü modellemiyor | Watchdog'un ve idle döngünün değeri ölçülmedi | Phase 3'te "8 saat offline + 30 dk aktif" günlük döngü botu eklenmeli |
| 5.8 | Greedy bot geç oyunda şüpheli basamak alımları yapıyor (ör. PLL L10 + Power Management ile +5,6/sn için 3,4M) | Bot artefaktı, oyun sorunu değil | İnsan verisiyle karşılaştırılacak (Phase 6) |
| 5.9 | Bloklayan modda güç clock tavanı CPU'nun hemen üstünde. Waterfall küçük bir "power" kaybı gösteriyor (S3: 762 ops/s). | Teşhiste kafa karıştırabilir | UI, güç ve termal basamaklarını clock tavanı olarak etiketler ("Power allows up to 46 MHz") |

**Genel ayar kolları:**

| Kol | Nerede | Etkisi |
|---|---|---|
| Maliyet tabloları ve büyüme katsayıları | `content.ts` `cost` | Tempo. Bütün maliyetler ×k → no-click zaman ekseni tam olarak ×k. |
| Aşama değer çarpanları | `processing_task` | Gelir büyümesi ve "değer yoğunluğu" kararı |
| Platform sınırları (`mcu.*MaxLevel`) | `BASE`, `mcu_32bit` | Era 1'in nerede tıkandığı ve Era 2 "patlaması" |
| Güç ve ısı sabitleri (`nJPerCycle`, `voltPerClockLevel`, `rth`, besleme) | `BASE`, ilgili yükseltmeler | Era 2 ortasındaki güç/termal sıkışmanın zamanı ve sertliği |
| Kurulum kapısı eşikleri (%85, %70) | `model.ts` | Ön koşulların sıkılığı |
| Tıklama yüzdesi (%2) | `model.ts` | Aktif oyun avantajı |

---

## 6. Ayar geçmişi (Phase 0)

| # | Gözlem (simülasyon) | Değişiklik |
|---:|---|---|
| 1 | İçerik ~33. dakikada tükeniyordu. Era 2 9. dakikadaydı. | Maliyetler yeniden yapılandırıldı, kapasite sıçramaları küçültüldü, platform sınırları (`maxLevelStat`) eklendi |
| 2 | İşleme aşamaları CPU darboğazında geliri düşürüyordu (L4 −%2, FFT −%22) | Değer/döngü oranları yeniden ayarlandı. Kural: CPU darboğazında bile net pozitif (D-018). |
| 3 | SPI termal throttling ile geliri −%90 düşürüyordu | Termal ve güç kurulum kapıları (%70) eklendi (D-008). SPI gücü 120 mW. |
| 4 | Rastgele bot pahalı bir sonraki seviyede takılıyordu | Bot hatası düzeltildi (seçilen seviye takibi) |
| 5 | Idle bot ilk dakikalarda hiç almıyordu | Idle bot ilk 5 dk aktif oynuyor (gerçekçi davranış) |
| 6 | 32-bit MCU CPU'yu aşırı büyütüyordu | Taban 16 MHz, adım 0,95, mimari ×0,4 |
| 7 | Flash hiç kapı olmuyordu | Temel firmware 18 KB, 32-bit flash 64 KB, Era 2 firmware maliyetleri büyütüldü |
| 8 | Era 2'nin sonunda ölü içerik vardı | 32-bit gücü ↑ (2,0 nJ, voltaj %10), FFT bayt ×2, UART 230400'de sınırlandı (D-016). SPI L3, Power Supply L4, Active Cooling L2, Flash L3/L4 kaldırıldı. |
| 9 | UART sınırından sonra boşluklar 25–34 dk'ya çıktı (FFT 12M beklemesi) | FFT maliyeti 12M → 8M. Stall metriği artık içerik bittikten sonraki boşluğu saymıyor. |
| 10 | `20000 × 1,6²` → 51.201 (float artefaktı) | Maliyet formülüne epsilon (D-023). Denge sonuçları değişmedi. |
| 11 | Spec §28.2'deki "en yüksek gelir artışı" stratejisi eksikti | Naif `max-gain` botu eklendi (bilgi amaçlı, stall kontrolünden muaf) |

---

## 7. Nasıl çalıştırılır

Tam oyun (§0) için:

```bash
npm run balance                     # pacing tablosu (§0.1) ve çağlara göre özet
node tools/balance/run.ts speed     # ×1 / ×3 / ×10 (§0.2)
node tools/balance/run.ts eras      # çağ başına bağlayıcı kaynak ve boşluklar (§0.3)
node tools/balance/run.ts events    # olay etkisi (§0.4)
node tools/balance/run.ts checks    # kontroller (§0.5), başarısızsa çıkış kodu 1
node tools/balance/run.ts log       # greedy-noclick satın alma ve araştırma günlüğü
node tools/balance/run.ts unused    # hiçbir botun almadığı seviyeler
node tools/balance/run.ts moments   # her çağ başındaki snapshot
```

Phase 0 referans modeli için:

```bash
cd prototype/balance-model
node sim.ts pacing     # tablo 3.1 ve 3.2
node sim.ts log        # greedy-noclick satın alma günlüğü (payback ve binding ile)
node sim.ts moments    # kilit anlardaki snapshot'lar (SIMULATION_MODEL §13)
node sim.ts catalog    # her yükseltme seviyesinin ilk alım zamanı
node sim.ts whatif     # ilk darboğazdaki what-if tablosu
node sim.ts checks     # property kontrolleri (başarısızsa exit code 1)
node sim.ts speed      # oyun hızı ayarı (×1 / ×3 / ×10) karşılaştırması
```

Node ≥ 22.18 gerekir (TypeScript dosyalarını derlemeden çalıştırır). Bağımlılık yok.
**Bir sayıyı değiştirdikten sonra** `checks` yeniden çalıştırılmalı. `pacing` ile bu rapordaki tablo karşılaştırılmalı. Değişiklik, nedeniyle birlikte §6'ya eklenmeli.
