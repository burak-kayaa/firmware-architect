# Firmware Architect: Technical Design

> **Sürüm:** v1.0 · **Tarih:** 2026-12-07
> **Kapsam:** E. Technology Stack Recommendation · F. Technical Architecture (Phase 0 planı) · **G. Uygulanan yapı (v1.0)**
> **Durum:** E ve F Phase 0'da yazılan plandır. Oyun bu plana büyük ölçüde uyarak yapıldı. Gerçek yapı ve plandan
> farklar [§G](#g-uygulanan-yapı-v10) bölümündedir. Kod ile çelişki olursa §G ve kod geçerlidir.

---

# E. TECHNOLOGY STACK RECOMMENDATION

## E.1 Oyunun teknik profili

Seçimi oyunun gerçek ihtiyaçları belirliyor:

| Özellik | Bu oyunda | Sonuç |
|---|---|---|
| Ekranın büyük kısmı | Sayılar, çubuklar, mağaza kartları, tooltip'ler, teşhis panelleri | **UI ağırlıklı.** Metin, layout ve erişilebilirlik kritik. |
| Oyun dünyası | Tek bir animasyonlu pixel-art kart, partiküller (veri paketleri), birkaç efekt | Hafif 2D render. Fizik, kamera, sahne yönetimi yok. |
| Simülasyon | Satın alma başına bir `evaluate()` (mikrosaniyeler) | Performans sorunu yok. Determinizm ve test edilebilirlik kritik. |
| Denge | Headless bot simülasyonları | Simülasyon **tarayıcı dışında** (Node) çalışabilmeli. |
| Dağıtım | Web-first (itch.io / statik hosting), sonra masaüstü (Steam), belki mobil | Küçük bundle, hızlı açılış |
| Mevcut kod | `prototype/balance-model` (TypeScript) | TS seçilirse model doğrudan taşınır |

## E.2 Seçenekler

Spec §27'deki altı seçenek ve bir varyant değerlendirildi. Puanlar 1 (zayıf) – 5 (güçlü).

| Kriter | **A. TS + Preact (DOM UI) + Canvas2D** | B. TS + PixiJS (+DOM UI) | C. TS + Phaser 3 | D. Godot 4 | E. Unity | F. Rust (Bevy/macroquad) + WASM |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| 2D pixel art | 4 | 5 | 5 | 5 | 4 | 4 |
| Incremental geliştirme kolaylığı | 5 | 4 | 3 | 4 | 3 | 2 |
| UI oluşturma (yoğun sayısal UI) | **5** | 4 (DOM ile) | 2 | 3 | 3 | 2 |
| Test edilebilirlik (headless, CI) | **5** | 5 | 3 | 3 | 3 | 4 |
| Performans (bu oyun için) | 5 | 5 | 5 | 5 | 5 | 5 |
| Web yayını (boyut, açılış) | **5** (~50 KB) | 4 (~150 KB) | 3 (~1 MB) | 2 (~30 MB wasm) | 2 | 3 |
| Mobil uyumluluk | 4 (responsive/PWA) | 4 | 4 | 5 (native) | 5 | 2 |
| Uzun vadeli bakım | 5 | 4 | 4 | 4 | 3 | 3 |
| AI destekli geliştirme | **5** | 4 | 4 | 3 | 3 | 3 |
| Geliştirme hızı (HMR, iterasyon) | **5** | 5 | 4 | 4 | 3 | 2 |
| Prototipin yeniden kullanımı | **5** (aynı kod) | 5 | 5 | 1 (yeniden yazım) | 1 | 1 |
| **Toplam (55)** | **53** | 49 | 42 | 39 | 35 | 31 |

### A. TypeScript + Vite + Preact (+ @preact/signals) + Canvas2D + Vitest (önerilen)

- **Artılar:** DOM metin, layout, ölçekleme, ekran okuyucu ve klavye gezinmesini bedavaya verir. Bu oyunun %80'i UI. Preact ~4 KB, signals ise saniyede 10 kez güncellenen yüzlerce sayıyı yalnızca değişen text node'larına yazar. Canvas2D, 320×180'lik pixel-art kart için fazlasıyla yeterli. Saf TS core, Node'da test ve bot simülasyonu için olduğu gibi çalışır. Prototip bunu zaten kanıtladı. Vite HMR ile iterasyon çok hızlı. Bundle küçük ve itch.io'ya tek klasör olarak yüklenebilir.
- **Eksiler:** Partikül ve efekt yükü çok artarsa Canvas2D zorlanabilir (→ yalnızca board renderer'ı PixiJS'e taşınır). Native mobil uygulama için ek sarmalayıcı gerekir (Capacitor). Masaüstü için Tauri veya Electron gerekir.

### B. TypeScript + PixiJS (UI yine DOM'da)

- **Artılar:** WebGL batching, filtreler (bloom, ısı dalgası) ve on binlerce sprite. Pixel-art iş akışı iyi.
- **Eksiler:** Bu oyunun board'u için gereğinden güçlü, ~150 KB ek. UI zaten DOM'da olacağı için tek kazanç efektler. **A'nın doğal yükseltme yolu:** renderer arayüzü sabit kalırsa sonradan geçiş birkaç günlük iştir.

### C. TypeScript + Phaser 3

- **Artılar:** Olgun oyun çatısı. Sahneler, tween'ler, input, ses.
- **Eksiler:** Gücü (fizik, sahne yönetimi, sprite oyunları) bu oyunda kullanılmıyor. Canvas içinde yoğun UI kurmak zahmetli: layout motoru yok, metin bulanık, erişilebilirlik yok. DOM overlay'e geçince de iki UI sistemi oluşur. Bundle ~1 MB.

### D. Godot 4 (GDScript/C#)

- **Artılar:** Mükemmel 2D ve pixel-art desteği, animasyon ve parçacık editörleri, native masaüstü ve mobil export, Control düğümleriyle makul UI.
- **Eksiler:** Web export ~30 MB+ ve yavaş açılış (thread'li export için COOP/COEP header'ları gerekir). Headless test ve CI mümkün ama TS ekosistemi kadar akıcı değil. Prototip yeniden yazılmalı, aksi hâlde denge simülasyonu ile oyun iki ayrı kod tabanında kalır. AI araçlarının GDScript desteği TS kadar güçlü değil.

### E. Unity (C#)

- **Artılar:** Olgun ekosistem, her platform.
- **Eksiler:** Bu ölçek için ağır. Web build büyük, editör iterasyonu yavaş, lisans geçmişi belirsizlik yarattı. 2D UI yoğun bir idle oyunda avantajı yok.

### F. Rust (Bevy / macroquad) + WASM

- **Artılar:** Performans, tip güvenliği, deterministik matematik.
- **Eksiler:** Performansa ihtiyaç yok. UI ekosistemi (egui vb.) pixel-art ve yoğun sayısal UI için olgun değil. Derleme süreleri iterasyonu yavaşlatır. En düşük geliştirme hızı.

## E.3 Öneri

**A: TypeScript + Vite + Preact + @preact/signals + Canvas2D + Vitest.**

Gerekçe, öncelik sırasıyla:

1. **Oyunun asıl zorluğu UI ve ekonomi, render değil.** DOM bu işi en ucuza yapar ve erişilebilirlik (spec §34) bedava gelir.
2. **Tek kod tabanı:** Simülasyon, preview, offline hesabı ve bot simülatörü aynı saf TS modülünü kullanır. Spec §28.2'deki headless simülasyon zaten bu dilde çalışıyor ve dengeyi doğruluyor.
3. **Test edilebilirlik:** Core'un DOM bağımlılığı yok. Vitest ile Node'da milisaniyede çalışır (spec §31: "oyun mantığı UI olmadan test edilebilmelidir").
4. **Web-first dağıtım:** ~50 KB JS ve tek statik klasör. Sonra Tauri ile Steam'e çıkılabilir.
5. **Minimum bağımlılık (spec §27):** Çalışma zamanında yalnızca `preact` ve `@preact/signals`.

**Alternatif:** Ürün yönü görsel ağırlıklı bir oyuna kayarsa (ör. büyük animasyonlu sahneler) veya native mobil birinci öncelik olursa **Godot 4**. Yalnızca efekt ihtiyacı artarsa A içinde board renderer'ı **PixiJS**'e taşınır.

## E.4 Bağımlılık listesi ve gerekçeleri

| Paket | Tür | Gerekçe | Alternatifi neden değil |
|---|---|---|---|
| `preact` | runtime | Bileşen tabanlı UI, ~4 KB | React: 10× büyük, ek fayda yok. Vanilla: 25+ kartlık mağaza ve paneller için tekrar eden DOM kodu. |
| `@preact/signals` | runtime | Yüzlerce sayıyı 10 Hz'de yeniden render etmeden günceller | Global store kütüphanesi (Redux/Zustand) gereksiz. State zaten saf reducer'da. |
| `typescript` | dev | Tip güvenliği, content şeması | — |
| `vite` + `@preact/preset-vite` | dev | Dev server, HMR, build | — |
| `vitest` | dev | Unit, property ve golden testler. Node'da hızlı. | Jest: ESM/TS kurulumu daha ağır |
| *(Phase 5+)* `@playwright/test` | dev | Uçtan uca smoke testleri | Ancak UI stabil olunca |

**Bilinçli olarak eklenmeyenler:** UI kit, CSS framework, state kütüphanesi, şema doğrulama kütüphanesi (zod vb.; kayıt şeması küçük, el yazımı doğrulayıcı yeterli), büyük sayı kütüphanesi (MVP'de değerler < 10¹⁵, `number` tam doğrulukta; prestige gelince yeniden değerlendirilir: OD-09), oyun motoru.

---

# F. TECHNICAL ARCHITECTURE

## F.1 Katmanlar ve bağımlılık yönü

```text
            ┌───────────────────────── src/core (saf TS, DOM yok, Node'da çalışır) ─────────────────────────┐
 content ──►│ sim (stats, evaluate, gates) ─► economy (pricing, purchase, click, offline) ─► state (reducer) │
 (data)     │ progression (visibility, eras, milestones)       persistence (schema, migrate, validate)      │
            └───────────────────────────────────────────┬─────────────────────────────────────────────────┘
                                                        │ yalnızca bu yönde import
                     ┌──────────────────────────────────┼───────────────────────────────┐
                     ▼                                  ▼                               ▼
              src/app (loop, clock,              src/ui (Preact)                 src/render (Canvas2D)
              storage, events)                   bileşenler + signals            sahne + sprite + partikül
                                                        ▲
                                                 tools/balance (bot simülatörü, Node) ── src/core'u kullanır
```

**Kural:** `src/core` hiçbir zaman `app`, `ui`, `render`, `window`, `document`, `localStorage`, `Date.now()` veya
`Math.random()` kullanmaz. Zaman ve depolama dışarıdan enjekte edilir. Kural, core için ayrı bir `tsconfig`
(`lib` içinde DOM yok) ile derleme zamanında zorlanır.

## F.2 Klasör yapısı

Spec §27.1'deki modül listesi MVP ölçeğine göre sadeleştirildi. Her "Model" ayrı bir sınıf değil, `evaluate()`
içinde ayrı ve test edilebilir bir fonksiyondur. 120 satırlık saf bir hesap için sınıf hiyerarşisi gereksiz.

```text
src/
  core/
    content/       base.ts · catalogue.ts · eras.ts · visibility.ts · strings.en.ts
    sim/           stats.ts (computeStats) · workload.ts · cpu.ts · memory.ts · comms.ts
                   powerThermal.ts (governor solver) · evaluate.ts (min, binding, waterfall) · gates.ts
    economy/       pricing.ts · purchase.ts · click.ts · offline.ts
    progression/   disclosure.ts · eras.ts · milestones.ts
    state/         types.ts · actions.ts · reducer.ts · selectors.ts · events.ts
    persistence/   schema.ts · validate.ts · migrate.ts · codec.ts (export/import, checksum)
    format/        numbers.ts · time.ts
  app/             main.tsx · loop.ts · clock.ts · storage.ts · audio.ts (Phase 5)
  ui/              App · TopBar · ConstraintLadder · ResourcePanel · CpuTimeBar · Store · UpgradeCard
                   Diagnostics · OfflineModal · Settings · Encyclopedia · Toasts
  render/          scene.ts (saf: levels + snapshot → sahne tanımı) · board.ts · sprites.ts
                   packets.ts · effects.ts · atlas/ (PNG + JSON)
tools/balance/     sim.ts (botlar, raporlar; prototipin src/core'a bağlanmış hâli)
tests/             unit/ · property/ · golden/ · save/ · content/ · e2e/ (Phase 5+)
```

| Spec §27.1 modülü | Bu tasarımdaki karşılığı |
|---|---|
| GameState, EventSystem | `core/state` (tipler, reducer, olay listesi) |
| GameLoop, SimulationClock | `app/loop.ts`, `app/clock.ts` (zaman kaynağı enjekte edilir) |
| SimulationEngine, Workload/CPU/Memory/Communication/Power/Thermal Model | `core/sim/*` |
| ReliabilityModel | MVP'de yalnızca `rel.offlineEff` stat'ı. Ayrı model Phase 7 (spec §21). |
| BottleneckDetector | `core/sim/evaluate.ts` (binding, waterfall, durum eşikleri) |
| Currency, IncomeCalculator, UpgradePricing, OfflineIncome | `core/economy/*` |
| UpgradeSystem, TechnologyTree | `content/catalogue.ts` (`requires`, `levelRequires`, `retiredBy`) + `economy/purchase.ts` |
| EraSystem | `progression/eras.ts` (era bir stat'tır: `sys.era`) |
| AchievementSystem | `progression/milestones.ts` (MVP-lite) |
| PrestigeSystem | Yok (Phase 7) |
| Content (Hardware/Firmware/Workload/Upgrade/Era) | `core/content/*` |
| Rendering (System/Board/DataFlow/Animation/Effects) | `render/*` |
| UI (Dashboard/Metrics/Store/BottleneckPanel/Preview/Settings) | `ui/*` |
| Persistence (Save/Migration/Validation) | `core/persistence/*` + `app/storage.ts` |

## F.3 Game State modeli

```ts
/** The only thing that is persisted. Everything else is derived. */
export interface GameState {
  saveVersion: number;                      // save schema version (integer, migrations chain)
  contentVersion: string;                   // balance/content version, for refund migrations
  credits: number;
  levels: Partial<Record<UpgradeId, number>>; // the ONLY input of the simulation
  disclosed: { panels: PanelId[]; upgrades: UpgradeId[] }; // sticky progressive disclosure
  stats: {
    totalOperations: number;                // spec §27.4
    lifetimeCredits: number;
    clicks: number;
    purchases: number;
    playTimeS: number;
    bottlenecksSolved: number;
    peakIncome: number;
    reachedAt: Partial<Record<'era2' | 'era3' | 'firstBottleneck', number>>; // play-time seconds
  };
  milestones: MilestoneId[];
  settings: {
    numberFormat: 'short' | 'scientific';
    reducedMotion: boolean;
    patternFills: boolean;                  // colour-blind support
    confirmIncomeLoss: boolean;
    volume: number;                          // Phase 5
  };
  time: { createdAt: number; savedAt: number }; // epoch ms, from the injected clock
}
```

| Türetilen (asla kaydedilmez) | Nereden |
|---|---|
| `Stats`, `Snapshot` (talep, kapasiteler, throughput, binding, waterfall, sıcaklık…) | `evaluate(computeStats(levels))` (levels hash'ine göre memoize) |
| Era, mevcut donanım | `sys.era` ve `levels.mcu_32bit` |
| Mağaza kartları ve preview'ler | `candidates(levels)` (yalnızca levels değişince) |
| Görünür paneller | `disclosed` + disclosure kuralları |

Spec §27.4'teki kayıt alanları: Credits ✓ · Total Operations ✓ · Purchased Upgrades / Levels ✓ (`levels`) ·
Current Hardware ✓ (türetilir) · Current Era ✓ (türetilir) · Unlocked Technologies ✓ (`disclosed`) ·
Achievements ✓ (`milestones`) · Last Saved Timestamp ✓ · Save Version ✓ · Settings ✓.

## F.4 Veri akışı

```text
 Kullanıcı (tık / satın al / ayar)            Zaman (app/clock)
          │                                         │ dt = now − last (performance.now)
          ▼                                         ▼
   dispatch(action) ─────────────► reducer(state, action, ctx)   ← saf, core
   tick | click | purchase |               │
   claimOffline | import | reset           ├─► yeni GameState
                                           └─► events[]: Purchased, BottleneckChanged,
                                               EraReached, PanelDisclosed, PurchaseBlocked,
                                               MilestoneReached
                     levels değişti mi? ──► snapshot = memo(evaluate(computeStats(levels)))
          ┌──────────────────────────────────────┼───────────────────────────────────┐
          ▼                                      ▼                                   ▼
 signals (≤10 Hz) → Preact UI         renderState → Canvas2D (rAF, 60 FPS)    events → toast/ses/kayıt
```

- **Tick:** `tick(dt)`: `credits += income × dt`, `totalOperations += throughput × dt`, `playTimeS += dt`. Gelir sabit olduğu için `dt`'nin büyüklüğü sonucu değiştirmez.
- **Döngü:** rAF yalnızca render'ı sürer. Ekonomi tick'i ayrı bir 100 ms zamanlayıcıyla çalışır. Sekme gizlenince tarayıcı zamanlayıcıları yavaşlatır. Bunun önemi yok: görünür olunca tek bir `tick(elapsed)` aradaki süreyi kesin olarak ekler (uygulama açıkken tam verim, bkz. OD-02).
- **UI güncellemesi:** Reducer çıktısı signals'a yazılır. Sayılar 10 Hz'de, kartlar ve preview'ler yalnızca `levels` veya `credits` eşik geçişlerinde ("artık alınabilir") güncellenir.
- **Satın alma:** `purchase(id)` → doğrulama (§F.6) → `levels` değişir → snapshot yeniden hesaplanır → `BottleneckChanged` olayı → teşhis ve kart animasyonu.

## F.5 Simulation Engine

| Fonksiyon | Girdi → Çıktı | Not |
|---|---|---|
| `computeStats(base, catalogue, levels)` | → `Stats` | set → add → mul. Katalog sırası deterministik. |
| `evaluate(stats)` | → `Snapshot` | workload, comms, cpu, memory, powerThermal, aggregate (min, binding, waterfall), diagnostics (CPU zaman dağılımı, en büyük güç tüketicileri) |
| `solveMaxF(powerAt, cap, fNom)` | → MHz | Sabit 64 iterasyonlu bisection. Deterministik. |
| `violations(snapshot)` | → `Gate[]` | flash, sram, power, thermal |
| `candidates(levels)` | → `Preview[]` | Her aday için `evaluate(levels + 1)`, Δgelir, Δkapasiteler, yeni ihlaller |

**Determinizm kuralları:** Core'da rastgelelik ve saat yok. Bisection iterasyon sayısı sabit. Nesne anahtarı
sırasına bağlı hesap yok. `Math.pow` motorlar arasında son bitte farklılaşabilir. Bu yüzden maliyet
`ceil(x − 1e-6)` ile hesaplanır ve golden testler 1e-9 göreli toleransla karşılaştırır. Türetilen değerler
kaydedilmediği için motorlar arası farklar birikmez.

Formüllerin tamamı: [SIMULATION_MODEL.md](SIMULATION_MODEL.md).

## F.6 Economy Engine

```ts
type PurchaseError =
  | 'unknown_upgrade' | 'not_disclosed' | 'max_level' | 'requirements' | 'retired'
  | 'insufficient_credits' | 'gate_flash' | 'gate_sram' | 'gate_power' | 'gate_thermal';

function purchase(state: GameState, id: UpgradeId): Result<GameState, PurchaseError>;
function clickValue(snapshot: Snapshot): number;          // 1 + 0.02 × income
function offlineEarnings(snapshot: Snapshot, elapsedS: number): number; // clamp 0..8 h × offlineEff
```

- **Doğrulama sırası** (ilk hata döner, UI mesajı ona göre): bilinmeyen → görünür değil → max seviye → ön koşul → emekli → kredi → kurulum kapıları.
- **Gelir düşüren satın alma:** Engellenmez. UI `confirmIncomeLoss` açıksa onay ister (OD-06).
- **Tıklama sınırı:** Saniyede 15'ten fazla tık yok sayılır (kayan pencere, kaydedilmez).
- **Offline:** Yükleme anında `elapsed = clamp(now − savedAt, 0, 8 sa)`. Kazanç `snapshot.income × elapsed × offlineEff`. Ödül verilir verilmez `savedAt = now` yazılır ve kayıt hemen saklanır (çift alım engeli). Saat geri alınmışsa (`now < savedAt`) kazanç 0 olur ve `savedAt = now` yazılır.

## F.7 Upgrade System ve içerik şeması

Prototipte kullanılan şema ([model.ts](../prototype/balance-model/model.ts) `UpgradeDef`) üretimde de kullanılır.
Spec §27.3'teki örneğin bu şemadaki karşılığı:

```ts
{
  id: 'dma_controller', name: 'DMA Controller', category: 'firmware',
  kind: 'infrastructure', era: 2, maxLevel: 1,
  requires: [{ id: 'mcu_32bit' }, { id: 'interrupt_firmware' }],   // "dma_capable_mcu" = 32-bit MCU
  cost: { table: [1.5e6] },
  effects: { levels: [[
    set('cpu.dma', 1),                 // per-byte TX ISR -> fixed DMA setup per op
    mul('cpu.copyMult', 0.2),          // "transferCpuCostMultiplier"
    mul('cpu.sampleIsrMult', 0.2),
    add('mem.staticB', 1024),          // descriptors + double buffer
    mul('wl.ramPerOps', 1.1),          // "memoryDemand"
    add('fw.flashKB', 3),
  ]] },
  visibleWhen: [{ owned: 'mcu_32bit' }, { cpuShare: ['isr', 'copy'], gt: 0.15 }],  // production-only field
}
```

**Content doğrulaması** (test ve geliştirme modunda açılışta):

- ID'ler benzersiz. `requires`, `levelRequires` ve `retiredBy` var olan ID'leri gösteriyor. Ön koşul grafında döngü yok.
- `cost.table.length ≥ maxLevel` ve `effects.levels.length == maxLevel`.
- **Her modifier'ın stat adı `BASE` içinde tanımlı.** Yazım hatası sessizce yeni bir stat yaratmasın diye. Prototipte bu kontrol yok, Phase 1'de eklenecek.
- `levelNames.length == maxLevel`. `maxLevelStat` tanımlı bir stat.

Görünürlük kuralları (`visibleWhen`) veri olarak tanımlanır ve bir kez sağlandığında `disclosed` listesine yazılır
(yapışkan). Kuralların taslağı: [GAME_DESIGN.md §B.7](GAME_DESIGN.md).

## F.8 Rendering

- **Çözünürlük:** Board 320×180 dahili piksel (16:9). Tam sayı ölçekleme (×3 = 960×540, ×4 = 1280×720, ×6 = 1920×1080). `imageSmoothingEnabled = false` ve CSS `image-rendering: pixelated`.
- **Saf sahne kurulumu:** `buildScene(levels, snapshot) → SceneDescription` (hangi bileşen nerede, hangi LED hangi hızda, hangi iz kırmızı). Saf olduğu için test edilebilir: "Heat Sink alınınca sahnede soğutucu var mı?" (spec §32: "Sistem ilerledikçe görsel olarak değişmelidir").
- **Katmanlar:** PCB zemini → izler → bileşenler → paketler (partikül) → efektler (ısı dalgası, LED glow) → darboğaz vurgusu.
- **Veri akışı animasyonu:** Paket üretim hızı `log(throughput)` ile ölçeklenir. Üst sınır 200 partikül. Renk işlem başına değeri gösterir. Darboğazdaki kaynağın önünde paketler **birikir** (görsel metafor). Hareket gerçek geçen süreyle hesaplanır, FPS'ten bağımsızdır.
- **Atlas:** Tek PNG ve JSON (Aseprite export). Yükleme için kütüphane gerekmez (`Image` + `fetch`).
- **Bütçe:** Orta seviye bir laptopta < 2 ms/kare. Sekme gizliyken render durur. `reducedMotion` ayarı partikülleri azaltır ve ısı dalgasını kapatır.

Sanat yönü: [ART_DIRECTION.md](ART_DIRECTION.md).

## F.9 Test stratejisi

Katmanlar: **unit** (formül ve kural başına) → **property** (rastgele ama tohumlu durum ve aksiyon dizileri) →
**golden** (prototipten alınan senaryo snapshot'ları) → **content** (şema doğrulama) → **save** (round-trip,
migration fixture'ları, fuzz) → **balance** (bot simülasyonu CI'da) → **e2e** (Phase 5+, Playwright smoke).
Property testler için kütüphane eklenmez. Prototipteki `mulberry32` tohumlu üreteci kullanılır.

Spec §31'deki her sorunun karşılığı:

| # | Spec §31 sorusu | Test | Tür | Prototipte durum |
|---:|---|---|---|---|
| 1 | Pasif gelir doğru artıyor mu? | `tick(dt)` → `Δcredits = income × dt` | unit | — |
| 2 | Farklı FPS'te aynı gelir? | Rastgele `dt` bölümlemeleri aynı toplamı verir (1e-9) | property | ✅ (`checks`: 60/5/1 Hz) |
| 3 | Yetersiz bakiyeyle satın alma? | `insufficient_credits` | unit | — |
| 4 | Bakiye doğru azalıyor mu? | `credits − cost` | unit | — |
| 5 | Maliyetler doğru artıyor mu? | Tablo ve formül değerleri, float epsilon | unit | ✅ (epsilon düzeltildi) |
| 6 | Max seviye aşılabilir mi? | Rastgele aksiyon dizileri sonrası `level ≤ maxLevelOf` | property | — |
| 7 | Ön koşulsuz satın alma? | `requirements`, `levelRequires`, `retired` | unit | — |
| 8 | CPU darboğazı throughput'u sınırlıyor mu? | Senaryo S2 değerleri | golden | ✅ (elle doğrulandı) |
| 9 | RAM darboğazı doğru mu? | Senaryo S4 | golden | ✅ (elle doğrulandı) |
| 10 | Yeni sensör iş yükünü artırıyor mu? | `ΔD = sampleHz` | unit | — |
| 11 | DMA yalnızca transfer yükünü mü azaltıyor? | `computeCyc` değişmez. ISR ve kopya azalır. | unit | — |
| 12 | Boşta kapasite yapay gelir oluşturuyor mu? | Bağlayıcı olmayan kapasiteyi artırmak geliri değiştirmez | property | — |
| 13 | Darboğaz çözülünce gelir artıyor mu? | Bağlayıcı kapasiteyi tek başına artırmak `X`'i artırır (ikinci kısıt eşit değilse) | property | — |
| 14 | Birden fazla darboğaz? | Waterfall toplamı `D − X` | golden + property | ✅ (S6) |
| 15 | Thermal throttling doğru mu? | S6 ve S8 değerleri, `P(f_eff) ≤ bütçe` | golden + property | ✅ (elle doğrulandı) |
| 16 | Preview durumu değiştiriyor mu? | `Object.freeze` edilmiş state ile preview çalışır | unit | — |
| 17 | Preview = gerçek satın alma? | Rastgele durum ve adaylarda `preview == purchase sonrası snapshot` | property | Yapısal olarak garanti (aynı fonksiyon) |
| 18 | Kayıtlar doğru yükleniyor mu? | serialize → parse → deep-equal | save | — |
| 19 | Eski kayıtlar çalışıyor mu? | Her sürümden kalıcı fixture dosyaları → migrate → validate | save | — |
| 20 | Offline doğru mu? | Enjekte saatle `income × min(Δt, 8 sa) × eff` | unit | ✅ (guard'lar) |
| 21 | Offline iki kez alınabiliyor mu? | İki kez yükle → ikinci ödül 0 | unit | — |
| 22 | Bozuk kayıtlar güvenli mi? | Rastgele bayt, eksik alan, NaN, negatif, bilinmeyen ID → reddet veya temizle, asla çökme. Yedeğe dön. | fuzz | — |
| 23 | Büyük sayılar doğru gösteriliyor mu? | Formatter: 0…1e15, sınır değerler (999.95K → 1.00M) | unit | — |
| 24 | Yanlış stratejiler deadlock oluşturuyor mu? | 7 strateji ve 8 rastgele bot: ≤ 20 dk boşluk, gelir > 0 | balance | ✅ |

**Ek testler:**

- **Golden port testi:** Prototipin `evaluate()` çıktıları senaryo seviye setleri için JSON olarak dışa aktarılır. Üretim core'u bunlarla 1e-9 göreli toleransla eşleşmelidir. Böylece taşıma sırasında formül kayması olmaz.
- **Denge regresyonu:** CI'da bot pacing'i bantlar içinde kalmalı. Örneğin greedy-noclick için Era 2 18–35 dk, Era 3 60–90 dk, maxGap ≤ 10 dk. Bant dışına çıkan içerik değişikliği PR'da görünür olur.
- **Content doğrulaması:** §F.7.
- **Sahne testleri:** `buildScene()` her donanım yükseltmesi için en az bir görsel öğe ekliyor mu?
- **Performans:** `evaluate()` ortalaması < 50 µs. 25 adaylık preview < 2 ms.

## F.10 Save System

| Konu | Karar |
|---|---|
| Biçim | `{ v: saveVersion, c: contentVersion, data: GameState, sum: checksum }` JSON |
| Depolama | `localStorage`: `fa.save` (ana) + `fa.save.backup` (son başarılı kayıt). IndexedDB gereksiz (kayıt < 5 KB). |
| Otomatik kayıt | 30 sn'de bir, satın almadan 2 sn sonra (debounce), `visibilitychange: hidden` ve `pagehide` anında |
| Yükleme | parse → checksum → validate (tipler, sonlu sayılar, bilinen ID'ler, seviyeler 0…max) → migrate (`v → v+1` saf fonksiyon zinciri) → offline hesabı → kaydet |
| Bozulma | Ana kayıt geçersizse yedek denenir. İkisi de geçersizse yeni oyun başlar ama bozuk metin `fa.save.corrupt` anahtarında saklanır ve oyuncuya dışa aktarma seçeneği sunulur. Asla sessizce silinmez. |
| Temizleme | Bilinmeyen upgrade ID'leri atılır (harcanan kredi iade edilir). Seviye max'ı aşıyorsa kırpılır ve fark iade edilir. NaN veya negatif kredi 0'a çekilir. |
| İçerik değişikliği | `contentVersion` değişince denge migration'ı çalışır: kaldırılan veya düşürülen seviyelerin bedeli güncel fiyattan iade edilir (OD-08). |
| Dışa/içe aktarma | `base64(JSON)` ve checksum. İçe aktarma önce doğrular, sonra onay ister, eski kaydı yedeğe yazar. |
| Kapsam dışı | Cloud save, hesap sistemi (spec §29) |

## F.11 Performans ve bütçeler

| Kalem | Bütçe |
|---|---|
| JS bundle (gzip, asset hariç) | < 150 KB (beklenen ~60 KB) |
| Sprite atlas | < 512 KB PNG |
| İlk açılış (orta laptop, soğuk) | < 1,5 sn |
| `evaluate()` | < 50 µs |
| UI güncelleme | ≤ 10 Hz, değişen node'lar |
| Render | 60 FPS, < 2 ms/kare, ≤ 200 partikül |

## F.12 Geliştirme ortamı

- Node ≥ 22.18. Prototip `.ts` dosyalarını derlemeden çalıştırıyor. Oyun Vite ile derlenir.
- `tsc --noEmit` (strict) ve Vitest CI'ın asgarisidir. Lint ve formatter isteğe bağlıdır, eklenirse gerekçesiyle eklenir.
- Repo henüz git deposu değil. Phase 1'in ilk adımı `git init` ve ilk commit'tir (kullanıcı onayıyla).

---

# G. Uygulanan yapı (v1.0)

## G.1 Plandan farklar

| Plan (§E–F) | Uygulanan | Neden |
|---|---|---|
| Preact + `@preact/signals` | Preact 11 + 90 satırlık `GameStore` (subscribe/notify) | Durum tek nesne ve 125 ms'de bir yenileniyor. Sinyal grafiğine gerek kalmadı. |
| Reducer + action tipleri | `core/game/engine.ts` saf fonksiyonları (`buy`, `startResearch`, `fixEvent`, `prestige`…) durumu yerinde değiştirir. `app/actions.ts` bunları ses, bildirim, log ve kayıtla sarar. | Daha az kod. Saflık `core` katmanında korunuyor: testler ve botlar aynı fonksiyonları çağırıyor. |
| `core/sim/*` beş dosya | Tek dosya `core/sim/model.ts` (379 satır) | Model tek formül zinciri. Bölmek okunurluğu artırmıyordu. |
| `core/economy`, `progression`, `persistence` | `core/game/` altında `engine.ts`, `advance.ts`, `diagnostics.ts`, `save.ts`, `state.ts` | Aynı sorumluluklar, daha az dosya. |
| `strings.en.ts` metin tablosu | Metinler bileşenlerde ve içerik dosyalarında | Tek dil. Yerelleştirme gelirse önce yapılacak iş bu (OD-15). |
| Sprite atlası (PNG + JSON) | Her şey Canvas2D ile koddan çiziliyor, 5×7 piksel font dahil | Asset yok, tek dosya build'i kolay, çağa ve renge göre değişim ucuz. |
| Kayıtta checksum | Doğrulama ve onarım (her alan tipine bakılır, NaN/Infinity reddedilir), yedek anahtar, bozuk kayıt kopyası | Checksum yalnızca bozulmayı söyler. Doğrulama hem söyler hem onarır. |

## G.2 Katmanlar

```text
core/   (saf TypeScript: DOM yok, Date.now yok, Math.random yok; testler ve botlar doğrudan kullanır)
  sim/model.ts        stat pipeline, evaluate(): kapasiteler, darboğaz, waterfall, güvenilirlik, güç/termal çözücü
  content/            veri: base stat'lar, 87 yükseltme, 40 araştırma, 9 olay, 33 başarım, 9 perk, 47 ansiklopedi girdisi
  game/state.ts       GameState (kaydedilen tek şey), ayarlar, log
  game/engine.ts      snapshot önbelleği, satın alma kuralları, preview, araştırma, keşif, prestij, tıklama
  game/advance.ts     zaman entegrasyonu, periyodik kontroller, otomasyon, olaylar, başarımlar, çevrimdışı
  game/diagnostics.ts constraint ladder, kaynak satırları, teşhis metni, öneri
  game/save.ts        serileştirme, doğrulama ve onarım, migration, dışa/içe aktarma, depolama anahtarları
  format.ts, rng.ts   sayı ve süre biçimleri, tohumlu RNG (mulberry32)
app/    (tarayıcı: store, aksiyonlar, döngü, depolama ve sekme kilidi, PWA kaydı, ses/bildirim eşlemesi)
render/ (kart: saf yerleşim + çizim)      audio/ (WebAudio)      ui/ (Preact bileşenleri, CSS)
```

Bağımlılık yönü tek: `ui/render/audio → app → core`. `core` hiçbir şeyi içe aktarmaz.

## G.3 Veri akışı

```text
requestAnimationFrame → GameLoop.frame
  ├─ tick(state, dtReal)            advance(state, dtReal × hız): sınırlar arasında kesin entegrasyon
  ├─ onFrame dinleyicileri          BoardRenderer.draw(state, dt): her karede
  ├─ her 125 ms                     store.notify() → Preact yeniden çizer (App abone, çocuklar context'ten okur)
  ├─ her 10 s                       actions.save()
  └─ 10 s'den uzun boşluk           actions.away(): çevrimdışı ilerleme + rapor (uyku, donmuş veya gizli sekme)
kullanıcı → Actions.* → core/game fonksiyonu → log → Feedback (bildirim + ses) → save → notify
```

- **Kesin entegrasyon:** gelir yalnızca yapılandırma değişince değişir. `advance()` adımlarını bir sonraki sınıra
  (araştırma bitişi, olay bitişi, otomatik düzeltme, 1 s'lik kontrol ızgarası) göre keser, `credits += income × adım`
  tam doğrudur. 600 × 0,1 s ile 1 × 60 s aynı durumu üretir (test edilir).
- **Snapshot önbelleği:** `evalLevels()` sonucu seviyeler + perk'ler + aktif olay modifier'larından oluşan anahtarla
  saklanır (en fazla 20.000 girdi). Mağaza her kartın what-if hesabını yaparken modeli tekrar tekrar çalıştırmaz.
- **Çevrimdışı:** `applyOffline()` gerçek süreyi 8 saatle sınırlar, hızla çarpar ve aynı `advance()`'ı offline
  modunda (60 s ızgara, olay yok, olaysız snapshot, offline verim) çalıştırır. Rapor `pendingOffline`'a yazılır ve
  oyuncu kapatana kadar modallar açılmaz.

## G.4 Kayıt

| Anahtar | İçerik |
|---|---|
| `firmware-architect/save` | Ana kayıt (JSON). 10 s'de bir, her aksiyonda ve sayfa gizlenince yazılır. |
| `firmware-architect/backup` | Son sağlam kayıt. Her oturum başında ve prestijden önce yenilenir. |
| `firmware-architect/corrupt` | Okunamayan ana kayıt, incelemek için saklanır. |
| `firmware-architect/lock` | Tek sekme kilidi (sahip kimliği + kalp atışı). |

- **Yükleme sırası:** ana kayıt → doğrulama ve onarım → olmazsa yedek → olmazsa yeni oyun (veri silinmez, `corrupt`'a taşınır).
- **Sürümler:** `SAVE_VERSION = 1`. `MIGRATIONS[n]` n sürümünü n+1'e çevirir. Eski girdiler değiştirilmez. Daha yeni
  sürümün kaydı reddedilir ve oyun "This save needs a newer version" ekranı gösterir (asla sessizce düşürülmez).
- **Onarım:** her alan tipine bakılır. NaN, Infinity ve negatif krediler düzeltilir, bilinmeyen içerik düşürülür,
  seviyeler üst sınıra kırpılır. Onarım yapıldıysa oyuncuya "Save restored" bildirimi gider.
- **Dışa aktarma:** `FA1:` + base64(UTF-8 JSON). Kopyalanabilir metin veya `.txt` dosyası. İçe aktarma aynı doğrulamadan geçer.
- **Sekme kilidi:** kilidi tutmayan sekme kaydetmez. Kilidi kaybeden sekme döngüyü durdurur ve "Open in another tab"
  ekranını gösterir. "Play here" kilidi devralır ve kaydı yeniden okur.

## G.5 Kart (render)

- `render/layout.ts` saf fonksiyondur: `buildLayout({levels, stats, snap})` → parçalar (konum, boyut, tür, seviye),
  veri yolları (giriş, DMA, çıkış, düğüm, hızlandırıcı, kablo), aşama (`breadboard` / `pcb`), rack ve düğümler.
  Testler her çağın en kalabalık hâlinde parçaların tuvalde kaldığını ve çakışmadığını doğrular.
- `render/board.ts` iki katman çizer. **Statik katman** (mat, kart, bakır yollar, parçalar, kablolar) seviyeler,
  renk ve düğüm sayısı değişince yeniden çizilir. **Dinamik katman** her karede: veri paketleri (darboğazda yavaşlar ve
  kırmızıya döner), ısı titremesi ve kırmızı ton, fan, LED'ler, DVFS çubukları, RTOS görev izi, NPU karoları,
  interrupt kıvılcımları, firmware flash taraması, yeni parça animasyonu, darboğaz çerçevesi, çağ geçişi silmesi.
- 320×180 iç çözünürlük, `devicePixelRatio`'ya göre tamsayı katıyla büyütülür (`image-rendering: pixelated`).
- Azaltılmış hareket (ayar veya `prefers-reduced-motion`): yanıp sönme ve titreme kapanır, paketler yavaşlar.

## G.6 Arayüz

- **Sütunlar:** ≥ 1280 px'te Sistem | Kart | Mağaza. 1001–1279 px'te kart solda, Sistem/Mağaza sağda sekmeyle.
  ≤ 1000 px'te üç sekme (System, Board, Store).
- **Erişilebilirlik:** durum renk + ikon + tarama deseniyle verilir (yalnızca renk değil). Diyaloglar odağı içeri alır,
  Tab'ı hapseder, Escape ile her yerden kapanır ve odağı geri verir. Banner ve bildirimler `aria-live`. Space elle
  işlem yapar. Azaltılmış hareket desteklenir.
- **Banner:** darboğaz değişimi 3 saniye bekletilir, titreyen bir sınır bildirimi yağdırmaz.

## G.7 Build ve dağıtım

`vite.config.ts` iki eklenti içerir:

| Komut | Çıktı | Ayrıntı |
|---|---|---|
| `npm run build` | `dist/` | JS 234 KB (gzip 78 KB), CSS 25 KB, 5 woff2 font (~100 KB), ikonlar, manifest, `sw.js` |
| `npm run build:single` | `dist-single/index.html` | 399 KB (gzip 188 KB). Script ve stil satır içi, fontlar data URI, favicon SVG data URI. woff yedekleri atılır. |

- **Service worker** build sonunda üretilir: `dist/` içindeki bütün dosyalar (woff hariç) önbelleğe alınır. Önbellek adı
  dosya içeriklerinin hash'idir. Yeni sürüm kurulunca eski önbellek silinir ve açık sayfaya "Update installed"
  bildirimi gider. İstekler cache-first, sayfa açılışı önbellekteki `index.html` ile yapılır.
- **Kayıt koşulu:** service worker yalnızca production build'de, `single` modunda değilken ve http(s) üzerinde kaydedilir.
- **İkonlar** `tools/gen-icons.ts` ile tek bir 32×32 pixel-art çizimden üretilir (PNG kodlayıcı `node:zlib` ile, bağımlılık yok).

## G.8 Testler

| Katman | Komut | Kapsam |
|---|---|---|
| Birim | `npm test` (91 test) | `economy` (pasif gelir, FPS bağımsızlığı, satın alma, simülasyon, preview, araştırma), `save` (kayıt, eski ve bozuk kayıtlar, çevrimdışı), `progression` (olaylar, otomasyon, keşif, başarımlar, prestij, kilitlenme), `content` (kimlikler, referanslar, stat adları, araştırma ağacı), `sim-golden` (Phase 0 ile birebir), `format`, `layout` |
| Denge | `npm run balance -- checks` | Pacing eşikleri, bekleme süreleri, rastgele botlarda kilitlenme |
| Uçtan uca | `npm run e2e` | Chromium'da 14 kontrol: başlangıç, oynanış, yeniden yükleme, çevrimdışı rapor, ayarlar, service worker ile ağsız açılış, dar ekran, tek dosya sürümü, konsol hataları |

## G.9 Performans

- Ölçülen: bütün oyun (×1, 18 saatlik bot koşusu) Node'da bot başına ~2 saniye. Snapshot önbelleği isabet oranı yüksek.
- Ölçülmeyen: tarayıcıda kare süresi ve düşük güçlü cihazlarda pil tüketimi. Tasarım tarafında önlemler: statik
  katman önbelleği, 320×180 tuval, arayüz yenilemesi 8 Hz, gizli sekmede döngü durur.
