// Generates docs/CONTENT.md, the complete content reference, from src/core/content/.
// Run after every content change: npm run docs:content

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOGUE } from '../src/core/content/upgrades.ts';
import { RESEARCH } from '../src/core/content/research.ts';
import { EVENTS } from '../src/core/content/events.ts';
import { ACHIEVEMENTS } from '../src/core/content/achievements.ts';
import { PERKS, PRESTIGE_CREDIT_UNIT, PRESTIGE_EXPONENT, PRESTIGE_MIN_ERA } from '../src/core/content/prestige.ts';
import { ENCYCLOPEDIA } from '../src/core/content/encyclopedia.ts';
import { ERA_NAMES } from '../src/core/game/engine.ts';
import { fmt, fmtDuration } from '../src/core/format.ts';
import { rawCost, type Mod, type Req, type UpgradeDef } from '../src/core/sim/model.ts';
import {
  AP_BONUS, CRUISE_S, GOAL_SHARE, GRADES, MISSION_UPGRADES, SPACE_ENV, STORM_EVENTS, STORM_S, WAVES, FLIGHT_EVENTS,
} from '../src/core/content/mission.ts';

const name = (id: string) => [...CATALOGUE, ...MISSION_UPGRADES].find((d) => d.id === id)?.name ?? RESEARCH.find((r) => r.id === id)?.name ?? id;
const reqText = (r: Req) => `${name(r.id)}${r.level && r.level > 1 ? ` L${r.level}` : ''}`;
const num = (v: number) => (Math.abs(v) >= 1e6 ? fmt(v) : Number(v.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 }));
const mod = (m: Mod) => `\`${m.stat}\` ${m.op === 'set' ? '=' : m.op === 'add' ? (m.v >= 0 ? '+' : '−') : '×'}${num(m.op === 'add' ? Math.abs(m.v) : m.v)}`;
const cell = (s: string) => s.replace(/\|/g, '\\|');

function effects(d: UpgradeDef): string {
  const e = d.effects;
  if ('perLevel' in e) return `seviye başına ${e.perLevel.map(mod).join(', ')}`;
  if (e.levels.length === 1) return e.levels[0].map(mod).join(', ');
  return e.levels.map((ms, i) => `L${i + 1}: ${ms.length ? ms.map(mod).join(', ') : '—'}`).join('; ');
}

function cost(d: UpgradeDef): string {
  const first = rawCost(d, 0);
  if (d.maxLevel === 1) return fmt(Math.ceil(first));
  const last = rawCost(d, d.maxLevel - 1);
  const growth = 'growth' in d.cost ? `, ×${d.cost.growth}` : ', tablo';
  return `${fmt(Math.ceil(first))} → ${fmt(Math.ceil(last))}${growth}`;
}

const KIND: Record<string, string> = { production: 'Production', infrastructure: 'Infrastructure', automation: 'Automation' };
const out: string[] = [];
const p = (s = '') => out.push(s);

p('# Firmware Architect: İçerik Referansı (v1.0)');
p();
p('> **Üretilmiş dosya.** `npm run docs:content` bu dosyayı `src/core/content/` içinden yeniden yazar. Elle düzenleme:');
p('> içerik değişince komutu çalıştır. Oyun metinleri İngilizcedir, açıklamalar Türkçe.');
p('> Era 1–2 yükseltmelerinin tasarım gerekçeleri: [UPGRADE_CATALOG.md](UPGRADE_CATALOG.md).');
p();
p('## Özet');
p();
p('| Era | Ad | Yükseltme | Toplam seviye | Araştırma |');
p('|:-:|---|:-:|:-:|:-:|');
for (let era = 1; era <= 6; era++) {
  const ups = CATALOGUE.filter((d) => d.era === era);
  p(`| ${era} | ${ERA_NAMES[era]} | ${ups.length} | ${ups.reduce((a, d) => a + d.maxLevel, 0)} | ${RESEARCH.filter((r) => r.era === era).length} |`);
}
p(`| | **Toplam** | **${CATALOGUE.length}** | **${CATALOGUE.reduce((a, d) => a + d.maxLevel, 0)}** | **${RESEARCH.length}** |`);
p();
p(`Son görev (Era 7, Final Mission: Carrington): ${MISSION_UPGRADES.length} görev yükseltmesi, ${RESEARCH.filter((r) => r.era === 7).length} araştırma, ${STORM_EVENTS.length} fırtına olayı.`);
p();
p(`Ayrıca ${EVENTS.length} sistem olayı, ${ACHIEVEMENTS.length} başarım, ${PERKS.length} kalıcı perk ve ${ENCYCLOPEDIA.length} ansiklopedi girdisi.`);
p();
p('Okuma notları:');
p();
p('- **Maliyet:** ilk seviye → son seviye ve büyüme çarpanı (`ceil(taban × büyüme^L)`). Prestij perk\'i "Design Reuse" bunu düşürür.');
p('- **Etki:** stat pipeline\'ına giren modifier\'lar (`=` set, `+` add, `×` mul). Stat anlamları: [SIMULATION_MODEL.md](SIMULATION_MODEL.md).');
p('- **Dinamik üst sınır:** seviye sınırı bir platform stat\'ından gelir (örnek: 8-bit MCU\'da 8 ADC kanalı).');
p('- **Emekli:** belirtilen yükseltme alınınca mağazadan kalkar, etkisi sürer.');
p();

for (let era = 1; era <= 6; era++) {
  p(`## Era ${era}: ${ERA_NAMES[era]}`);
  p();
  for (const d of CATALOGUE.filter((x) => x.era === era)) {
    p(`### ${d.name} (\`${d.id}\`)`);
    p();
    const facts = [
      `${d.category}, ${KIND[d.kind]}${d.firmware ? ', firmware' : ''}`,
      `${d.maxLevel} seviye${d.maxLevelStat ? ` (dinamik üst sınır: \`${d.maxLevelStat}\`)` : ''}`,
      `maliyet ${cost(d)}`,
    ];
    p(`- ${facts.join('; ')}`);
    const reqs = [...(d.requires ?? []).map(reqText), ...(d.research ? [`araştırma: ${name(d.research)}`] : [])];
    if (reqs.length) p(`- Koşul: ${reqs.join(', ')}`);
    if (d.levelRequires) {
      p(`- Seviye koşulları: ${Object.entries(d.levelRequires).map(([l, rs]) => `L${l} için ${rs.map(reqText).join(', ')}`).join('; ')}`);
    }
    if (d.retiredBy) p(`- Emekli: ${name(d.retiredBy)} alınınca`);
    if (d.teaser) p('- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür');
    if (d.levelNames) p(`- Seviyeler: ${d.levelNames.join(', ')}`);
    p(`- Etki: ${effects(d)}`);
    p(`- Kart: "${d.desc}"`);
    if (d.tradeoff) p(`- Trade-off: "${d.tradeoff}"`);
    p();
  }
}

p('## Araştırma ağacı');
p();
p('Araştırma krediyi başta öder, sonra oyun zamanı ister (süreler araştırma hızı 1 içindir). Bitince adındaki yükseltmeleri açar.');
p();
p('| Era | Araştırma | Dal | Maliyet | Süre | Koşul | Açar |');
p('|:-:|---|---|--:|--:|---|---|');
for (const r of RESEARCH) {
  const req = [...(r.requires ?? []).map(name), ...(r.requiresUpgrades ?? []).map(reqText)].join(', ') || '—';
  const unlocks = [...CATALOGUE, ...MISSION_UPGRADES].filter((d) => d.research === r.id).map((d) => d.name).join(', ') || '—';
  p(`| ${r.era} | ${r.name} (\`${r.id}\`) | ${r.branch} | ${fmt(r.cost)} | ${fmtDuration(r.duration)} | ${cell(req)} | ${cell(unlocks)} |`);
}
p();

p('## Era 7: Final Mission: Carrington');
p();
p('Sistem tamamlanınca (Custom ASIC) açılan isteğe bağlı oyun sonu görevi. Tasarım: [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md).');
p(`Görev yükseltmeleri yalnızca sondaya kurulur; yer sistemine dokunmaz. Fırlatma kapısı: sakin uzayda sonda, yer sisteminin başarılı işlemlerinin %${GOAL_SHARE * 100}'sini döndürmeli.`);
p(`Yolculuk ${fmtDuration(CRUISE_S)}, fırtına ${fmtDuration(STORM_S)} (her zaman ×1). Not: sakin uzaydaki aynı sondaya göre bilim oranı, ${GRADES.filter((g) => g.min > 0).map((g) => `${g.grade} ≥ %${Math.round(g.min * 100)}`).join(', ')}; her safe mode notu bir kademe düşürür.`);
p(`AP ödülü: ${Object.entries(AP_BONUS).map(([g, a]) => `${g} ${a}`).join(', ')}. Her başarılı görev Flight Heritage'ı bir artırır (en çok 5).`);
p();
p(`Uzay ortamı (\`${SPACE_ENV.id}\`, sondada her zaman açık): ${effects(SPACE_ENV)}`);
p();
for (const d of MISSION_UPGRADES) {
  p(`### ${d.name} (\`${d.id}\`)`);
  p();
  p(`- ${d.category}, ${KIND[d.kind]}${d.firmware ? ', firmware (fırlatmadan sonra OTA ile gönderilebilir)' : ', donanım (fırlatmada donar)'}; ${d.maxLevel} seviye; maliyet ${cost(d)}`);
  if (d.research) p(`- Koşul: araştırma: ${name(d.research)}`);
  if (d.levelNames) p(`- Seviyeler: ${d.levelNames.join(', ')}`);
  p(`- Etki: ${effects(d)}`);
  p(`- Kart: "${d.desc}"`);
  if (d.tradeoff) p(`- Trade-off: "${d.tradeoff}"`);
  p();
}
p('### Fırtına evreleri');
p();
p('| Evre | Süre | Akı | Işık gecikmesi | Özel |');
p('|---|---|---|--:|---|');
for (const w of WAVES) {
  const extra = [w.ambient ? `ortam +${w.ambient} °C` : '', w.downlink !== undefined ? `downlink ×${w.downlink}` : '', w.blackout ? 'radyo karartması (dakikada 20 sn)' : ''].filter(Boolean).join(', ') || '—';
  p(`| ${w.id} | ${w.start}–${w.end} sn | ${w.flux[0]} → ${w.flux[1]} | ${w.delay} sn | ${extra} |`);
}
p();
p('### Uçuş olayları');
p();
p('| Olay | Hasar/sn | Evreler | Elle çözüm | Etki |');
p('|---|--:|---|---|---|');
for (const e of FLIGHT_EVENTS) p(`| ${e.name}${e.burns ? ' (düzeltilmezse düğüm yanar)' : ''} | ${e.damage} | ${e.waves.map((w) => WAVES[w].id).join(', ')} | ${e.fix} | ${e.mods.map(mod).join(', ')} |`);
p();

p('## Sistem olayları');
p();
p('Olaylar yalnızca tasarım onları mümkün kıldığında çıkar (örnek: Buffer Overflow yalnızca RAM darboğazında).');
p('Çevrimdışıyken olay olmaz. "Automatic Fault Recovery" etkin olayları birkaç saniyede kendisi giderir.');
p();
p('| Olay | Ne oldu | Elle çözüm | Önleme | Etki |');
p('|---|---|---|---|---|');
for (const e of EVENTS) p(`| ${e.name} | ${cell(e.desc)} | ${e.fix} | ${cell(e.prevention)} | ${e.mods.map(mod).join(', ')} |`);
p();

p('## Başarımlar');
p();
p('Başarımlar ekonomiye dokunmaz. Sayıları arttıkça kartın lehim maskesi renkleri açılır.');
p();
p('| Başarım | Koşul |');
p('|---|---|');
for (const a of ACHIEVEMENTS) p(`| ${a.name} | ${cell(a.desc)} |`);
p();

p('## Prestij: Next Silicon Generation');
p();
p(`Era ${PRESTIGE_MIN_ERA}'ten itibaren açılır. Architecture Points: \`AP = floor((bu nesilde kazanılan kredi / ${fmt(PRESTIGE_CREDIT_UNIT)})^${PRESTIGE_EXPONENT})\`.`);
p('Yeni nesilde kart sıfırdan başlar. Başarımlar, ayarlar ve perk\'ler kalır.');
p();
p('| Perk | Maks. seviye | AP (ilk üç seviye) | Etki |');
p('|---|:-:|---|---|');
for (const k of PERKS) p(`| ${k.name} (\`${k.id}\`) | ${k.maxLevel} | ${k.granted ? 'son görevde kazanılır' : [0, 1, 2].map((l) => k.cost(l)).join(', ')} | ${cell(k.desc)} |`);
p();

p('## Ansiklopedi');
p();
p(`${ENCYCLOPEDIA.length} girdi. Her girdi ilgili teknoloji oyunda ilk kez göründüğünde açılır.`);
p();
p(ENCYCLOPEDIA.map((e) => e.title).join(', ') + '.');
p();

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
writeFileSync(join(root, 'docs', 'CONTENT.md'), out.join('\n'));
console.log(`docs/CONTENT.md: ${out.length} lines`);
