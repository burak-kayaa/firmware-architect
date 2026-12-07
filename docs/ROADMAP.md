# Firmware Architect: Roadmap

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **Kapsam:** H. Roadmap. §0 güncel durum ve sonraki işler. Altındaki bölümler Phase 0'da yazılan MVP planıdır (kayıt).
> Kullanıcı MVP yerine tam oyunu istediği için plan farklı yürüdü: fazlar sırayla ama tek seferde, oyuncu testi
> kapıları olmadan yapıldı (D-024). Playtest'ler bu yüzden hâlâ önümüzde.

---

## 0. v1.0 durumu

| Faz (spec §30) | Durum | Not |
|---|:-:|---|
| Phase 0: Design & Architecture | ✅ | A–I dokümanları, referans denge modeli |
| Phase 1: Core Incremental Prototype | ✅ | Saf `core` katmanı, kayıt, testler |
| Phase 2: Embedded Simulation | ✅ | Constraint ladder, CPU zaman çubuğu, kaynaklar, teşhis. **Playtest #1 yapılmadı.** |
| Phase 3: Content & Progression | ✅ | 6 çağ, 87 yükseltme, araştırma, disclosure. **Playtest #2 yapılmadı.** |
| Phase 4: Pixel Art & Visual System | ✅ | Koddan çizilen kart, beş aşama, animasyonlar, 7 maske rengi |
| Phase 5: Polish & Player Experience | ✅ | What-if, offline raporu, ayarlar, ses, erişilebilirlik, duyarlı tasarım |
| Phase 6: Balancing & Release Prep | ◐ | Bot dengesi ve kontroller ✅, e2e ✅, PWA ve tek dosya ✅. Oyuncu testi, tarayıcı çeşitliliği ve yayın ❌ |
| Phase 7: Expansion | ◐ | Otomasyon, prestij, tam başarımlar, Era 4–6, araştırma ağacı, müzik ✅. Turbo Boost, masaüstü, yerelleştirme ❌ |

### Sonraki işler (önerilen sıra)

1. ~~**Commit ve yayın**~~ ✅ GitHub Pages: https://burak-kayaa.github.io/firmware-architect/ (`main`'e push → otomatik deploy).
2. **Tarayıcılar:** Firefox, Safari (macOS ve iOS) ve Android Chrome'da deneme. PWA kurulumu ve WebAudio kilidi özellikle.
3. **Playtest #1 (spec §29 hipotezi):** gömülü sistem bilmeyen 5+ oyuncu, ilk 30 dakika. Ölçüt: darboğazı yardımsız teşhis
   edebiliyor mu, hangi hızı seçiyor, nerede bırakıyor.
4. **Uzman incelemesi:** 2+ gömülü yazılımcı mekanikleri ve ansiklopediyi okusun.
5. **Prestij dengesi:** 2. ve 3. nesil için bot ekleyip nesil sürelerini ölçmek.
6. **Yerelleştirme altyapısı:** metinleri tabloya taşımak, sonra Türkçe (OD-15).
7. **İsteğe bağlı:** Turbo Boost (OD-03), iki adımlı what-if (OD-16), masaüstü paketleme.

---

# Phase 0 planı (kayıt)

> Aşağıdaki bölümler Phase 0'da yazılan MVP planıdır. Süreler tek geliştirici için kaba göreli büyüklüklerdir
> (S ≈ 2–4 gün, M ≈ 1–2 hafta, L ≈ 2–4 hafta).

## Genel bakış

```text
Phase 0  Design & Architecture        ██ (bitti, onay bekliyor)
Phase 1  Core Incremental Prototype   ███        M   → oynanabilir metin arayüzü, kayıt
Phase 2  Embedded Simulation (UI)     ███        M   → darboğazlar görünür  ◆ Playtest #1: HİPOTEZ TESTİ
Phase 3  Content & Progression        ███        M   → disclosure, çağlar, 30–60 dk deneyim ◆ Playtest #2
Phase 4  Pixel Art & Visual System    ██████     L   → kart, sprite'lar, animasyon, evrim
Phase 5  Polish & Player Experience   █████      L   → teşhis, offline, ayarlar, ses, erişilebilirlik
Phase 6  Balancing & Release Prep     ████       M   → playtest'ler, kabul testleri, release ◆ MVP
Phase 7  Post-MVP Expansion           …              → yalnızca hipotez doğrulanırsa
```

**Kritik yol:** 0 → 1 → 2 → (go/no-go) → 3 → 4/5 (paralel yürüyebilir) → 6.
**Go/no-go kapısı:** Phase 2 sonundaki Playtest #1. Hipotez (spec §29) desteklenmezse sanat (Phase 4) başlamadan önce core loop yeniden tasarlanır.

---

## Phase 0: Design & Architecture ✅ (onay bekliyor)

| | |
|---|---|
| **Çıktılar** | `docs/` altında A–I dokümanları, çalıştırılabilir denge modeli (`prototype/balance-model`), 25 yükseltmelik katalog, karar kaydı |
| **Giriş** | Master prompt (`docs/BRIEF.md`) |
| **Çıkış kriterleri** | ☐ Kullanıcı A–I'yı inceledi · ☐ D-010 (stack) onaylandı · ☐ OD-01…OD-16 kararlaştırıldı veya önerileri kabul edildi · ☑ Denge kontrolleri geçiyor (`node sim.ts checks`) |
| **Riskler** | Tasarımın kâğıt üstünde iyi, oynanışta sıkıcı olması → Phase 2 playtest'i bunun için var |

## Phase 1: Core Incremental Prototype (M)

| | |
|---|---|
| **Kapsam** (spec §30) | Game State · Game Loop · Currency · Passive Income · Manual Processing (USER butonu) · Upgrade Purchasing · Upgrade Pricing · Save System · temel arayüz |
| **Bu tasarımdaki farkı** | Simülasyon core'u (`computeStats`, `evaluate`, gates) Phase 1'de **olduğu gibi taşınır**. Prototip zaten doğrulandığı için "düz clicker" ekonomisi yazıp atmak gereksiz. Phase 1 ekonomiyi ve kalıcılığı, Phase 2 simülasyonun **görünür** hâlini kurar. |
| **Görevler** | `git init` · Vite + TS (strict) + Preact + signals + Vitest iskeleti · `src/core/sim` portu · prototipten golden JSON dışa aktarımı ve golden testler · content doğrulama testi (stat adı yazım hatası dahil) · reducer (tick/click/purchase) · pricing ve purchase hataları · localStorage kayıt (ana + yedek), autosave, versiyon alanı · sayı biçimlendirici · düz HTML mağaza listesi ve kredi/gelir gösterimi |
| **Giriş kriterleri** | Phase 0 onaylı. Stack kesin. |
| **Çıkış kriterleri** | Tarayıcıda: kredi artıyor, USER butonu çalışıyor, 25 yükseltmenin hepsi doğru maliyet, ön koşul ve kapılarla alınabiliyor. Sayfa yenilenince ilerleme korunuyor. **Golden testler prototiple 1e-9 toleransla eşleşiyor.** |
| **Test kriterleri** | Spec §31 #1–7, #10, #18, #23 için unit testler yeşil. Determinizm ve tick bağımsızlığı property testleri yeşil. |
| **Bağımlılıklar** | Phase 0 |
| **Riskler** | Port sırasında formül kayması → golden testler. Erken UI cilası → bu fazda kasıtlı olarak düz HTML. |

## Phase 2: Embedded Simulation, görünür hâle getirme (M) ◆ Playtest #1

| | |
|---|---|
| **Kapsam** (spec §30) | Workload · CPU · Memory · Communication · Power · Thermal modelleri · Bottleneck Detection · Potential/Actual Income · Simulation Tests |
| **Ek (OD-12)** | Minimal **Constraint Ladder**, kaynak satırları (talep oranı + durum ikonları), **CPU zaman çubuğu**, kart üzerinde preview Δ'ları (gelir, bağlayıcı kapasite, payback), kurulum kapısı mesajları, gelir düşüren alım uyarısı |
| **Giriş kriterleri** | Phase 1 çıkışı |
| **Çıkış kriterleri** | Oyuncu placeholder grafiklerle 0'dan Era 2'ye oynayabiliyor. Her darboğaz ve kapı UI'da nedeniyle görünüyor. Spec §31'in simülasyon soruları (#8–9, #11–17, #24) testlerle yeşil. |
| **Playtest #1 (go/no-go)** | 5+ kişi (en az 2'si gömülü sistem bilmiyor), 30 dk, grafik yok. Ölçütler: (a) darboğaz anında oyuncu darboğazı ve en az bir çözümü **yardımsız** söyleyebiliyor (≥ %70). (b) "Bir sonraki alımı merak ettim" ifadesi (≥ 4/5). (c) 30 dk içinde bırakmak isteyen ≤ 1/5. **Başarısızlık durumunda** önce UI anlatımı, sonra core loop revize edilir. Sanat işi başlamaz. |
| **Bağımlılıklar** | Phase 1 |
| **Riskler** | Grafiksiz playtest'in eğlenceyi olduğundan düşük göstermesi → ölçütler anlaşılırlık ve merak odaklı, görsel tatmin değil |

## Phase 3: Content & Progression (M) ◆ Playtest #2

| | |
|---|---|
| **Kapsam** (spec §30) | İlk 20 (bizde 25) geliştirme · ön koşullar · unlock conditions · technology eras · progression balancing · ilk 30–60 dk deneyimi |
| **Görevler** | Progressive disclosure kuralları (`visibleWhen`, yapışkan `disclosed`) · teaser kartları · çağ geçişi akışı (32-bit, RTOS) ve emeklilik (`retiredBy`) · "What's this?" kartları (ilk panel açılışları) · milestone bildirimleri (MVP-lite, bonussuz) · bot simülatörünün `tools/balance`'a taşınması ve CI'da pacing bant testleri |
| **Giriş kriterleri** | Playtest #1 go kararı |
| **Çıkış kriterleri** | Yeni oyuncu ilk ekranda ≤ 3 metrik ve 2 kart görüyor. Paneller simülasyondaki tetik zamanlarına yakın açılıyor (±%30). Era 2 ~20–30 dk, Era 3 ~60–90 dk (bot bantları). Playtest #2'de oyuncuların ≥ %80'i Era 2'ye 40 dk içinde ulaşıyor. |
| **Test kriterleri** | Balance CI: 7 strateji botu + 8 rastgele bot, deadlock yok (≤ 20 dk boşluk), üretim alımı ≤ −%5, pacing bantları. Disclosure kuralları için unit testler. |
| **Bağımlılıklar** | Phase 2 |
| **Riskler** | Disclosure'ın fazla yavaş veya hızlı olması → playtest gözlemi ve telemetri (yalnızca yerel debug paneli, veri dışarı gitmez) |

## Phase 4: Pixel Art & Visual System (L)

| | |
|---|---|
| **Kapsam** (spec §30) | PCB Renderer · Pixel Art Assets · MCU/Sensor/Memory/Communication sprite'ları · Data Flow Animations · Upgrade Visual Effects · System Evolution |
| **Görevler** | `buildScene()` (saf, test edilebilir) · Canvas2D renderer ve tam sayı ölçekleme · atlas yükleyici · paket partikülleri (log ölçekli, ≤ 200) · LED'ler, kesme kıvılcımı, fan, ısı dalgası, darboğaz çerçevesi · kurulum pop-in'i · çağ geçiş sekansları · [ART_DIRECTION.md §G.8](ART_DIRECTION.md) P0 asset'leri |
| **Giriş kriterleri** | Phase 3 çıkışı (içerik dondurulmuş: hangi bileşenin çizileceği belli). Asset üretimi Phase 3 ile paralel başlayabilir. |
| **Çıkış kriterleri** | Her donanım yükseltmesi kartta fiziksel bir değişim, her firmware yükseltmesi davranışsal bir değişim üretiyor (sahne testleri). 7 evrim aşaması görülebiliyor. Orta seviye laptopta 60 FPS, < 2 ms/kare. Render kapatılınca simülasyon testleri etkilenmiyor. |
| **Test kriterleri** | Sahne testleri (her yükseltme → beklenen sahne öğesi) · FPS bağımsızlığı (render hızı gelir değiştirmiyor) · performans ölçümü |
| **Bağımlılıklar** | Phase 3 (içerik), asset üretimi |
| **Riskler** | **Sanat darboğazı** (en büyük takvim riski) → placeholder'larla oynanabilirlik korunur, P0/P1 ayrımı, tek atlas |

## Phase 5: Polish & Player Experience (L)

| | |
|---|---|
| **Kapsam** (spec §30) | Bottleneck Diagnostics (tam panel) · Upgrade Preview (what-if tablosu) · Offline Progression · Tooltips · Settings · Audio · Responsive Design · Performance Optimization · Accessibility |
| **Görevler** | Teşhis paneli (neden + çözümler + "watch next") · what-if karşılaştırma tablosu · offline dönüş ekranı ve Watchdog · Encyclopedia ("Game abstraction" notlarıyla) · ayarlar (sayı biçimi, reduced motion, desenler, onaylar, ses) · SFX seti (spec §26) · dar ekran sekme düzeni · klavye ve ekran okuyucu desteği · kayıt dışa/içe aktarma |
| **Giriş kriterleri** | Phase 3 çıkışı. Phase 4 ile paralel yürüyebilir. |
| **Çıkış kriterleri** | Spec §31 #16–22 testleri yeşil (preview, kayıt, offline, bozuk kayıt fuzz) · WCAG AA kontrast · klavyeyle tam oynanış · offline ödülü tek sefer |
| **Bağımlılıklar** | Phase 3, kısmen Phase 4 (görsel vurgu) |
| **Riskler** | Kapsam kayması (polish sonsuzdur) → çıkış kriterleri listesi dışında iş açılmaz |

## Phase 6: Balancing & Release Preparation (M) ◆ MVP

| | |
|---|---|
| **Kapsam** (spec §30) | Headless Economy Simulation · Playtesting · Bug Fixing · Save Compatibility · Performance Tests · Economic Balance · MVP Acceptance Tests · Release Build |
| **Görevler** | 8–10 kişilik playtest (gömülü sistem bilen ve bilmeyen karışık) · bot bantlarının playtest verisine göre yeniden ayarı · v1 kayıt fixture'larının dondurulması · Playwright smoke testi · itch.io build'i |
| **Giriş kriterleri** | Phase 4 ve 5 çıkışları |
| **Çıkış kriterleri** | **Spec §32 kabul kriterlerinin tamamı** (aşağıdaki tablo) · kritik hata yok · kayıt uyumluluğu testleri yeşil |
| **Bağımlılıklar** | Phase 4, 5 |
| **Riskler** | Playtest'in büyük denge değişikliği istemesi → model ve botlar sayesinde değişiklikler saatler içinde yeniden doğrulanır |

### Spec §32 kabul kriterleri ve doğrulama yöntemi

| Kriter | Doğrulama | Phase 0 durumu |
|---|---|---|
| Oyuncu girer girmez çalışan bir sistem görür | Görsel inceleme + e2e smoke | Tasarlandı |
| Sistem otomatik gelir üretir | Unit test | Modelde ✅ |
| İlk geliştirme kısa sürede alınır | Bot: ≤ 15 sn | Simülasyonda ✅ (0:10, tıklayarak 0:01) |
| Etkiler metriklerde görünür | Preview = sonuç testi + playtest | Modelde ✅ |
| Production/Infrastructure farkı anlaşılır | Playtest sorusu | ❓ Playtest |
| Yeni iş yükleri doğal darboğaz oluşturur | Bot: 5 kaynağın hepsi bağlıyor | Simülasyonda ✅ |
| Doğru optimizasyon kayıp geliri geri kazandırır | Property: bağlayıcı kapasite ↑ → gelir ↑ | Simülasyonda ✅ (S2, S3, S7) |
| En az iki strateji uygulanabilir | Bot: hardware-first ve firmware-first Era 3'e ulaşıyor | Simülasyonda ✅ (77:41 / 75:56) |
| Yanlış alımlar kalıcı durdurmaz | Bot: rastgele botlarda ≤ 20 dk boşluk | Simülasyonda ✅ |
| Sistem görsel olarak değişir | Sahne testleri | Phase 4 |
| İlk 30–60 dk anlamlı ilerleme | Bot: maxGap ≤ 10 dk, Era 2 ~25 dk | Simülasyonda ✅ |
| İlerleme korunur | Kayıt round-trip testleri | Phase 1 |
| Çevrimdışı gelir düzgün | Unit + guard testleri | Modelde ✅ (guard'lar) |
| Temel simülasyon testleri geçer | CI | Prototipte ✅ |
| Gömülü sistem bilmeyen anlar | Playtest (≥ %70 yardımsız teşhis) | ❓ Playtest |
| Bilen biri mekanikleri anlamsız bulmaz | Uzman incelemesi (2+ gömülü yazılımcı) | ❓ İnceleme |

## Phase 7: Post-MVP Expansion (yalnızca hipotez doğrulanırsa)

Spec §30 listesi ve bu tasarımdan çıkan adaylar, önerilen sırayla:

1. **Era 3 tam:** message queues, deadline miss, öncelikler, Fault Recovery (offline %100), SPI L2'nin taşınması (OD-11)
2. **Automation** (spec §20): oyuncunun öğrendiği çözümleri kurallara dönüştürmesi
3. **Prestige** "New Silicon Generation" (spec §24) ve gerekirse büyük sayı altyapısı (OD-09)
4. **Achievements** tam sistem (spec §23)
5. **Era 4–6:** Distributed (CAN, ikinci kontrolcü), High-performance (çok çekirdek, DSP, FPGA), Intelligent (NPU, Edge AI)
6. **Research Tree** (spec §19). Tek para birimiyle çakışmayacak bir tasarım gerekir.
7. **Turbo Boost:** dinamik termal kütle (OD-03), aktif oyuncu ödülü
8. Masaüstü (Tauri/Steam), mobil, Türkçe yerelleştirme, müzik

---

## MVP dışı kapsam

Spec §29 listesinin tamamı: kapsamlı research tree · prestige · online multiplayer · leaderboards · gerçek firmware
kodu yazma · gerçek MCU emülasyonu · manuel PCB routing · şirket ve fabrika yönetimi · yüzlerce geliştirme ·
ileri seviye rastgele olaylar · karmaşık task scheduling simülasyonu · çoklu para birimi · kozmetik mağaza ·
monetization · cloud save · backend · hesap sistemi.

Bu tasarımın ek olarak dışarıda bıraktıkları: Era 3'ün tamamı ve Era 4–6 · otomasyon · Turbo Boost ·
tam başarım sistemi · native mobil ve Steam build'i · yerelleştirme · müzik (SFX var) · telemetri gönderimi
(yalnızca yerel debug paneli).

---

## Risk kaydı (fazlar arası)

| # | Risk | Olasılık | Etki | Azaltma | İzlendiği faz |
|---:|---|:-:|:-:|---|---|
| R1 | Karmaşıklık casual oyuncuyu boğar | Orta | Yüksek | Progressive disclosure, Constraint Ladder, ⚡ önerileri, playtest ölçütü | 2, 3 |
| R2 | Greedy oyunla "çözülmüş oyun" hissi | Orta | Yüksek | Yan etkili çözümler, strateji botları, playtest | 3, 6 |
| R3 | Anlık kazançsız alımlar "boşa" hissettirir (%38) | Yüksek | Orta | OD-16: kapasite Δ'ları, "Unlocks", 2 adımlı önizleme | 2, 5 |
| R4 | MVP içeriği (~85 dk) idle beklentisine kısa gelir | Orta | Orta | Hipotez testi odaklı MVP, Phase 7 planı, gerekirse maliyet ölçeği (OD-10) | 6 |
| R5 | Sanat üretimi takvimi uzatır | Yüksek | Orta | Placeholder'larla oynanabilirlik, P0/P1, tek atlas | 4 |
| R6 | Port sırasında denge kayar | Düşük | Yüksek | Golden testler, balance CI | 1, 3 |
| R7 | Kayıt bozulması / sürüm uyumsuzluğu | Düşük | Yüksek | Yedek slot, migration fixture'ları, fuzz testleri | 1, 5, 6 |
| R8 | Teknik doğruluk eleştirisi | Orta | Orta | Açık soyutlama notları, uzman incelemesi | 5, 6 |
| R9 | Kapsam kayması (Phase 7 fikirleri MVP'ye sızar) | Yüksek | Orta | Bu dokümandaki "MVP dışı" listesi, çıkış kriterleri | Hepsi |
