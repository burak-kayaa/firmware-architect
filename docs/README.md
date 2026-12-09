# Firmware Architect: Dokümanlar

Oyun v1.0 olarak tamamlandı. Dokümanların bir kısmı Phase 0'da (tasarım aşaması) yazıldı ve oyunun tamamı
yapıldıktan sonra güncellendi. Her dokümanın başındaki not, hangi bölümlerin **oyunun bugünkü hâlini** ve hangilerinin
**Phase 0 tasarım kaydını** anlattığını söyler.

| Doküman | İçerik | Durum |
|---|---|---|
| [PROGRESS.md](PROGRESS.md) | Ne yapıldı, ne doğrulandı, ne doğrulanmadı, sıradaki adımlar | Güncel |
| [GAME_DESIGN.md](GAME_DESIGN.md) | Konsept değerlendirmesi (A), core loop ve darboğaz mantığı (B), tam oyunun yapısı (C) | Güncel (C bölümü v1.0) |
| [SIMULATION_MODEL.md](SIMULATION_MODEL.md) | Kaynaklar, workload, throughput, gelir, güç/termal, Era 3–6 genişlemeleri, örnek senaryolar | Güncel (§15–19 v1.0) |
| [CONTENT.md](CONTENT.md) | Bütün yükseltmeler, araştırmalar, olaylar, başarımlar, perk'ler | **Koddan üretilir** (`npm run docs:content`) |
| [UPGRADE_CATALOG.md](UPGRADE_CATALOG.md) | Era 1–2'nin 25 yükseltmesinin tasarım gerekçeleri | Phase 0, sayıları hâlâ geçerli |
| [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md) | Teknoloji seçimi (E) ve mimari (F), uygulanan yapı (G) | Güncel (G bölümü v1.0) |
| [ART_DIRECTION.md](ART_DIRECTION.md) | Ekran yerleşimi, metrikler, mağaza, teşhis, palet, pixel art | Phase 0 + uygulama notları |
| [BALANCING.md](BALANCING.md) | Tam oyunun pacing sonuçları, hızlar, olaylar, denge kontrolleri, Phase 0 ayar geçmişi | Güncel (§0 v1.0) |
| [DECISIONS.md](DECISIONS.md) | Açık kararların sonuçları ve karar kaydı (D-001…D-041) | Güncel |
| [ROADMAP.md](ROADMAP.md) | Fazların durumu ve yayın sonrası iş listesi | Güncel |
| [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md) | Oyun sonu genişlemesi: görev, uçuş konfigürasyonu, güneş fırtınası (final boss), final ekranı, ödüller | Uygulandı (v1.0) |
| [BRIEF.md](BRIEF.md) | Orijinal master design prompt (değiştirilmeden). "spec §N" referansları buraya işaret eder. | Kaynak |
| [screenshots/](screenshots/) | `npm run e2e:shots` ile üretilen ekran görüntüleri | Üretilir |

**Önerilen okuma sırası:** PROGRESS → GAME_DESIGN §C → SIMULATION_MODEL → TECHNICAL_DESIGN §G → BALANCING §0 →
DECISIONS → CONTENT.

**Kurallar:**

- Doküman dili Türkçe. Teknik terimler ve oyun içi metinler İngilizce (D-011).
- Kod ile doküman çelişirse kod doğrudur, doküman düzeltilir. İçerik referansı bu yüzden koddan üretilir.
- Denge sayıları bot simülasyonundan gelir (`npm run balance`). Gerçek oyuncu verisi değildir.
