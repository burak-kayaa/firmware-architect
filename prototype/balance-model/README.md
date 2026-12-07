# Balance Model (design-phase prototype)

Firmware Architect'in simülasyon formüllerinin **çalıştırılabilir referansı** ve headless ekonomi simülatörü.
Oyun kodu değildir. Amacı, tasarımdaki sayıları kod yazılmadan önce doğrulamaktır (spec §28.2).

| Dosya | İçerik |
|---|---|
| `model.ts` | Saf ve deterministik model: stat pipeline (`computeStats`), `evaluate` (talep, kapasiteler, throughput, binding, waterfall, güç/termal governor), kurulum kapıları, maliyet, tıklama, offline. [docs/SIMULATION_MODEL.md](../../docs/SIMULATION_MODEL.md) dokümanının kod karşılığı. |
| `content.ts` | Başlangıç sistemi (`BASE`) ve 25 yükseltmelik katalog (`CATALOGUE`). [docs/UPGRADE_CATALOG.md](../../docs/UPGRADE_CATALOG.md) bu dosyadan türetildi. |
| `sim.ts` | Strateji botları, olay güdümlü koşucu, raporlar ve property kontrolleri |

## Çalıştırma

Node ≥ 22.18 (TypeScript type stripping) gerekir. Bağımlılık yok, kurulum gerekmez.

```bash
node sim.ts            # bütün raporlar
node sim.ts pacing     # botların ilerleme tablosu + bağlayıcı kaynak payları
node sim.ts log        # greedy-noclick satın alma günlüğü
node sim.ts moments    # kilit anlardaki snapshot'lar (ilk darboğazlar, çağlar, throttling)
node sim.ts catalog    # her yükseltme seviyesinin ilk alım zamanı + "anlık kazanç sağlamayanlar"
node sim.ts whatif     # ilk darboğazdaki what-if tablosu
node sim.ts checks     # property kontrolleri (başarısızsa exit code 1)
node sim.ts speed      # oyun hızı ayarı (×1 / ×3 / ×10) karşılaştırması ve tam ölçekleme kontrolü
```

`npm run sim`, `npm run pacing` ve `npm run checks` da aynı işi yapar.

## Dengeyi değiştirme akışı

1. `content.ts` içinde sayıyı değiştir (formül değişikliği gerekiyorsa `model.ts`).
2. `node sim.ts checks` çalıştır. Hepsi geçmeli.
3. `node sim.ts pacing` ve `catalog` çıktısını [docs/BALANCING.md](../../docs/BALANCING.md) ile karşılaştır.
4. Değişikliği ve nedenini BALANCING.md §6'ya, gerekiyorsa UPGRADE_CATALOG.md'ye işle.

## Sınırlar

- Botlar sezgisel stratejilerdir, insan değildir. Offline dönüş döngüsü modellenmedi.
- Görselleştirme, kayıt sistemi ve UI yok. Bunlar oyunun kendisinde (Phase 1+).
- `content.ts`'te stat adı yazım hatalarını yakalayan doğrulama yok. Phase 1'de content doğrulama testiyle eklenecek.

## Phase 1'deki rolü

Formüller `src/core/sim`'e taşınır. Bu modelin senaryo çıktıları golden JSON olarak dışa aktarılır ve üretim
core'u bunlarla 1e-9 göreli toleransla eşleşmek zorundadır. Bot simülatörü `tools/balance` altına taşınıp üretim
core'unu kullanır ve CI'da pacing bant testlerini çalıştırır.
