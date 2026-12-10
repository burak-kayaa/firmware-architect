// Türkçe oyun içeriği, kimliğe (id) göre. Sayısal seviye adları (Hz, baud, KB, MHz...) dile bağlı olmadığı için
// burada yoktur; İngilizce kaynaktaki değer kullanılır. Teknik terimler (DMA, RTOS, SPI, CAN...) olduğu gibi kalır.

export interface UpgradeText { name: string; desc: string; tradeoff?: string; levelNames?: string[] }
export interface NameDesc { name: string; desc: string }
export interface EventText { name: string; fix: string; prevention: string; desc: string }

export const TR_UPGRADES: Record<string, UpgradeText> = {
  // ---- Çağ 1
  sensor_expansion: {
    name: 'Sensör Genişletme',
    desc: 'Bir sensör kanalı daha ekler. Saniyede daha fazla örnek, daha fazla iş ve daha fazla gelir demek.',
    tradeoff: 'Daha fazla CPU, bellek, veri yolu ve güç yükü.',
  },
  sampling_rate: {
    name: 'Örnekleme Hızı Yükseltmesi',
    desc: 'Her sensörü daha sık örnekler. İş yükünü doğrudan katlar.',
    tradeoff: 'Her kaynak daha yüksek hıza yetişmek zorunda.',
  },
  processing_task: {
    name: 'Ek İşleme Görevi',
    desc: 'Ham örnekleri daha değerli bilgiye dönüştürür. Her aşama her işlemin değerini artırır.',
    tradeoff: 'İşlem başına daha fazla CPU döngüsü, yazılım boyutu ve bellek.',
    levelNames: ['Hareketli Ortalama Filtresi', 'Kalibrasyon ve Doğrusallaştırma', 'Olay Algılama',
      'Sinyal İstatistikleri', 'Veri Birleştirme', 'Sensör Füzyonu', 'Spektral Analiz (FFT)'],
  },
  clock_speed: {
    name: 'Saat Hızı Yükseltmesi',
    desc: 'MCU’yu daha hızlı bir kristalle çalıştırır. Hesaplama için saniyede daha fazla döngü.',
    tradeoff: 'Daha fazla güç ve ısı. Bloklayan beklemeleri kısaltmaz.',
  },
  compiler_optimization: {
    name: 'Derleyici Optimizasyonu',
    desc: 'Derleyicinin daha hızlı kod üretmesini sağlar. Aynı iş için daha az döngü.',
    tradeoff: 'Yüksek seviyeler daha çok kodu satır içine alır ve yazılımı büyütür.',
  },
  polling_optimization: {
    name: 'Yoklama Optimizasyonu',
    desc: 'ADC ve UART için meşgul beklemede daha az zaman harcar.',
    levelNames: ['Bloklamayan Yoklama', 'Uyarlamalı Yoklama'],
  },
  interrupt_firmware: {
    name: 'Kesme Tabanlı Yazılım',
    desc: 'Çevre birimleri yoklanmak yerine CPU’ya haber verir. Bloklayan beklemeler ortadan kalkar.',
    tradeoff: 'Artık her örnek ve her bayt kesme döngüsüne mal olur.',
  },
  state_machine: {
    name: 'Durum Makinesi Yazılımı',
    desc: 'Görevleri açık durumlar olarak yapılandırır. Birçok görev döngüyü paylaştığında daha az titreşim (jitter).',
  },
  sram_expansion: {
    name: 'SRAM Genişletme',
    desc: 'İşlenmekte olan örnek tamponları için daha fazla çalışma belleği.',
    tradeoff: 'Büyük bellek bankaları ek güç çeker.',
  },
  flash_expansion: {
    name: 'Flash Genişletme',
    desc: 'Daha büyük bir yazılım imajı için yer. Sığmayan yükseltmelerin önünü açar.',
    levelNames: ['+32 KB', '+64 KB', '+1 MB QSPI Flash', '+16 MB eMMC'],
  },
  buffer_optimization: {
    name: 'Tampon Optimizasyonu',
    desc: 'İşlenmekte olan her işlem daha az RAM gerektirir.',
    tradeoff: 'Yerinde işleme birkaç ek döngüye mal olur.',
    levelNames: ['Halka Tamponlar', 'Paketlenmiş Örnekler', 'Yerinde İşleme'],
  },
  uart_upgrade: {
    name: 'UART Yükseltmesi',
    desc: 'Ana bilgisayara daha hızlı seri bağlantı. Saniyede daha fazla telemetri baytı.',
  },
  binary_protocol: {
    name: 'Protokol Optimizasyonu',
    desc: 'İşlem başına daha az bayt gönderir.',
    tradeoff: 'Kodlama CPU döngüsüne mal olur.',
    levelNames: ['İkili Çerçeveleme', 'Delta Kodlama'],
  },
  power_supply: {
    name: 'Geliştirilmiş Güç Kaynağı',
    desc: 'Daha güçlü bir regülatör. Güç bütçesini artırır.',
  },
  watchdog_timer: {
    name: 'Watchdog Zamanlayıcısı',
    desc: 'Kilitlenen sistemi otomatik olarak sıfırlar. Sen yokken sistem daha iyi çalışmaya devam eder.',
    tradeoff: 'Watchdog’u beslemek biraz CPU zamanı harcar.',
  },
  mcu_32bit: {
    name: '32 Bit MCU Yükseltmesi',
    desc: 'Sistemi 32 bitlik ARM Cortex-M sınıfı bir MCU’ya taşır: daha geniş veri yolu, PLL saati, daha fazla bellek ve çevre birimi.',
    tradeoff: '16 MHz’te başlar: saat yükseltmeleri yeni yongada sıfırdan başlar.',
  },
  // ---- Çağ 2
  clock_speed_32: {
    name: 'Saat Hızı Yükseltmesi (PLL)',
    desc: '32 bitlik çekirdeğin PLL çarpanını yükseltir.',
    tradeoff: 'Yüksek saat daha yüksek çekirdek gerilimi ister: güç hızdan daha çabuk artar.',
  },
  fpu_enable: {
    name: 'Donanım FPU',
    desc: 'Kayan nokta hesapları yazılım öykünmesi yerine donanımda.',
  },
  dma_controller: {
    name: 'DMA Denetleyicisi',
    desc: 'Çevre birimi verisini CPU’nun sürekli müdahalesi olmadan belleğe taşır.',
    tradeoff: 'DMA tanımlayıcıları ve tamponları RAM ister.',
  },
  rtos: {
    name: 'RTOS',
    desc: 'Gerçek zamanlı bir çekirdek birçok görevi neredeyse hiç titreşim olmadan zamanlar.',
    tradeoff: 'Çekirdek RAM’i, flash ve sabit bir zamanlama yükü.',
  },
  spi_link: {
    name: 'SPI İletişimi',
    desc: 'Ana bilgisayara senkron, yüksek hızlı bir bağlantı.',
    tradeoff: 'Alıcı-verici ve sürücüsü güç ve flash harcar.',
  },
  power_management: {
    name: 'Güç Yönetimi',
    desc: 'CPU yapacak işi olmadığında uyur.',
    tradeoff: 'Uyanmak örnek başına birkaç döngüye mal olur.',
  },
  dynamic_clock_scaling: {
    name: 'Dinamik Saat Ölçekleme',
    desc: 'Gerilimi saatle birlikte ölçekler (DVFS). Yüksek saatler daha az enerji harcar.',
  },
  heat_sink: {
    name: 'Soğutucu',
    desc: 'Alüminyum kanatçıklar ısıyı yayar. Yonga aynı güçte daha serin kalır.',
  },
  active_cooling: {
    name: 'Aktif Soğutma',
    desc: 'Bir fan soğutucunun içinden hava geçirir.',
    tradeoff: 'Fanın kendisi de güç ister.',
    levelNames: ['Soğutma Fanı'],
  },
  bottleneck_analyzer: {
    name: 'Darboğaz Analizörü',
    desc: 'Sistemin profilini çıkarır ve en hızlı amorti olan yükseltmeyi Önerilen olarak işaretler.',
  },
  // ---- Çağ 3
  sensor_hub: {
    name: 'I2C Sensör Yolu Genişletme',
    desc: 'Port genişleticiler ve bir I2C sensör yolu: 16 sensör daha için yer.',
  },
  high_speed_adc: {
    name: 'Yüksek Hızlı ADC',
    desc: 'Daha hızlı bir dönüştürücü 5 kHz’e kadar örnekleme sağlar.',
    tradeoff: 'Her sensör kanalı biraz daha fazla güç çeker.',
  },
  rt_control: {
    name: 'Gerçek Zamanlı Kontrol Döngüsü',
    desc: 'Döngüyü kapatır: sistem artık katı son tarihlerle eyleyicileri sürer.',
    tradeoff: 'CPU %100’e yaklaştığında gerçek zamanlı görevler son tarihleri kaçırır.',
    levelNames: ['PID Kontrol Döngüsü', 'Alan Yönelimli Motor Kontrolü', 'Model Öngörülü Kontrol', 'Güvenlik İzleyicisi (SIL 2)'],
  },
  priority_scheduling: {
    name: 'Öncelikli Zamanlama',
    desc: 'Acil görevler daha az acil olanların önüne geçer; böylece yük altında son tarihler tutturulur.',
    tradeoff: 'EDF biraz daha fazla çekirdek muhasebesi gerektirir.',
    levelNames: ['Sabit Öncelikli Kesintili', 'En Yakın Son Tarih Önce (EDF)'],
  },
  message_queues: {
    name: 'Mesaj Kuyrukları',
    desc: 'Görevler veriyi paylaşılan değişkenler yerine kuyruklar üzerinden aktarır.',
    tradeoff: 'Kuyruk depolaması statik RAM ister.',
  },
  task_sync: {
    name: 'Görev Senkronizasyonu',
    desc: 'Öncelik kalıtımlı mutex’ler ve semaforlar. Kilitlenmeyi ve öncelik terselmesini önler.',
  },
  memory_pool: {
    name: 'Bellek Havuzu Ayırıcı',
    desc: 'malloc yerine sabit boyutlu bloklar: parçalanma yok, sızıntı yok.',
  },
  zero_copy: {
    name: 'Sıfır Kopyalı İşleme',
    desc: 'Görevler veriyi kopyalamak yerine tamponlara işaretçi aktarır.',
  },
  external_memory: {
    name: 'Harici SDRAM',
    desc: 'Bellek yolunda büyük bir harici bellek yongası.',
    tradeoff: 'Güç ve ara sıra bit kaymaları (arızalar).',
  },
  cache: {
    name: 'Komut ve Veri Önbelleği',
    desc: 'Sık kullanılan kodu ve veriyi çekirdeğe yakın tutar: daha az bekleme döngüsü ve daha az bellek trafiği.',
  },
  mcu_m7: {
    name: 'Süperskaler MCU Yükseltmesi',
    desc: 'Daha hızlı PLL’li, çift komut yayınlı Cortex-M7 sınıfı bir çekirdek: 330 MHz’e kadar ve 512 KB SRAM.',
    tradeoff: 'Saat aralığının üst ucunda MHz başına daha fazla güç.',
  },
  thermal_pad: {
    name: 'Isıl Arayüz Pedleri',
    desc: 'Yongalarla soğutucu arasında daha iyi ısıl temas.',
  },
  instruction_optimization: {
    name: 'Sıcak Yol Optimizasyonu',
    desc: 'Yazılımın profilini çıkarır ve en sık çalışan döngüleri elle yeniden yazar.',
  },
  dsp_extension: {
    name: 'DSP Komut Uzantısı',
    desc: 'SIMD çarp-topla komutları sinyal işleme kodunun maliyetini yarıya indirir.',
  },
  dual_core: {
    name: 'Çift Çekirdekli MCU',
    desc: 'İkinci bir çekirdek; RTOS görevleri ikisinde birden çalıştırır (SMP).',
    tradeoff: 'Çekirdekler eşgüdüm kurmak zorunda: paralel verim %100’ün altında. Dinamik güç iki katı.',
  },
  crc: {
    name: 'CRC Hata Algılama',
    desc: 'Sağlama toplamları bozuk çerçeveleri algılar; böylece güvenilmek yerine yeniden gönderilirler.',
  },
  fault_recovery: {
    name: 'Arıza Kurtarma',
    desc: 'Tüm sistem yerine yalnızca başarısız görevi yeniden başlatır. Sıfırlamalar çok daha az zaman kaybettirir.',
  },
  can_bus: {
    name: 'CAN Yolu',
    desc: 'Dayanıklı, çok düğümlü bir saha yolu. Sisteme daha fazla denetleyici katılmadan önce gereklidir.',
    tradeoff: 'SPI’ye göre yavaştır; değeri güvenilirlik ve hakemlikten gelir.',
  },
  rnd_lab: {
    name: 'Ar-Ge Laboratuvarı',
    desc: 'Daha fazla mühendis: araştırmalar paralel yürür ve daha çabuk biter.',
    levelNames: ['İkinci Araştırma Yuvası', 'Laboratuvar Ekipmanı', 'Simülasyon Kümesi'],
  },
  auto_buyer_prod: {
    name: 'Otomatik Alıcı: İş Yükü',
    desc: 'Geliri artıran ve harcama sınırına uyan iş yükü yükseltmelerini otomatik olarak satın alır.',
  },
  // ---- Çağ 4
  node_expansion: {
    name: 'Ek Denetleyici Düğümü',
    desc: 'Kendi sensörleri olan başka bir denetleyici kartı saha yolu üzerinden sisteme katılır.',
    tradeoff: 'Düğümler eşgüdüm kurmalı (paralel verim), ağı ve güç kaynağını paylaşmalı; ayrıca yeni arıza noktaları eklenir.',
    levelNames: ['2 düğüm', '3 düğüm', '4 düğüm', '5 düğüm', '6 düğüm', '7 düğüm', '8 düğüm'],
  },
  distributed_apps: {
    name: 'Dağıtık Uygulamalar',
    desc: 'Her düğümden gelen veriyi daha değerli sonuçlara dönüştüren uygulamalar.',
    tradeoff: 'İşlem başına daha fazla döngü, ağ trafiği ve görev.',
    levelNames: ['Düğümler Arası Sensör Füzyonu', 'Kestirimci Bakım', 'Filo Koordinasyonu'],
  },
  ethernet: {
    name: 'Endüstriyel Ethernet',
    desc: 'Düğümlerle ana bilgisayar arasında anahtarlamalı bir Ethernet omurgası.',
    tradeoff: 'TCP/IP yığını RAM ve flash ister; PHY’ler güç ister.',
    levelNames: ['100 Mbit/s', 'Gigabit'],
  },
  time_sync: {
    name: 'Saat Senkronizasyonu (PTP)',
    desc: 'Tüm düğümler mikrosaniye hassasiyetinde tek bir zaman tabanını paylaşır; böylece daha az bekleyerek eşgüdüm kurarlar.',
  },
  dedicated_controller: {
    name: 'Özel G/Ç Denetleyicisi',
    desc: 'Her düğümdeki küçük bir yardımcı işlemci sensör kesmelerini üstlenir; ana çekirdek uğraşmaz.',
    tradeoff: 'Düğüm başına beslenecek bir yonga daha.',
  },
  comm_offload: {
    name: 'İletişim Yükünü Aktarma',
    desc: 'Ağ denetleyicisi çerçevelemeyi ve sağlama toplamlarını donanımda yapar.',
  },
  load_balancer: {
    name: 'Dağıtık Yük Dengeleme',
    desc: 'İşi boş kapasitesi olan düğüme taşır.',
  },
  redundant_controller: {
    name: 'Yedek Denetleyici',
    desc: 'Bir düğüm arızalandığında sıcak yedek bir denetleyici devralır.',
    tradeoff: 'Yedek donanım her düğümde güç çeker.',
  },
  fault_tolerance: {
    name: 'Hataya Dayanıklı Yazılım',
    desc: 'Kontrol noktaları, oylama ve kademeli işlev kaybı, parçalar arızalandığında sonuçları doğru tutar.',
    tradeoff: 'Denetimler yaklaşık %1 CPU zamanı harcar.',
  },
  ecc_memory: {
    name: 'ECC Bellek',
    desc: 'Hata düzeltme kodları bellekteki tek bitlik kaymaları onarır.',
    tradeoff: 'Denetim bitleri bir miktar bellek kullanır.',
  },
  power_distribution: {
    name: 'Güç Dağıtım Ağı',
    desc: 'Yük noktası dönüştürücülü 24 V’luk bir omurga her düğümü besler.',
    levelNames: ['8 W hat', '30 W hat', '120 W hat', '500 W kabin kaynağı', '2 kW kabin kaynağı'],
  },
  voltage_regulator: {
    name: 'Verimli Gerilim Regülatörleri',
    desc: 'Daha dar gerilim paylı anahtarlamalı regülatörler daha az enerji harcar.',
  },
  auto_buyer_infra: {
    name: 'Otomatik Alıcı: Altyapı',
    desc: 'EĞER bir kaynak darboğazsa VE bir yükseltme onu harcama sınırın içinde rahatlatıyorsa O ZAMAN satın al.',
  },
  auto_fault_recovery: {
    name: 'Otomatik Arıza Kurtarma',
    desc: 'Sistem olayları saniyeler içinde otomatik olarak tanılanır ve giderilir.',
  },
  // ---- Çağ 5
  hp_soc: {
    name: 'Yüksek Başarımlı SoC',
    desc: 'Her düğüm önbellekli, yonga içi ara bağlantılı, endüstriyel sınıf silikondan dört çekirdekli bir uygulama işlemcisi alır.',
    tradeoff: '400 MHz’ten yeniden başlar; düğüm başına çok daha büyük güç ve ısı bütçesi.',
  },
  clock_speed_soc: {
    name: 'SoC Saat Ölçekleme',
    desc: 'SoC çekirdekleri için daha yüksek çalışma noktaları.',
    tradeoff: 'Güç saat ve gerilimle artar; ısı da peşinden gelir.',
  },
  multi_core: {
    name: 'Çok Çekirdekli İşleme',
    desc: 'Paralel görevler için düğüm başına daha fazla çekirdek.',
    tradeoff: 'Senkronizasyon yükü her çekirdekle artar.',
    levelNames: ['8 çekirdek', '16 çekirdek'],
  },
  sampling_hs: {
    name: 'Ultra Yüksek Hızlı Veri Toplama',
    desc: 'Sigma-delta ön katlar 20 kHz’e kadar örnekleme sağlar.',
  },
  hp_dsp_pipeline: {
    name: 'Gelişmiş Sinyal Zincirleri',
    desc: 'Ham dalga biçimlerini yüksek değerli içgörüye dönüştüren ağır sinyal işleme.',
    tradeoff: 'İşlem başına çok büyük DSP yükü ve bellek trafiği.',
    levelNames: ['Titreşim Spektrum Analizi', 'Uyarlamalı Hüzme Oluşturma', 'Radar Görüntüleme'],
  },
  dsp_coprocessor: {
    name: 'DSP Yardımcı İşlemcisi',
    desc: 'Özel bir sinyal işlemcisi tüm DSP sınıfı işi CPU’nun üzerinden alır.',
    tradeoff: 'Kendi darboğazı (Hızlandırıcı) olur ve güç çeker.',
    levelNames: ['DSP Çekirdeği', 'Çift DSP Çekirdeği'],
  },
  fpga_fabric: {
    name: 'FPGA Hızlandırıcı',
    desc: 'Sinyal zincirleri yeniden yapılandırılabilir mantığa sentezlenir: devasa paralel boru hatları.',
    tradeoff: 'Pahalı ve güç canavarı.',
  },
  ddr_memory: {
    name: 'DDR Bellek',
    desc: 'Geniş ve hızlı arayüzlü, gigabaytlarca harici bellek.',
    tradeoff: 'Bellek yongaları ve PHY’leri ciddi güç çeker.',
  },
  cache_hierarchy: {
    name: 'Çok Seviyeli Önbellek',
    desc: 'Paylaşılan L2/L3 önbellekleri çalışma kümelerini yonga üzerinde tutar.',
  },
  memory_compression: {
    name: 'Bellek Sıkıştırma',
    desc: 'Bellekteki veri yapılarını sıkıştırır: bellek yolundan daha az bayt geçer.',
    tradeoff: 'Sıkıştırma CPU döngüsü harcar.',
  },
  mmu_protection: {
    name: 'Bellek Yönetim Birimi',
    desc: 'Görevleri korumalı adres alanlarında yalıtır: birindeki hata diğerini bozamaz.',
    tradeoff: 'Adres çevirisi biraz CPU zamanı harcar.',
  },
  hs_interconnect: {
    name: 'Yüksek Hızlı Ara Bağlantı',
    desc: '10 Gbit/s’lik, zamana duyarlı bir ağ omurgası.',
  },
  advanced_heat_sink: {
    name: 'Gelişmiş Soğutucu',
    desc: 'Isı boruları ve buhar odası ısıyı büyük bir kanatçık yığınına yayar.',
  },
  liquid_cooling: {
    name: 'Sıvı Soğutma',
    desc: 'Soğuk plakalar ve bir pompa her düğümden ısıyı uzaklaştırır.',
    tradeoff: 'Pompa güç ister.',
  },
  power_gating: {
    name: 'Güç Kapılama',
    desc: 'Boştaki hızlandırıcıları ve çekirdekleri tamamen kapatır.',
  },
  research_queue: {
    name: 'Araştırma Otomasyonu',
    desc: 'Bir yuva boşaldığında karşılanabilir bir sonraki araştırmayı otomatik başlatır.',
  },
  // ---- Çağ 6
  npu: {
    name: 'Sinirsel İşlem Birimi (NPU)',
    desc: 'Her düğümdeki bir sinir ağı hızlandırıcısı ilk modelini çalıştırır: sensör akışında anomali tespiti.',
    tradeoff: 'Model ağırlıkları bellek yolunu doldurur; NPU watt’lar ister.',
  },
  ai_models: {
    name: 'Uç Yapay Zekâ Modelleri',
    desc: 'Daha büyük sinir ağları her örnekten çok daha fazla değer çıkarır.',
    tradeoff: 'Katbekat daha fazla MAC ve bellek trafiği.',
    levelNames: ['Örüntü Tanıma', 'Kestirimci Dijital İkiz', 'Sensör Temel Modeli'],
  },
  vision_pipeline: {
    name: 'Bilgisayarlı Görü',
    desc: 'Kameralar sensör akışına katılır; ağlar sahneyi anlar.',
    tradeoff: 'Görüntü verisi ağa ve bellek yoluna ağır gelir.',
    levelNames: ['Kamera Sensör Füzyonu', 'Nesne Algılama ve Takip'],
  },
  npu_scaling: {
    name: 'NPU Ölçekleme',
    desc: 'Düğüm başına daha fazla sinirsel hesaplama karosu.',
    tradeoff: 'Her ikiye katlama %50 daha fazla NPU gücüne mal olur.',
  },
  quantization: {
    name: 'INT8 Nicemleme',
    desc: '8 bitlik tamsayı ağırlıklar: iki kat NPU verimi ve yarı bellek trafiği.',
    tradeoff: 'Biraz daha düşük model doğruluğu (işlem başına değer -%3).',
  },
  pruning: {
    name: 'Model Budama',
    desc: 'Pek önemi olmayan ağırlıkları çıkarır: %40 daha az MAC.',
    tradeoff: 'Biraz daha düşük model doğruluğu (işlem başına değer -%2).',
  },
  hbm_memory: {
    name: 'HBM Yığın Bellek',
    desc: 'İşlemcinin hemen yanına yığılmış bellek kalıpları: yüzlerce GB/s.',
    tradeoff: 'Güç canavarı.',
  },
  heterogeneous_computing: {
    name: 'Heterojen Zamanlayıcı',
    desc: 'Her görev kendisine en uygun birimde çalışır: CPU, DSP, FPGA ya da NPU.',
  },
  self_healing: {
    name: 'Kendi Kendini Onaran Yazılım',
    desc: 'Arıza imzalarını öğrenir ve hatalar yayılmadan durumu onarır.',
  },
  autonomous_optimization: {
    name: 'Otonom Optimizasyon',
    desc: 'Sistem kendi gerilimlerini, saatlerini ve ısıl sınırlarını ayarlar. Sen yokken tam verimle çalışır.',
  },
  custom_asic: {
    name: 'Özel ASIC',
    desc: 'Tüm mimarin, özel silikona dökülmüş hâlde. Bu sistemin son nesli.',
  },
};

export const TR_RESEARCH: Record<string, NameDesc> = {
  r_rtos: { name: 'Gerçek Zamanlı Çekirdek Tasarımı', desc: 'Kesintili zamanlama, tik işleme ve bağlam değiştirme. RTOS’u açar.' },
  r_scheduling: { name: 'Öncelik Tabanlı Zamanlama', desc: 'Hız monotonik ve son tarih güdümlü zamanlama kuramı.' },
  r_ipc: { name: 'Görevler Arası İletişim', desc: 'Görevler arasında kuyruklar, mutex’ler ve semaforlar.' },
  r_memory_mgmt: { name: 'Bellek Yönetimi', desc: 'Havuzlar, sıfır kopyalı tamponlar ve harici bellek denetleyicileri.' },
  r_rt_control: { name: 'Gerçek Zamanlı Kontrol Kuramı', desc: 'Katı son tarihli kapalı çevrim kontrol.' },
  r_simd: { name: 'DSP Komut Kümeleri', desc: 'Sinyal işleme için tek komut, çoklu veri aritmetiği.' },
  r_mcu_arch: { name: 'Süperskaler Mikromimari', desc: 'Çift yayınlı boru hatları, dal öngörüsü ve sıkı bağlı bellek.' },
  r_smp: { name: 'Simetrik Çoklu İşleme', desc: 'Görevleri birden çok çekirdeğe zamanlayan tek bir RTOS.' },
  r_hs_adc: { name: 'Yüksek Hızlı Veri Toplama', desc: 'Daha hızlı dönüştürücüler ve örtüşme önleyici ön katlar.' },
  r_error_detection: { name: 'Hata Algılama ve Kurtarma', desc: 'Sağlama toplamları, CRC’ler ve görev düzeyinde yeniden başlatma.' },
  r_fieldbus: { name: 'Saha Yolu Ağları', desc: 'Hakemlikli çok düğümlü yollar: CAN.' },
  r_auto_buy: { name: 'Otomatik Tedarik', desc: 'Senin yerine iş yükü yükseltmeleri satın alan kurallar.' },
  r_distributed: { name: 'Dağıtık Gömülü Sistemler', desc: 'Tek bir sistem gibi çalışan birkaç denetleyici. Ek denetleyici düğümlerini açar (Çağ 4).' },
  r_power_dist: { name: 'Güç Dağıtımı', desc: 'Birçok kart için bir güç omurgası.' },
  r_ethernet: { name: 'Endüstriyel Ethernet', desc: 'Gömülü düğümler için anahtarlamalı, yüksek bant genişlikli ağ.' },
  r_dist_apps: { name: 'Dağıtık Uygulamalar', desc: 'Düğümlerin verisini birleştiren algoritmalar ve yük dengeleme.' },
  r_time_sync: { name: 'Saat Senkronizasyonu', desc: 'Hassas Zaman Protokolü (IEEE 1588).' },
  r_offload: { name: 'Özel Denetleyiciler', desc: 'G/Ç ve ağ için yardımcı işlemciler.' },
  r_ecc: { name: 'Hata Düzeltme Kodları', desc: 'Bellek için Hamming ve SECDED kodları.' },
  r_fault_tolerance: { name: 'Hataya Dayanıklı Tasarım', desc: 'Yedeklilik, oylama ve kademeli işlev kaybı.' },
  r_auto_infra: { name: 'Kural Tabanlı Otomasyon', desc: 'Altyapı satın alan EĞER-O ZAMAN kuralları.' },
  r_auto_recovery: { name: 'Otomatik Arıza Kurtarma', desc: 'Sistem olaylarının kendi kendine tanılanması.' },
  r_soc: { name: 'Çok Çekirdekli SoC Mimarisi', desc: 'Önbellekli ve yonga içi ara bağlantılı uygulama işlemcileri. Yüksek Başarımlı SoC’u açar (Çağ 5).' },
  r_multicore: { name: 'Çok Çekirdekli İşleme', desc: 'Düğüm başına 8 ve 16 çekirdeğe ölçekleme.' },
  r_dsp: { name: 'Sayısal Sinyal İşlemciler', desc: 'Filtreler, dönüşümler ve korelasyonlar için özel işlemciler.' },
  r_fpga: { name: 'Yeniden Yapılandırılabilir Mantık', desc: 'FPGA dokusuna sentezlenmiş donanım boru hatları.' },
  r_ddr: { name: 'Yüksek Bant Genişlikli Bellek Sistemleri', desc: 'DDR arayüzleri, önbellek hiyerarşileri ve sıkıştırma.' },
  r_cooling: { name: 'Gelişmiş Isıl Mühendislik', desc: 'Isı boruları, buhar odaları ve sıvı döngüleri.' },
  r_power_gating: { name: 'Güç Kapılama', desc: 'Boştaki silikonun gücünü kesmek.' },
  r_hp_apps: { name: 'Yüksek Başarımlı Sinyal Zincirleri', desc: 'Spektral analiz, hüzme oluşturma ve görüntüleme.' },
  r_interconnect: { name: 'Yüksek Hızlı Ara Bağlantılar', desc: 'Zamana duyarlı 10 Gbit/s ağ.' },
  r_auto_research: { name: 'Araştırma Otomasyonu', desc: 'Hiç uyumayan bir araştırma kuyruğu.' },
  r_npu: { name: 'Sinir Ağı Çıkarımı', desc: 'Eğitilmiş sinir ağlarını gömülü hızlandırıcılarda çalıştırmak. NPU’yu açar (Çağ 6).' },
  r_ai_apps: { name: 'Uç Yapay Zekâ Uygulamaları', desc: 'Uçta örüntü tanıma, dijital ikizler ve temel modeller.' },
  r_vision: { name: 'Bilgisayarlı Görü', desc: 'Kameralar, algılama ve takip.' },
  r_quantization: { name: 'Model Sıkıştırma', desc: 'Sinir ağlarının nicemlenmesi ve budanması.' },
  r_hbm: { name: 'Yığın Bellek', desc: 'İşlemcinin yanında yüksek bant genişlikli bellek.' },
  r_heterogeneous: { name: 'Heterojen Hesaplama', desc: 'CPU, DSP, FPGA ve NPU’lar için tek bir zamanlayıcı.' },
  r_autonomy: { name: 'Otonom Optimizasyon', desc: 'Kendini ayarlayan bir sistem.' },
  r_asic: { name: 'Özel Silikon', desc: 'Kendi yongamı tasarlamak. Özel ASIC’i açar.' },
  r_radiation: { name: 'Radyasyon Etkileri Mühendisliği', desc: 'Parçacıkların silikonda nasıl bit çevirdiği, kilitlediği ve yaktığı; ve bunun nasıl önleneceği.' },
  r_deep_space_comms: { name: 'Derin Uzay Haberleşmesi', desc: 'Antenler, link bütçeleri ve Dünya görünene kadar veriyi saklamak.' },
  r_fdir: { name: 'Uzay Aracı Özerkliği', desc: 'Kendini teşhis edip onaran bir uzay aracı; çünkü Dünya yardım için fazla uzakta.' },
};

export const TR_EVENTS: Record<string, EventText> = {
  buffer_overflow: {
    name: 'Tampon Taşması', fix: 'Tamponları boşalt',
    prevention: 'Daha fazla RAM (SRAM Genişletme) ya da Tampon Optimizasyonu.',
    desc: 'Örnekler RAM’in tutabileceğinden hızlı geldi. Bazıları düşürüldü.',
  },
  bus_congestion: {
    name: 'Veri Yolu Tıkanıklığı', fix: 'Telemetriyi kıs',
    prevention: 'Daha hızlı bir bağlantı, Protokol Optimizasyonu ya da İletişim Yükünü Aktarma.',
    desc: 'Bağlantı doygun: yeniden denemeler ve çarpışmalar bant genişliğinin %20’sini yiyor.',
  },
  thermal_hotspot: {
    name: 'Isıl Sıcak Nokta', fix: 'Soğut',
    prevention: 'Daha iyi soğutma ya da Dinamik Saat Ölçekleme ile daha düşük saat.',
    desc: 'Kalıpta bir sıcak nokta oluştu. Isıl sınırlayıcı saati daha da düşürdü.',
  },
  brownout: {
    name: 'Gerilim Düşümü Uyarısı', fix: 'Yük at',
    prevention: 'Daha güçlü bir güç kaynağı ya da Güç Yönetimi.',
    desc: 'Besleme hattı yük altında çöktü. Bazı sonuçlar bozuk girdilerle hesaplandı.',
  },
  memory_leak: {
    name: 'Bellek Sızıntısı', fix: 'Sızdıran görevi yeniden başlat',
    prevention: 'Bellek Havuzu Ayırıcı (malloc yok, sızıntı yok).',
    desc: 'Bir görev bellek ayırıyor ve hiç geri vermiyor. Boş RAM azalıyor.',
  },
  deadlock: {
    name: 'Kilitlenme (Deadlock)', fix: 'Kilitlenmeyi çöz',
    prevention: 'Görev Senkronizasyonu (sabit kilit sıralı mutex’ler).',
    desc: 'İki görev sonsuza dek birbirini bekliyor. Boru hattının onlara düşen kısmı durdu.',
  },
  task_starvation: {
    name: 'Görev Açlığı', fix: 'Öncelikleri dengele',
    prevention: 'Öncelikli Zamanlama.',
    desc: 'Meşgul görevler CPU’yu tekeline alıyor; düşük öncelikli bir görev hiç çalışamıyor.',
  },
  watchdog_reset: {
    name: 'Watchdog Sıfırlaması', fix: 'Şimdi yeniden başlat',
    prevention: 'Güvenilirlik yükseltmeleri arıza oranını düşürür; Watchdog ve Arıza Kurtarma kesintiyi kısaltır.',
    desc: 'Bir arıza sistemi kilitledi ve watchdog onu sıfırladı. Yeniden açılana kadar hiçbir şey işlenmiyor.',
  },
  data_corruption: {
    name: 'Veri Bozulması', fix: 'Veriyi yeniden eşitle',
    prevention: 'CRC Hata Algılama ve ECC Bellek.',
    desc: 'Düğümler arasındaki çerçeveler bozuldu ve geçerli kabul edildi.',
  },
};

export const TR_ACHIEVEMENTS: Record<string, NameDesc> = {
  hello_world: { name: 'Merhaba Dünya', desc: 'İlk başarılı işlemi tamamla.' },
  first_upgrade: { name: 'İlk Yükseltme', desc: 'İlk yükseltmeni kur.' },
  hands_on: { name: 'Sahada Mühendis', desc: '500 elle işlem yap.' },
  interrupt_master: { name: 'Kesme Ustası', desc: 'Kesme tabanlı yazılıma geç.' },
  bare_metal_survivor: { name: 'Çıplak Donanım Kurdu', desc: '8 bitlik MCU ile saniyede 500 kredi kazan.' },
  full_pipeline: { name: 'Tam Boru Hattı', desc: 'Yedi işleme aşamasının hepsini çalıştır.' },
  thirty_two: { name: 'Otuz İki Bit', desc: 'Çağ 2’ye ulaş: Gelişmiş Mikrodenetleyici.' },
  direct_memory_access: { name: 'Doğrudan Bellek Erişimi', desc: 'Bir DMA denetleyicisi kur.' },
  no_more_polling: { name: 'Yoklamaya Son', desc: 'Kesmeler, DMA ve uyku kipleri: CPU asla meşgul beklemez.' },
  million_ops: { name: 'Milyon İşlem', desc: 'Bir milyon işlem tamamla.' },
  real_time_ready: { name: 'Gerçek Zamana Hazır', desc: 'Bir RTOS başlat (Çağ 3).' },
  cold_as_silicon: { name: 'Silikon Kadar Soğuk', desc: '45 °C veya altında saniyede 10.000 işlem yap.' },
  energy_efficient: { name: 'Enerji Verimli', desc: 'İşlem başına 20 µJ veya altında saniyede 1.000 işlem yap.' },
  deadline_perfect: { name: 'Kusursuz Son Tarih', desc: '%90 CPU baskısında 12+ görevi %0,5’in altında son tarih kaçırmayla çalıştır.' },
  parallel_world: { name: 'Paralel Dünya', desc: 'Birden fazla çekirdekte çalış.' },
  bottleneck_hunter: { name: 'Darboğaz Avcısı', desc: '100 darboğaz çöz.' },
  researcher: { name: 'Araştırmacı', desc: '10 araştırma projesini tamamla.' },
  distributed: { name: 'Birçok El', desc: 'Çağ 4’e ulaş: dağıtık bir sistem.' },
  billion_ops: { name: 'Milyar İşlem', desc: 'Bir milyar işlem tamamla.' },
  firefighter: { name: 'İtfaiyeci', desc: '25 sistem olayını elle gider.' },
  three_nines: { name: 'Üç Dokuz', desc: '4+ düğümle %99,9 güvenilirliğe ulaş.' },
  automation: { name: 'Eller Serbest', desc: 'Bir otomatik alıcı kur.' },
  network_effect: { name: 'Ağ Etkisi', desc: 'Sekiz denetleyici düğümü bağla.' },
  high_performance: { name: 'Yüksek Başarım', desc: 'Çağ 5’e ulaş: yüksek başarımlı hesaplama.' },
  gigahertz: { name: 'Gigahertz', desc: 'Çekirdekleri 1 GHz veya üstünde çalıştır.' },
  heterogeneous: { name: 'İşe Uygun Alet', desc: 'Bir DSP yardımcı işlemcisi ile bir NPU’yu birlikte çalıştır.' },
  silicon_intelligence: { name: 'Silikon Zekâ', desc: 'İlk uç yapay zekâ hızlandırıcısını kur (Çağ 6).' },
  trillion_ops: { name: 'Trilyon İşlem', desc: 'Bir trilyon işlem tamamla.' },
  uptime_legend: { name: 'Çalışma Süresi Efsanesi', desc: 'Çağ 3+ içinde watchdog sıfırlaması olmadan 4 oyun saati çalış.' },
  big_numbers: { name: 'Büyük Sayılar', desc: 'Saniyede bir trilyon kredi kazan.' },
  custom_silicon: { name: 'Özel Silikon', desc: 'Kendi ASIC’ini üretime gönder: sistem tamamlandı.' },
  next_generation: { name: 'Yeni Nesil', desc: 'Sistemi yeni bir silikon nesli üzerinde yeniden kur.' },
  scholar: { name: 'Âlim', desc: 'Tüm araştırma projelerini tamamla.' },
  first_light: { name: 'İlk Işık', desc: 'Sondayı fırlat.' },
  carrington_survivor: { name: 'Carrington’dan Sağ Çıkan', desc: 'Sondayı güneş fırtınasından geçir.' },
  autonomous_flight: { name: 'Özerk Uçuş', desc: 'Elle tek bir komut göndermeden fırtınayı atlat.' },
  zero_downtime: { name: 'Sıfır Kesinti', desc: 'Tek bir işlemci kilitlenmesi yaşamadan fırtınayı atlat.' },
  rad_hard: { name: 'Rad-hard', desc: 'Son görevi S notuyla bitir.' },
  lean_machine: { name: 'Yalın Makine', desc: 'Fırtınayı temel 45 W RTG ile atlat.' },
  mission_control: { name: 'Görev Kontrol', desc: 'Tek uçuşta bütün Görev Kontrol görevlerinden en az bir yıldız al.' },
  flight_director: { name: 'Uçuş Direktörü', desc: 'Tek uçuşta Görev Kontrol’ün bütün yıldızlarını topla.' },
  beyond_flawless: { name: 'Kusursuzun Ötesi', desc: 'Son görevi S+ notuyla bitir.' },
  solar_maximum: { name: 'Güneş Maksimumu', desc: 'Flight Heritage 5’e ulaş.' },
};

export const TR_BOARD_COLORS: Record<string, string> = {
  green: 'Klasik Yeşil', blue: 'Mavi', black: 'Mat Siyah', red: 'Kırmızı', purple: 'Mor', white: 'Beyaz', gold: 'Altın Sürüm',
};

export const TR_PERKS: Record<string, NameDesc> = {
  node_shrink: { name: 'Üretim Düğümü Küçültme', desc: 'Her yongada daha küçük transistörler: seviye başına +%25 gelir (çarpımsal).' },
  design_reuse: { name: 'Tasarımı Yeniden Kullanma', desc: 'Kanıtlanmış yapı taşları: tüm yükseltmeler seviye başına %8 daha ucuz.' },
  firmware_library: { name: 'Yazılım Kütüphanesi', desc: 'Önceki nesilden optimize rutinler: seviye başına işlem başına %6 daha az CPU döngüsü.' },
  low_power: { name: 'Düşük Güç Tasarımı', desc: 'Daha iyi standart hücreler: seviye başına döngü başına %8 daha az enerji.' },
  rnd_method: { name: 'Ar-Ge Metodolojisi', desc: 'Araştırmalar seviye başına %25 daha hızlı biter.' },
  reliability_eng: { name: 'Güvenilirlik Mühendisliği', desc: 'Seviye başına +%10 çevrimdışı verim.' },
  hands_on: { name: 'Uygulamalı Hata Ayıklama', desc: 'Elle işlemler seviye başına 2 kat daha değerli.' },
  seed_funding: { name: 'Tohum Yatırım', desc: 'Her nesle krediyle başla: 1K, 100K, 10M, 1B.' },
  reference_design: { name: 'Referans Tasarım', desc: 'Kanıtlanmış yazılımla başla: S1 kesmeler + durum makinesi, S2 + watchdog ve DMA’ya hazır 32 bit MCU, S3 + RTOS.' },
  flight_heritage: { name: 'Flight Heritage', desc: 'Son görevi atlatarak kazanılır: seviye başına +%10 gelir ve %10 daha az arıza. Her seviye bir sonraki fırtınayı da güçlendirir.' },
};
