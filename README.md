# Firmware Architect

> **Build. Optimize. Scale. Repeat.**

**Oyna:** [burak-kayaa.github.io/firmware-architect](https://burak-kayaa.github.io/firmware-architect/) (tarayıcıda, kurulum yok)

Gömülü sistemler hakkında 2D pixel-art bir incremental/idle tarayıcı oyunu. Oyuncu, bloklayan super loop
firmware'li 8-bit bir mikrodenetleyiciyle breadboard üzerinde başlar ve **tek bir sistemi** altı çağ boyunca büyütür:
32-bit MCU, RTOS, dağıtık düğümler, DSP/FPGA ve çok çekirdekli SoC, NPU ve sonunda kendi ASIC'i. Gelir başarılı
işlemlerden gelir. Her büyüme CPU, RAM, haberleşme, güç, ısı, bellek bant genişliği veya hızlandırıcılarda doğal bir
darboğaz yaratır. Oyuncu bunları donanım ya da firmware ile çözer.

![Era 4: dağıtık sistem, bir yükseltmenin what-if önizlemesiyle](docs/screenshots/era4-what-if.png)

## Durum

**v1.0: oyunun tamamı oynanabilir.** 6 çağ, 87 yükseltme (225 seviye), 43 araştırma, otomasyon, 9 sistem olayı,
43 başarım, prestij (10 perk), 55 girdilik ansiklopedi, çevrimdışı ilerleme, ×1/×3/×10 hız, PWA ve tek dosyalık sürüm.
Sistemi tamamlayan oyuncuyu isteğe bağlı bir son görev bekler: ASIC'ini bir derin uzay sondasında uçurup bir güneş
fırtınasını atlatmak ([Final Mission: Carrington](docs/MISSION_CARRINGTON.md)). Uçuşun her evresinde isteğe bağlı
kısa bir minigame vardır (Görev Kontrol). Oyuncu sistemini görsel, video ya da metin olarak paylaşabilir.
Doğrulama ve bilinen eksikler: [docs/PROGRESS.md](docs/PROGRESS.md).

| Hız | Bitirme süresi (bot simülasyonu, gerçek zaman) |
|:-:|---|
| ×1 | ~7,5–13 saat |
| ×3 | ~2,5–4,5 saat |
| ×10 | ~45–80 dakika |

Hız ilk ekranda seçilir ve her an değiştirilebilir. Oyun kapalıyken sistem aynı hızda çalışmaya devam eder
(en fazla 8 saat gerçek zaman, sonra hızla çarpılır).

## Çalıştırma

Node ≥ 22.18 gerekir (TypeScript dosyaları doğrudan Node ile çalışır).

```bash
npm install
npm run dev            # geliştirme sunucusu (http://localhost:5173)
```

## Build ve yayınlama

Oyun tamamen statiktir. Backend yok, kayıt tarayıcının `localStorage`'ında tutulur.

```bash
npm run build          # dist/: statik site + PWA (manifest, ikonlar, service worker)
npm run build:single   # dist-single/index.html: her şey gömülü tek dosya
npm run preview        # dist/ klasörünü yerelde sunar
```

- **GitHub Pages:** `main`'e her push'ta `.github/workflows/pages.yml` testleri çalıştırır, `dist/`'i derler ve
  yayınlar. Elle tetiklemek için: `gh workflow run pages.yml`.
- **`dist/`** herhangi bir statik barındırmaya (GitHub Pages, Netlify, itch.io HTML5, nginx) olduğu gibi yüklenir.
  Yollar görelidir (`base: './'`), alt klasörde de çalışır. İlk ziyaretten sonra oyun çevrimdışı açılır ve
  "uygulama olarak yükle" ile kurulabilir. Service worker yalnızca https veya localhost üzerinde çalışır.
- **`dist-single/index.html`** (~400 KB, gzip ~190 KB) çift tıklayıp `file://` ile açılabilir. Script, stil ve
  fontlar içine gömülüdür, hiçbir ağ isteği yapmaz. Service worker ve "yükle" özelliği bu sürümde yoktur.

## Testler ve araçlar

```bash
npm run typecheck      # tsc --noEmit (strict)
npm test               # Vitest: simülasyon, ekonomi, kayıt, ilerleme, içerik, yerleşim, son görev
npm run balance        # headless bot simülasyonu: pacing tablosu (diğer modlar: tools/balance/run.ts başlığı)
npm run balance -- checks   # denge kontrolleri, başarısızlıkta çıkış kodu 1
npm run balance:mission     # son görev botları (-- checks, -- trace <bot>, -- fixture)
npm run balance:minigames   # Görev Kontrol minigame'lerinin zorluk botları (-- checks)
npm run e2e            # Chromium'da uçtan uca smoke test (önce iki build de alınmalı)
npm run e2e:shots      # aynısı + docs/screenshots/ ekran görüntüleri
npm run check          # hepsi sırayla: typecheck, test, denge, iki build, e2e
npm run icons          # public/icons/ ikonlarını yeniden üretir
npm run docs:content   # docs/CONTENT.md içerik referansını yeniden üretir
npm run dev:stages     # geliştirici modunun hazır aşamalarını yeniden üretir (denge değişince)
```

E2E testi `playwright-core` ile sistemdeki Chromium'u kullanır (varsayılan `/usr/bin/chromium`, değiştirmek için
`CHROMIUM_PATH`). Tarayıcı indirmez.

## Yapı

```text
src/
  core/sim/       saf simülasyon modeli: stat pipeline, kapasiteler, darboğaz, waterfall kayıp dağılımı
  core/minigames/ son görevin minigame'leri (saf, deterministik)
  share/         paylaşım kartları (model saf, çizim canvas)
  core/game/      oyun durumu, satın alma, araştırma, zaman entegrasyonu, çevrimdışı, otomasyon, olaylar, prestij, kayıt
  core/content/   veri: yükseltmeler, araştırmalar, olaylar, başarımlar, perk'ler, ansiklopedi, son görev
  app/            tarayıcı tarafı: store, aksiyonlar, oyun döngüsü, sekme kilidi, PWA kaydı, ses/bildirim eşlemesi
  render/         320×180 pixel-art kart: yerleşim (saf), çizim, palet, 5×7 font; son görevin sonda sahnesi
  audio/          WebAudio ile üretilen efektler ve müzik (ses dosyası yok)
  ui/             Preact bileşenleri ve stiller
tools/            denge simülatörü, e2e smoke test, ikon ve doküman üreticileri
tests/            Vitest testleri
prototype/        Phase 0 referans denge modeli (golden testler buna karşı çalışır)
docs/             tasarım ve teknik dokümanlar: başlangıç noktası docs/README.md
```

## Dokümanlar

[docs/README.md](docs/README.md) bütün dokümanları listeler. Kısa yol:
[GAME_DESIGN](docs/GAME_DESIGN.md), [SIMULATION_MODEL](docs/SIMULATION_MODEL.md),
[CONTENT](docs/CONTENT.md) (üretilmiş içerik referansı), [TECHNICAL_DESIGN](docs/TECHNICAL_DESIGN.md),
[BALANCING](docs/BALANCING.md), [DECISIONS](docs/DECISIONS.md), [MISSION_CARRINGTON](docs/MISSION_CARRINGTON.md) (son görev).
