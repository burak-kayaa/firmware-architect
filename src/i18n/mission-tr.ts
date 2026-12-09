// Son görevin Türkçe içeriği: görev yükseltmeleri ve fırtına olayları (kimlikler src/core/content/mission.ts ile aynı).
// Sondanın da yaşayabildiği yer olaylarının çevirisi content-tr.ts içindeki TR_EVENTS'ten gelir.

import type { EventText, UpgradeText } from './content-tr.ts';

export const TR_MISSION_UPGRADES: Record<string, UpgradeText> = {
  rtg: {
    name: 'RTG Güç Kaynağı',
    desc: 'Plütonyumun bozunma ısısı elektriğe dönüşür. Sondanın bütün güç bütçesi.',
    levelNames: ['70 W MMRTG', '100 W Çift MMRTG', '130 W Yeni nesil RTG'],
  },
  rad_hard_process: {
    name: 'Radyasyona Dayanıklı Süreç',
    desc: 'ASIC’i radyasyona dayanıklı bir süreçte yeniden üretir: çok daha az bozulma, neredeyse hiç latch-up.',
    tradeoff: 'Rad-hard silikon daha yavaştır (saat −%25) ve döngü başına %40 daha fazla enerji ister.',
  },
  tmr: {
    name: 'Üçlü Modüler Yedeklilik',
    desc: 'Kritik sonuçları üç kez hesaplar ve oylar. Tek bir bozulma oylamada kaybeder.',
    tradeoff: 'Oylanan her yol CPU döngüsü harcar; tam TMR mantık gücünü de katlar.',
    levelNames: ['Seçici TMR', 'Tam TMR'],
  },
  radiation_shielding: {
    name: 'Radyasyon Kalkanı',
    desc: 'Parçacıklarla silikon arasına metal: seviye başına %20 daha az akı.',
    tradeoff: 'Kalkan ısıyı da hapseder: seviye başına +%8 termal direnç.',
    levelNames: ['Alüminyum kasa', 'Tantal nokta kalkanları', 'Kademeli-Z kalkan'],
  },
  latchup_protection: {
    name: 'Latch-up Koruması',
    desc: 'Akım sınırlayıcılar her besleme hattını izler ve kilitlenen düğümü Dünya’yı beklemeden 2 saniyede kapatıp açar.',
    tradeoff: 'Algılama dirençleri ve anahtarlar kart gücünün %3’ünü harcar.',
  },
  memory_scrubbing: {
    name: 'Bellek Taraması',
    desc: 'Her bellek sözcüğünü arka planda okur ve ikinci bir bit çevrilip onu ölümcül yapmadan ECC’nin onarmasını sağlar.',
    tradeoff: '%10 daha fazla bellek trafiği.',
  },
  deep_space_link: {
    name: 'Derin Uzay Bağlantısı',
    desc: 'Bilim verisi için eve daha hızlı bir yol. Temel X-band bağlantı dardır.',
    levelNames: ['Ka-band yüksek kazançlı anten', 'Yüksek güçlü Ka-band', 'Optik (lazer) terminal'],
  },
  onboard_compression: {
    name: 'Sondada Sıkıştırma',
    desc: 'Sonuçları göndermeden önce sıkıştırır: işlem başına %70 daha az bayt.',
    tradeoff: 'İşlem başına %8 daha fazla CPU döngüsü.',
  },
  ssr: {
    name: 'Katı Hal Kayıt Cihazı',
    desc: 'Anten Dünya’ya ulaşamazken bilim verisini saklar ve sonra gönderir. Hiçbir şey kaybolmaz.',
    tradeoff: '1 W çeker.',
  },
  fdir: {
    name: 'FDIR',
    desc: 'Arıza Tespiti, Yalıtımı ve Kurtarma: sonda her fırtına arızasını 2 saniye içinde kendisi düzeltir. Işık gecikmesi artık önemsizdir.',
  },
};

export const TR_STORM_EVENTS: Record<string, EventText> = {
  seu: {
    name: 'Tekil Olay Bozulması (SEU)',
    fix: 'Durumu eşitle',
    prevention: 'ECC, CRC, Bellek Taraması, TMR, rad-hard süreç ya da kalkan.',
    desc: 'Bir proton bellekte ve mantıkta bitleri çevirdi. Bozuk sonuçlar eve gönderiliyor.',
  },
  sel: {
    name: 'Tekil Olay Kilitlenmesi (SEL)',
    fix: 'Düğümü kapat-aç',
    prevention: 'Latch-up Koruması bunu 2 sn’de temizler. Rad-hard süreç neredeyse önler. Güç payı akımı karşılar.',
    desc: 'Bir ağır iyon parazitik bir yol açtı: bir düğüm 6 W çekiyor ve ısınıyor. 30 sn içinde kapatılıp açılmazsa yanar.',
  },
  sefi: {
    name: 'Tekil Olay İşlev Kesintisi (SEFI)',
    fix: 'Donanımsal reset',
    prevention: 'Watchdog Timer ve Fault Recovery kilitlenmeyi kısaltır, FDIR yarıya indirir. Sertleştirme seyrekleştirir.',
    desc: 'Bir kontrol yazmacına isabet oldu: işlemci dondu. Resetlenene kadar hiçbir şey işlenmiyor.',
  },
};
