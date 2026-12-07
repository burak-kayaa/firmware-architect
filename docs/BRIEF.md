<!-- Orijinal master design prompt (kullanıcının sağladığı metin, değiştirilmeden saklandı). Dokümanlardaki "spec §N" referansları bu dosyanın bölüm numaralarını gösterir. -->

# FIRMWARE ARCHITECT
## Incremental Embedded Systems Game — Master Design & Development Prompt

# 1. ROLÜN VE GÖREVİN

Bu projede aşağıdaki alanlarda deneyimli bir uzman gibi hareket etmeni istiyorum:

- Game Design
- Incremental & Idle Game Design
- Game Economy Design
- Embedded Software Engineering
- Embedded Systems Engineering
- Software Architecture
- Game Development
- Pixel Art Game Design
- UI/UX Design

Amacımız, gömülü yazılım ve gömülü sistem mühendisliği kavramlarını temel alan, Cookie Clicker tarzında, bağımlılık yaratabilecek bir ilerleme döngüsüne sahip, 2D pixel art bir incremental oyun geliştirmektir.

Oyunun geçici adı **Firmware Architect** olarak belirlenmiştir.

Alternatif isimler:

- Embedded
- Bare Metal
- Silicon Incremental
- Firmware Idle
- Clock Cycle
- Overclock
- Bit by Bit
- Embedded Evolution
- Silicon Loop

İsim henüz kesinleşmemiştir.

Oyunun temel mottosu:

**Build. Optimize. Scale. Repeat.**

---

# 2. OYUNUN TEMEL VİZYONU

Oyuncunun başlangıçta son derece basit bir gömülü sistemi bulunmaktadır.

Bu sistem başlangıçta küçük bir mikrodenetleyici, basit bir sensör ve minimum düzeyde bir firmware'den oluşabilir.

Sistem sürekli olarak veri işler ve başarılı işlemler sonucunda oyuncuya gelir sağlar.

Oyuncu kazandığı parayla sistemi geliştirir. Her geliştirme sistemin işlem kapasitesini, verimliliğini veya gelir potansiyelini artırır.

Ancak sistem büyüdükçe yeni mühendislik problemleri ortaya çıkar:

- CPU darboğazı
- Bellek yetersizliği
- Haberleşme darboğazı
- Enerji tüketimi
- Aşırı ısınma
- Zamanlama problemleri
- Veri kaybı
- Firmware karmaşıklığı
- Gerçek zamanlı görevlerin gecikmesi
- Kontrolcüler arası senkronizasyon
- Sistem güvenilirliği

Oyuncu bu problemleri çözmek için yeni donanımlar ve yazılım teknikleri satın alır veya mevcut bileşenlerini geliştirir.

Çözülen her problem, sistemin daha fazla büyümesini mümkün kılar. Bu büyüme zamanla başka problemlerin ortaya çıkmasına neden olur.

Oyuncu oyunun başından sonuna kadar aynı temel sistemi geliştirir.

Başlangıçta küçük bir 8-bit mikrodenetleyici olan sistem, oyunun ileri aşamalarında çok çekirdekli işlemciler, FPGA'ler, DSP'ler, haberleşme ağları ve yapay zekâ hızlandırıcıları içeren büyük bir gömülü sistem kompleksine dönüşebilir.

Bu dönüşüm hem sayısal hem de görsel olarak hissedilmelidir.

---

# 3. OYUNUN NE OLMADIĞI

Bu bölüm kritik öneme sahiptir.

Oyun aşağıdakilerden biri değildir:

- Elektronik şirketi yönetme simülasyonu.
- Müşterilerden proje alıp teslim etme oyunu.
- Fabrika veya işçi yönetme oyunu.
- Karakter kontrolüne dayalı bir oyun.
- First-person oyun.
- Açık dünya oyunu.
- Gerçekçi elektronik devre tasarım programı.
- SPICE benzeri elektronik simülatörü.
- Gerçek mikrodenetleyici emülatörü.
- C veya C++ kodu yazmayı zorunlu tutan programlama oyunu.
- Sürekli yeni ve bağımsız cihazlar tasarladığımız bir sandbox.

Oyuncunun bir şirketi, çalışanları, müşterileri veya farklı projeleri yönetmesine gerek yoktur.

Oyunun merkezinde **tek bir sürekli gelişen sistem** bulunmaktadır.

Eklenen tüm mekanikler bu temel vizyonu desteklemelidir.

Gereksiz karmaşıklık oluşturan ve ana incremental deneyimden uzaklaştıran mekaniklerden kaçınılmalıdır.

---

# 4. OYUN TÜRÜ VE REFERANSLAR

Oyunun ana türleri:

- Incremental Game
- Idle Game
- Clicker Game
- Engineering Simulation
- System Optimization Game
- Technology Progression Game
- 2D Pixel Art Game

Ana referans Cookie Clicker olmalıdır.

Diğer oyunlardan yalnızca belirli mekanikler için ilham alınabilir.

| Oyun | İlham alınacak özellik |
|---|---|
| Cookie Clicker | Sürekli artan pasif gelir ve geliştirmeler |
| Universal Paperclips | Basit sistemin giderek karmaşıklaşması |
| Idle Research | Teknolojik ilerleme |
| Reactor Idle | Kapasite, üretim ve termal denge |
| Antimatter Dimensions | Uzun vadeli sayısal ilerleme |
| Factorio | Darboğaz analizi ve optimizasyon |
| Mindustry | Kaynak akışı ve sistem kapasitesi |
| The Perfect Tower II | Geliştirme çeşitliliği ve aşamalı ilerleme |
| SHENZHEN I/O | Gömülü sistem kavramlarının temsili |

Bu oyunların kopyalanması hedeflenmemektedir.

Özellikle Cookie Clicker'ın basit ve tatmin edici ilerleme hissi ile gerçek mühendislik problemlerinin birleştirilmesi hedeflenmektedir.

---

# 5. CORE GAMEPLAY LOOP

Oyunun ana döngüsü:

```text
Sistem çalışır
      ↓
Veri ve görev işler
      ↓
Pasif gelir üretir
      ↓
Oyuncu geliştirme satın alır
      ↓
Sistem kapasitesi artar
      ↓
Daha fazla iş yükü oluşur
      ↓
Yeni darboğazlar ortaya çıkar
      ↓
Oyuncu darboğazları çözer
      ↓
Sistem daha verimli çalışır
      ↓
Pasif gelir artar
      ↓
Döngü tekrar eder
```

Bu döngü oyunun ilk saniyesinden en ileri aşamasına kadar korunmalıdır.

Oyuncunun sürekli olarak aşağıdaki düşüncelere sahip olması hedeflenmektedir:

- Bir sonraki geliştirme için biraz daha para gerekiyor.
- İşlemci kapasitemi artırırsam daha fazla veri işleyebilirim.
- CPU kullanımını azaltmak için interrupt kullanabilirim.
- Yeni bir sensör eklemek istiyorum ama haberleşme kapasitem yetersiz.
- DMA satın alırsam mevcut işlemciden daha fazla verim alabilirim.
- Bu termal problemi çözersem sistemim çok daha fazla gelir üretecek.
- Bir sonraki teknoloji çağını açmama çok az kaldı.

Oyunun temel motivasyonu yalnızca para kazanmak değil, sistemin bir sonraki evrimini görmektir.

---

# 6. BAŞLANGIÇ DENEYİMİ

Oyuncu oyuna aşağıdaki gibi basit bir sistemle başlayabilir.

## Başlangıç donanımı

- 8-bit mikrodenetleyici
- 16 MHz clock frequency
- 2 KB SRAM
- 32 KB Flash
- Bir temel sensör
- UART haberleşmesi
- Basit güç kaynağı
- Pasif soğutma

## Başlangıç firmware'i

- Bare-metal firmware
- Super Loop
- Polling-based sensor reading
- Temel veri işleme
- Basit seri haberleşme

## Başlangıç ekonomisi

Örnek oyun değerleri:

- Başlangıç bakiyesi: 0 kredi
- Başlangıç pasif geliri: 1 kredi/saniye
- Manuel işlem geliri: 1 kredi/tıklama
- İlk geliştirme maliyeti: 10-15 kredi

Bu değerler kesin değildir. Oyun ekonomisi test edilerek dengelenmelidir.

Oyuncu başlangıçta mikrodenetleyicinin üzerine tıklayarak manuel işlem gerçekleştirebilir.

Ancak clicker mekaniği zorunlu olmamalıdır. Sistem zaten pasif olarak gelir üretmelidir.

İlk birkaç dakika içerisinde oyuncunun birden fazla geliştirme satın alabilmesi, sistem üzerindeki değişiklikleri görebilmesi ve ilk darboğazıyla karşılaşması hedeflenmelidir.

---

# 7. EKONOMİ SİSTEMİ

Oyunun başlangıçta tek bir ana para birimi bulunmalıdır.

Örnek isimler:

- Credits
- Bits
- Compute Credits
- Processing Credits

MVP aşamasında Credits kullanılabilir.

Oyuncunun geliri, sistemin başarılı şekilde gerçekleştirdiği işlemlerden elde edilmelidir.

İşlem örnekleri:

- Sensör verisi işleme
- Kontrol algoritması çalıştırma
- Haberleşme paketi işleme
- Sinyal analizi
- Gerçek zamanlı görev tamamlama
- Edge AI inference

İleri seviyelerde bunlar daha değerli iş yüklerine dönüşebilir.

## 7.1. Temel gelir modeli

Gelir doğrudan satın alınan geliştirmelerin sabit gelir değerlerinin toplamı olmamalıdır.

Geliştirmeler mümkün olduğunca sistemin gerçek oyun içi kapasitesini değiştirmelidir.

Önerilen temel yaklaşım:

```text
Gelir/saniye =
    Başarılı işlem sayısı/saniye
    × İşlem başına değer
```

Başarılı işlem sayısı sistemin kullanılabilir kapasitesine, aktif iş yüküne ve güvenilirliğine bağlıdır.

Örneğin:

```text
İşlem başına değer: 0.1 kredi
Başarılı işlem kapasitesi: 100 işlem/sn

Pasif gelir: 10 kredi/sn
```

Oyuncu işlem kapasitesini 200 işlem/sn seviyesine çıkardığında potansiyel gelir 20 kredi/sn olur.

Ancak haberleşme sistemi yalnızca 150 işlem/sn destekliyorsa gerçek gelir yaklaşık 15 kredi/sn seviyesinde kalabilir.

Böylece oyuncu daha fazla işlemci satın almak yerine haberleşme darboğazını çözmeye yönelir.

## 7.2. Potansiyel ve gerçek gelir

Oyuncuya iki ayrı metrik gösterilmelidir:

- Potential Income
- Actual Income

Örnek:

```text
Potential Income: 1,000 Credits/s
Actual Income:      740 Credits/s

Bottleneck loss:    260 Credits/s
```

Bu farklılık oyuncunun darboğazları anlamasını kolaylaştırmalıdır.

## 7.3. Geliştirme maliyetleri

Tekrarlanabilir geliştirmelerin maliyeti her satın alımda artmalıdır.

Örnek formül:

```text
Upgrade Cost =
    Base Cost × Growth Factor ^ Current Level
```

Growth Factor geliştirme türüne göre değişebilir.

Örnek başlangıç aralığı:

```text
1.15 – 1.35
```

Bu değerler doğrudan kesin oyun dengesi olarak kullanılmamalıdır.

Bazı geliştirmeler sınırsız veya yüksek seviyelere kadar satın alınabilirken bazıları yalnızca bir kez satın alınabilir.

Büyük sayılar için K, M, B, T ve gerekli durumlarda bilimsel gösterim desteklenmelidir.

---

# 8. İKİ TEMEL GELİŞTİRME TÜRÜ

Bu ayrım oyunun en önemli tasarım kararlarından biridir.

## 8.1. Production Upgrades

Sistemin işleyebileceği veya işlemek zorunda olduğu görev miktarını artıran geliştirmeler.

Örnekler:

- Yeni sensör eklemek.
- Sensör örnekleme frekansını artırmak.
- Yeni veri kanalı açmak.
- Yeni kontrol algoritması eklemek.
- Daha gelişmiş sinyal işleme görevleri açmak.
- Yeni haberleşme işlemleri eklemek.
- Yapay zekâ iş yükleri açmak.

Bu geliştirmeler sistemin gelir potansiyelini artırırken aynı zamanda daha fazla işlem yükü oluşturur.

## 8.2. Infrastructure & Optimization Upgrades

Oluşan iş yükünü daha verimli karşılamayı sağlayan geliştirmeler.

Örnekler:

- Clock frekansını artırmak.
- Daha güçlü MCU satın almak.
- SRAM kapasitesini artırmak.
- Interrupt kullanmak.
- DMA kullanmak.
- Firmware optimizasyonu.
- Haberleşme protokolünü geliştirmek.
- RTOS kullanmak.
- Güç yönetimini iyileştirmek.
- Soğutma sistemi eklemek.

Oyuncunun ilerlemesi bu iki geliştirme türü arasındaki dengeye dayanmalıdır.

Yalnızca Production Upgrades satın almak sistemi darboğaza sokmalıdır.

Yalnızca Infrastructure Upgrades satın almak ise kullanılmayan kapasiteye yatırım yapılmasına neden olabilir.

Oyuncu ne zaman üretim kapasitesini, ne zaman altyapısını geliştirmesi gerektiğine karar vermelidir.

---

# 9. SİSTEM SİMÜLASYONU

Oyunun arka planında çalışan basitleştirilmiş ancak tutarlı bir gömülü sistem simülasyonu bulunmalıdır.

Gerçek işlemci instruction'larının tek tek simüle edilmesi gerekli değildir.

Gerçek bir elektronik devrenin voltaj ve akım değerlerinin ayrıntılı simülasyonu da gerekli değildir.

Bunun yerine kaynak kapasitesi, iş yükü, darboğazlar ve verimlilik üzerinden çalışan matematiksel bir model oluşturulmalıdır.

## 9.1. Sistem kaynakları

| Kaynak | Açıklama |
|---|---|
| CPU Capacity | İşlemci kapasitesi |
| CPU Demand | Mevcut iş yükünün işlemci ihtiyacı |
| SRAM Capacity | Kullanılabilir çalışma belleği |
| SRAM Demand | Firmware ve görevlerin bellek ihtiyacı |
| Flash Capacity | Firmware depolama kapasitesi |
| Flash Usage | Firmware'in depolama gereksinimi |
| Bus Bandwidth | Haberleşme kapasitesi |
| Bus Demand | Haberleşme yükü |
| Power Budget | Sağlanabilecek güç |
| Power Consumption | Tüketilen güç |
| Temperature | Sistem sıcaklığı |
| Reliability | Başarılı çalışma oranı |
| Latency | Görev gecikmesi |
| Throughput | İşlenen görev sayısı |
| Deadline Miss Rate | Zamanında tamamlanamayan görev oranı |

Bütün metrikler başlangıçta açık olmamalıdır.

Oyuncu ilerledikçe yeni metrikler ve sistem karmaşıklıkları ortaya çıkmalıdır.

## 9.2. Throughput hesaplama

Örnek soyutlama:

```text
Actual Throughput =
    min(
        Workload Demand,
        CPU Throughput Capacity,
        Memory Throughput Capacity,
        Communication Throughput Capacity,
        Power Limited Capacity,
        Thermal Limited Capacity
    )
```

Başarılı işlemler ayrıca güvenilirlik oranına göre hesaplanabilir.

```text
Successful Throughput =
    Actual Throughput × Reliability
```

Buradaki değerlerin tamamı karşılaştırılabilir işlem/saniye birimlerine dönüştürülmelidir.

Bellek kapasitesi, güç veya sıcaklık gibi farklı birimler doğrudan birbirleriyle karşılaştırılmamalıdır.

Bu formül başlangıç tasarım önerisidir. Daha doğru ve oyun açısından daha dengeli bir model geliştirilebilir.

## 9.3. Örnek senaryo

Oyuncunun sistemi şu kapasitelere sahip olsun:

```text
Workload Demand:  1,200 operations/s
CPU Capacity:     1,000 operations/s
Memory Capacity:    800 operations/s
Bus Capacity:     2,000 operations/s
```

Gerçek throughput:

```text
800 operations/s
```

Bu durumda sistemin ana darboğazı bellektir.

Oyuncu bellek kapasitesini artırdığında CPU yeni darboğaz haline gelebilir.

Oyun bu ilişkiyi açıkça göstermelidir.

## 9.4. Simülasyon kuralları

- Simülasyon deterministik ve test edilebilir olmalıdır.
- Aynı başlangıç durumu ve aynı geliştirmeler aynı sonuçları üretmelidir.
- Kapasiteler ile kullanım oranları birbirinden ayrı tutulmalıdır.
- Kaynak tüketimi negatif olmamalıdır.
- RAM talebi kapasiteyi aşabilir fakat gerçek bellek kullanımı ile karşılanamayan talep ayrı gösterilmelidir.
- Flash yetersizliği bazı firmware geliştirmelerinin kurulumunu engelleyebilir.
- Termal etkiler zaman içerisinde değişebilir.
- Aynı darboğaz farklı hesaplamalarda tekrar tekrar cezalandırılmamalıdır.
- Bir geliştirme satın alındığında tüm sistem metrikleri tutarlı şekilde güncellenmelidir.

---

# 10. DARBOĞAZ SİSTEMİ

Darboğazlar oyunun ana stratejik mekaniğidir.

Darboğazlar yalnızca belirli seviyelerde yapay olarak ortaya çıkan olaylar olmamalıdır.

Oyuncunun yaptığı geliştirmelerin doğal sonucu olarak oluşmalıdır.

## 10.1. CPU darboğazı

Nedenleri:

- Yüksek sensör örnekleme oranı.
- Fazla polling işlemi.
- Karmaşık kontrol algoritmaları.
- Yetersiz işlemci kapasitesi.
- Artan görev sayısı.

Çözüm seçenekleri:

- Clock Upgrade
- Interrupt
- Compiler Optimization
- DMA
- Daha güçlü MCU
- Hardware Accelerator
- Multi-core Processing

## 10.2. RAM darboğazı

Nedenleri:

- Artan buffer boyutları.
- Çok fazla görev.
- Yetersiz çalışma belleği.
- Artan firmware karmaşıklığı.

Çözüm seçenekleri:

- SRAM Upgrade
- External RAM
- Memory Pool
- Buffer Optimization
- Static Allocation
- Ring Buffer
- Stack Optimization

## 10.3. Haberleşme darboğazı

Nedenleri:

- Artan veri hacmi.
- Düşük bant genişliği.
- Fazla protokol overhead'i.
- Kontrolcüler arasında yoğun veri transferi.

Çözüm seçenekleri:

- UART Baud Rate Upgrade
- SPI
- I2C
- CAN Bus
- Ethernet
- Communication Buffer
- Protocol Optimization
- Communication DMA

Haberleşme seçenekleri her durumda birbirinden üstün kabul edilmemelidir. Farklı topolojiler ve kullanım amaçları için farklı avantajları bulunmalıdır.

## 10.4. Enerji darboğazı

Nedenleri:

- Yüksek clock frequency.
- Fazla aktif bileşen.
- Yüksek işlemci kullanımı.
- Artan haberleşme yükü.

Çözüm seçenekleri:

- Power Supply Upgrade
- Low-power Mode
- Dynamic Clock Scaling
- Power Management
- Efficient MCU
- Power Gating
- Voltage Optimization

## 10.5. Termal darboğaz

Nedenleri:

- Yüksek işlemci yükü.
- Artan frekans.
- Çok fazla bileşen.
- Yetersiz soğutma kapasitesi.

Çözüm seçenekleri:

- Heat Sink
- Active Cooling
- Improved Thermal Design
- Efficient Firmware
- Dynamic Frequency Scaling
- Task Distribution
- Hardware Acceleration

## 10.6. Zamanlama darboğazı

Nedenleri:

- Çok fazla gerçek zamanlı görev.
- Blocking operations.
- Uygunsuz task scheduling.
- Uzun süren interrupt işlemleri.
- Yüksek görev gecikmesi.

Çözüm seçenekleri:

- Non-blocking Firmware
- Timer-based Scheduling
- State Machine
- RTOS
- Priority Scheduling
- Task Optimization
- Dedicated Controller

## 10.7. Darboğazların ekonomik etkisi

Darboğazlar oyuncunun gelirini yavaşlatmalı ancak normal koşullarda tamamen durdurmamalıdır.

Örneğin:

```text
System efficiency: 72%
Potential income: 500 Credits/s
Actual income: 360 Credits/s
Lost income: 140 Credits/s
```

Oyuncu doğru geliştirmeyi satın aldığında kaybettiği gelir geri kazanılmalıdır.

Böylece optimize etmek, doğrudan yeni bir gelir kaynağı satın almak kadar tatmin edici hale gelir.

---

# 11. GELİŞTİRME SİSTEMİ

Geliştirmeler farklı kategorilere ayrılmalıdır.

## 11.1. Processing

- Clock Speed Upgrade
- CPU Architecture Upgrade
- Instruction Optimization
- Hardware Multiplier
- Floating Point Unit
- DSP Extension
- 32-bit MCU
- Dual-core MCU
- Quad-core Processing
- Multi-processor Architecture

## 11.2. Firmware

- Polling Optimization
- Interrupt-driven Firmware
- Timer-based Execution
- Non-blocking Operations
- State Machines
- Compiler Optimization
- DMA
- Modular Firmware
- Cooperative Scheduler
- RTOS
- Priority Scheduling
- Message Queues
- Task Synchronization
- Zero-copy Processing

## 11.3. Memory

- SRAM Expansion
- Flash Expansion
- EEPROM
- External Memory
- Ring Buffer
- Memory Pool
- Cache
- Memory Compression
- Memory Management Unit

Geliştirmeler yalnızca bunları destekleyen işlemci mimarilerinde kullanılabilir olmalıdır.

## 11.4. Communication

- UART Upgrade
- SPI Controller
- I2C Controller
- CAN Bus
- USB
- Ethernet
- Wi-Fi
- Bluetooth
- High-speed Interconnect
- Communication Offloading

## 11.5. Energy

- Efficient Power Supply
- Voltage Regulator
- Low-power Mode
- Dynamic Clock Scaling
- Power Gating
- Low-power Coprocessor
- Advanced Power Management

## 11.6. Cooling

- Passive Heat Sink
- Thermal Pad
- Active Cooling
- Advanced Heat Sink
- Thermal Monitoring
- Automatic Thermal Management
- Liquid Cooling

İleri aşamalardaki soğutma çözümleri sistemin ölçeğine uygun olmalıdır.

## 11.7. Reliability

- Watchdog Timer
- CRC
- Error Detection
- Error Correction
- Fault Recovery
- Redundant Controller
- ECC Memory
- Fault Tolerance
- Self-healing Firmware

Watchdog gibi teknikler hataları tamamen önleyen mekanikler olarak değil, hata sonrasında toparlanmayı iyileştiren çözümler olarak temsil edilmelidir.

## 11.8. Advanced Computing

- DSP
- FPGA
- GPU Accelerator
- NPU
- Edge AI
- Heterogeneous Computing
- Distributed Embedded Processing
- Custom ASIC

## 11.9. Geliştirme özellikleri

Her geliştirme için aşağıdaki alanları içeren data-driven bir yapı tasarlanmalıdır:

```text
id
name
description
category
baseCost
costGrowth
maxLevel
currentLevel
unlockConditions
prerequisites
resourceEffects
capacityEffects
workloadEffects
visualEffects
technologyEra
```

Bütün geliştirmelerin etkileri merkezi ve genişletilebilir bir yapı üzerinden tanımlanmalıdır.

Yeni bir geliştirme eklemek için oyun motorunun temel kodunun değiştirilmesi gerekmemelidir.

---

# 12. GELİŞTİRMELERİN TRADE-OFF'LARI

Her geliştirme yalnızca pozitif etki oluşturmak zorunda değildir.

Gerçek mühendislikte olduğu gibi bazı geliştirmelerin avantajları ve dezavantajları bulunmalıdır.

| Geliştirme | Avantaj | Olası dezavantaj |
|---|---|---|
| Clock Upgrade | İşlem kapasitesi | Isınma ve güç tüketimi |
| Yeni sensör | Gelir potansiyeli | Artan veri ve CPU yükü |
| Interrupt | Daha az gereksiz polling | Interrupt overhead'i |
| DMA | Azalan CPU transfer yükü | Buffer ve yapılandırma maliyeti |
| RTOS | Görev yönetimi | Bellek ve scheduling overhead'i |
| Daha güçlü MCU | İşlem kapasitesi | Donanım ve enerji maliyeti |
| Cache | Ortalama erişim performansı | Bellek ve tutarlılık karmaşıklığı |
| Çoklu işlemci | Paralel işlem kapasitesi | Haberleşme ve senkronizasyon yükü |
| Sleep Mode | Enerji verimliliği | Uyanma gecikmesi |
| FPGA | Özel iş yüklerinde hızlanma | Maliyet ve güç tüketimi |
| Redundant Controller | Güvenilirlik | Ek donanım ve güç ihtiyacı |

Bu trade-off'lar oyuncuyu gereksiz yere cezalandırmak için değil, anlamlı kararlar oluşturmak için kullanılmalıdır.

Geliştirmelerin etkileri satın almadan önce mümkün olduğunca gösterilmelidir.

Oyuncu, bir geliştirmeyi satın aldıktan sonra neden beklediği kadar gelir artışı elde edemediğini anlayabilmelidir.

---

# 13. ÖRNEK İLERLEME SENARYOSU

Aşağıdaki tablo gerçek oyun dengesi değil, hedeflenen ilerleme hissinin örneğidir.

| Aşama | Problem veya ihtiyaç | Geliştirme | Örnek gelir/sn |
|---|---|---|---:|
| 1 | Başlangıç | 8-bit MCU | 1 |
| 2 | İşlem kapasitesi | Clock Upgrade | 3 |
| 3 | Daha fazla veri | Sensor Expansion | 5 |
| 4 | CPU darboğazı | Interrupt | 8 |
| 5 | Bellek yetersizliği | SRAM Expansion | 15 |
| 6 | Veri transferi yükü | DMA | 35 |
| 7 | Firmware karmaşıklığı | State Machine | 60 |
| 8 | Zamanlama problemleri | RTOS | 120 |
| 9 | İşlem kapasitesi | 32-bit MCU | 250 |
| 10 | Haberleşme darboğazı | SPI Upgrade | 500 |
| 11 | Enerji tüketimi | Power Management | 850 |
| 12 | Isınma | Active Cooling | 1.500 |
| 13 | Paralel işlem | Second Controller | 3.000 |
| 14 | Kontrolcü iletişimi | CAN Bus | 7.500 |
| 15 | Sinyal işleme | DSP | 15.000 |
| 16 | Özel hesaplama | FPGA | 50.000 |
| 17 | Yapay zekâ görevleri | NPU | 150.000 |

Oyuncunun bu sırayı birebir takip etmesi zorunlu olmamalıdır.

Farklı stratejiler mümkün olmalıdır.

Örneğin:

- Donanım ağırlıklı strateji.
- Firmware optimizasyonu ağırlıklı strateji.
- Enerji verimliliği ağırlıklı strateji.
- Haberleşme kapasitesi ağırlıklı strateji.
- Paralel işlem ağırlıklı strateji.

Bu stratejiler aynı sistemin farklı şekillerde geliştirilmesini sağlamalıdır.

---

# 14. TECHNOLOGY ERAS

Oyunun uzun vadeli ilerlemesi teknoloji çağları üzerinden temsil edilebilir.

Her çağ yeni geliştirmeler, yeni metrikler, yeni problemler ve görsel değişiklikler açmalıdır.

## Era 1 — Bare Metal

Başlangıç seviyesi.

Teknolojiler:

- 8-bit MCU
- GPIO
- Polling
- Timer
- UART
- Interrupt
- Temel sensörler
- Basit firmware

Ana problemler:

- CPU kapasitesi
- Basit bellek sınırlamaları
- Veri işleme hızı

Görsel:

Küçük bir breadboard veya basit geliştirme kartı.

## Era 2 — Advanced Microcontroller

Teknolojiler:

- 32-bit MCU
- ARM veya RISC-V
- DMA
- Gelişmiş SRAM
- SPI
- I2C
- ADC
- PWM
- Compiler Optimization

Ana problemler:

- Haberleşme kapasitesi
- Bellek ihtiyacı
- Artan enerji tüketimi

Görsel:

Daha gelişmiş bir PCB, yeni çipler ve veri hatları.

## Era 3 — Real-time Systems

Teknolojiler:

- RTOS
- Task Scheduling
- Message Queues
- Synchronization
- Watchdog
- Priority Management
- Real-time Control

Ana problemler:

- Deadline Miss
- Scheduling overhead
- Blocking
- Görev gecikmesi
- Güvenilirlik

Görsel:

Birden fazla aktif modül ve gerçek zamanlı telemetri.

## Era 4 — Distributed Embedded Systems

Teknolojiler:

- Birden fazla MCU
- CAN Bus
- Ethernet
- Dedicated Controllers
- Distributed Processing
- Redundancy
- Fault Tolerance

Ana problemler:

- Kontrolcüler arası iletişim
- Senkronizasyon
- Veri tutarlılığı
- İş yükü dağıtımı
- Sistem güvenilirliği

Görsel:

Birbirine bağlı birden fazla devre kartı ve haberleşme ağı.

Bu kartlar bağımsız oyuncu projeleri değil, aynı ana sistemin parçalarıdır.

## Era 5 — High-performance Embedded Computing

Teknolojiler:

- Multi-core Processing
- DSP
- FPGA
- SoC
- Hardware Accelerators
- High-speed Memory
- Advanced Cooling

Ana problemler:

- Güç tüketimi
- Termal yönetim
- Paralel işlem
- Bellek bant genişliği

Görsel:

Büyük elektronik kontrol sistemi ve gelişmiş soğutma.

## Era 6 — Intelligent Embedded Systems

Teknolojiler:

- NPU
- Edge AI
- Computer Vision
- Neural Network Inference
- Heterogeneous Computing
- Autonomous Optimization
- Custom ASIC

Ana problemler:

- Yüksek işlem yükü
- Enerji verimliliği
- Veri transferi
- Gecikme
- Büyük ölçekli sistem yönetimi

Görsel:

Fütüristik ve büyük ölçekli gömülü hesaplama sistemi.

---

# 15. PROGRESSIVE DISCLOSURE

Oyunun bütün mekanikleri başlangıçta oyuncuya gösterilmemelidir.

Oyuncu ilk kez oyuna girdiğinde yalnızca aşağıdakileri görebilir:

- Bakiye
- Saniyelik gelir
- Mikrodenetleyici
- CPU kullanımı
- İlk birkaç geliştirme

Daha sonra aşamalı olarak:

```text
CPU
  ↓
Memory
  ↓
Communication
  ↓
Power
  ↓
Temperature
  ↓
Real-time Scheduling
  ↓
Reliability
  ↓
Distributed Systems
  ↓
Advanced Computing
```

Yeni bir problem ortaya çıktığında ilgili metrik ve geliştirmeler açılabilir.

Örneğin oyuncu ilk bellek darboğazıyla karşılaştığında RAM paneli ve SRAM geliştirmeleri görünür hale gelebilir.

Oyuncunun daha önce hiçbir gömülü yazılım bilgisine sahip olması gerekmez.

Oyun teknik kavramları ihtiyaç ortaya çıktıkça öğretmelidir.

---

# 16. OYUN EKRANI VE UI/UX TASARIMI

Oyunun büyük bölümü tek bir ana ekran üzerinden oynanabilmelidir.

Cookie Clicker benzeri üç ana bölümlü bir masaüstü ekranı düşünülebilir.

```text
┌────────────────────────────────────────────────────────────┐
│ Credits     Income/sec     Efficiency     Technology Era   │
├──────────────┬───────────────────────────┬─────────────────┤
│              │                           │                 │
│ SYSTEM STATS │                           │    UPGRADES     │
│              │                           │                 │
│ CPU          │       PIXEL ART PCB       │  Processing     │
│ RAM          │                           │  Firmware       │
│ Flash        │      Running System       │  Memory         │
│ Bandwidth    │                           │  Communication  │
│ Power        │    Animated Data Flows    │  Energy         │
│ Temperature  │                           │  Cooling        │
│ Reliability  │                           │  Reliability    │
│              │                           │                 │
├──────────────┴───────────────────────────┴─────────────────┤
│ System Events / Bottlenecks / Research / Achievements       │
└────────────────────────────────────────────────────────────┘
```

Bu yerleşim kesin değildir. Daha iyi bir yaklaşım önerilebilir.

## 16.1. Üst panel

Sürekli görünmesi gereken temel bilgiler:

- Total Credits
- Actual Income per Second
- Potential Income per Second
- System Efficiency
- Current Technology Era
- Total Operations Processed

## 16.2. Merkezi sistem görselleştirmesi

Oyunun merkezinde sürekli gelişen elektronik sistem bulunmalıdır.

Burada aşağıdakiler gösterilebilir:

- Mikrodenetleyiciler
- Sensörler
- RAM çipleri
- Haberleşme modülleri
- Güç bileşenleri
- Soğutma elemanları
- Elektronik veri yolları

Oyuncu yeni geliştirmeler satın aldıkça sistem görsel olarak değişmelidir.

Donanım geliştirmeleri yeni fiziksel bileşenlerle, firmware geliştirmeleri ise veri akışları, durum göstergeleri ve animasyon değişiklikleriyle temsil edilebilir.

Firmware modülleri yanlış şekilde fiziksel çip gibi gösterilmemelidir.

## 16.3. Sistem metrikleri paneli

Oyuncu sistemin durumunu kolayca anlayabilmelidir.

Örnek:

```text
CPU Demand          112%
RAM Usage            74%
Bus Utilization      43%
Power Consumption    68%
Temperature         72°C
System Reliability   99%
```

Renkler:

- Yeşil: Sağlıklı.
- Sarı: Kapasite sınırına yaklaşıyor.
- Turuncu: Potansiyel darboğaz.
- Kırmızı: Aktif darboğaz.

Renkler dışında ikon, etiket ve açıklamalar da kullanılmalıdır.

## 16.4. Geliştirme mağazası

Geliştirmeler kategori bazlı gösterilmelidir.

Her geliştirme kartında:

- İsim
- Pixel art ikon
- Kısa açıklama
- Mevcut seviye
- Maliyet
- Ön koşullar
- Beklenen etkiler
- Olası dezavantajlar
- Tahmini gelir değişimi

bulunmalıdır.

Örnek geliştirme kartı:

```text
DMA Controller

Transfers peripheral data
without continuous CPU involvement.

CPU demand:     -25%
RAM demand:      +8%
Income change:  +42 Credits/s

Cost: 750 Credits

[INSTALL]
```

Tahmini gelir değişimi mümkünse gerçek simülasyon motoru kullanılarak hesaplanmalıdır.

---

# 17. BOTTLENECK DIAGNOSTICS

Oyuncunun sistemdeki problemi anlayabilmesi için anlaşılır bir diagnostic mekanizması oluşturulmalıdır.

Örnek:

```text
WARNING: CPU BOTTLENECK

Your processor cannot handle the current workload.

CPU Demand: 125%
Throughput Loss: 20%
Income Loss: 45 Credits/s

Recommended Upgrades:
- Interrupt-driven Firmware
- Clock Upgrade
- DMA Controller
```

Oyuncuya tek bir zorunlu çözüm sunulmamalıdır.

Birden fazla çözüm sunulmalı ve oyuncu mevcut bütçesine göre karar verebilmelidir.

## What-if Preview

Bir geliştirmeyi satın almadan önce sistem üzerindeki tahmini etkisi gösterilebilir.

Örnek:

```text
Installing DMA Controller

                   Current    Expected
CPU Demand           125%          82%
RAM Usage             55%          61%
Throughput            800        1,000
Income/s               80          100
```

Bu özellik farklı geliştirmelerin karşılaştırılmasını kolaylaştırır.

Tahmin mekanizması gerçek oyun durumunu değiştirmemelidir.

Satın alma sonrasında aynı koşullarda beklenen ve gerçek sonuçlar tutarlı olmalıdır.

---

# 18. GÖRSEL TASARIM VE SANAT YÖNÜ

Oyun 2D pixel art görsel tarzına sahip olmalıdır.

Hedeflenen atmosfer:

- Teknolojik
- Minimalist
- Endüstriyel
- Mühendislik odaklı
- Modern fakat retro hissiyatlı
- Okunabilir
- Tatmin edici

Renk paleti önerisi:

- Koyu gri arka planlar
- Koyu PCB yeşili
- Altın veya bakır renkli veri yolları
- Mavi veri akışları
- Yeşil durum LED'leri
- Turuncu uyarılar
- Kırmızı hata durumları

Pixel art yalnızca dekoratif bir unsur olmamalıdır.

Oyuncunun sistemini geliştirdiğini görmesini sağlamalıdır.

## 18.1. Animasyonlar

Önerilen animasyonlar:

- PCB üzerindeki hareketli veri paketleri.
- Sensörlerden MCU'ya giden sinyaller.
- Yanıp sönen durum LED'leri.
- Clock frekansı yükseldikçe hızlanan sinyaller.
- DMA etkin olduğunda değişen veri akışları.
- Haberleşme hatlarında veri paketleri.
- Dönen soğutma fanları.
- Aşırı ısınan bileşenlerde termal efektler.
- Satın alma sırasında yeni bileşenlerin yerleşmesi.
- Teknoloji çağı değişimlerinde sistemin dönüşmesi.

Animasyonlar performans açısından verimli olmalıdır.

Her işlenen operasyon için gerçek bir görsel parçacık oluşturulmamalıdır. Yüksek throughput değerleri görsel yoğunluk, hız ve animasyon seviyeleri üzerinden temsil edilmelidir.

## 18.2. Görsel ilerleme

Oyunun başında:

- Küçük breadboard.
- Tek MCU.
- Birkaç kablo.
- Basit LED.
- Bir sensör.

Orta seviyede:

- Gelişmiş PCB.
- Birden fazla çip.
- Yoğun veri yolları.
- Soğutma bileşenleri.
- Gelişmiş haberleşme.

İleri seviyede:

- Birbirine bağlı PCB'ler.
- Çoklu kontrolcüler.
- Büyük güç sistemi.
- Özel işlemciler.
- Soğutma modülleri.
- Haberleşme omurgası.

Son seviyelerde:

- Büyük ölçekli modüler hesaplama sistemi.
- DSP, FPGA ve NPU bileşenleri.
- Yoğun ve canlı veri akışı.
- Gelişmiş otomatik sistem yönetimi.

Oyuncu sadece gelirinin artışını değil, sisteminin fiziksel evrimini de izlemek istemelidir.

---

# 19. RESEARCH SYSTEM

Araştırma sistemi oyunun ilerleyen aşamalarında eklenebilir.

Araştırma sayesinde yeni teknolojiler açılabilir.

Örnek araştırma dalları:

```text
Computing
├── Architecture
├── Clock Optimization
├── Parallel Processing
└── Hardware Acceleration

Firmware
├── Interrupts
├── State Machines
├── Scheduling
└── RTOS

Memory
├── SRAM
├── Buffer Management
├── External Memory
└── Cache

Communication
├── Serial Communication
├── High-speed Buses
├── Networking
└── Distributed Communication

Energy
├── Power Management
├── Low-power Computing
└── Thermal Optimization
```

MVP aşamasında ayrı bir araştırma para birimi zorunlu değildir.

Teknolojiler toplam işlenen operasyon sayısı, mevcut sistem seviyesi veya ön koşul geliştirmeler üzerinden açılabilir.

Daha sonra ihtiyaç duyulursa Research Points eklenebilir.

---

# 20. OTOMASYON SİSTEMİ

İlk aşamada oyuncu geliştirmeleri manuel olarak satın alır.

İleri seviyelerde sistemin belirli bölümlerini otomatik olarak yönetebilmesi sağlanabilir.

Örnek otomasyon geliştirmeleri:

- Automatic Bottleneck Detection
- Automatic Clock Scaling
- Automatic Thermal Management
- Dynamic Task Scheduling
- Automatic Load Distribution
- Adaptive Power Management
- Automatic Fault Recovery
- Intelligent Workload Management

Daha ileri seviyelerde otomatik geliştirme satın alma seçenekleri değerlendirilebilir.

Örnek:

```text
Auto Upgrade Rules

IF CPU Demand > 90%
AND Available Credits > Upgrade Cost
THEN Buy CPU Optimization
```

Bu otomasyon özellikleri başlangıçta oyuncunun karar vermesini gereksiz hale getirmemelidir.

Oyuncu önce problemi anlamalı, manuel olarak çözmeli ve daha sonra bu çözümü otomatikleştirebilmelidir.

---

# 21. SİSTEM OLAYLARI VE HATALAR

İleri aşamalarda kontrollü sistem olayları eklenebilir.

Örnekler:

| Olay | Olası etkisi | Çözüm |
|---|---|---|
| Thermal Throttling | İşlem kapasitesi azalır | Cooling |
| Memory Leak | Bellek talebi zamanla artar | Firmware Fix |
| Buffer Overflow | Veri kaybı | Buffer Optimization |
| Watchdog Reset | Geçici kesinti | Fault Recovery |
| Task Starvation | Bazı görevler gecikir | Scheduling |
| Deadline Miss | Başarılı işlem oranı azalır | RTOS Optimization |
| Bus Congestion | Veri aktarımı yavaşlar | Bus Upgrade |
| Power Instability | Sistem güvenilirliği düşer | Power Supply |
| Data Corruption | Başarısız işlem oranı artar | CRC / ECC |
| Deadlock | Bazı görevler durur | Synchronization Fix |

Bu olaylar oyuncuya tamamen rastgele ve önlenemez cezalar vermemelidir.

Mümkün olduğunca sistem durumundan ve mevcut tasarım kararlarından kaynaklanmalıdır.

Oyuncu çevrimdışıyken geri dönülemez kayıplar yaşamamalıdır.

MVP aşamasında karmaşık rastgele olaylar yerine deterministik darboğazlar tercih edilmelidir.

---

# 22. OFFLINE PROGRESSION

Oyunun idle özelliği kapsamında oyuncu çevrimdışıyken de gelir elde edebilmelidir.

Temel yaklaşım:

```text
Offline Earnings =
    Simulated Offline Income
    × Offline Efficiency
```

Başlangıçta çevrimdışı ilerleme için son kayıt anındaki gelir değeri kullanılabilir.

Örnek sınırlar:

- Maksimum çevrimdışı süre: 8 saat.
- Başlangıç çevrimdışı verimliliği: %50.
- Geliştirmelerle maksimum %100.

Bu değerler oyun dengesi için öneridir ve kesin değildir.

Sıcaklık gibi zamanla değişen mekanikler eklenirse çevrimdışı gelir hesabı bunlarla tutarlı hale getirilmelidir.

Oyuncu oyuna geri döndüğünde aşağıdaki gibi bir özet görmelidir:

```text
SYSTEM CONTINUED RUNNING

Offline Time: 4h 32m
Operations Processed: 2,430,000
Credits Earned: 486,000
Average Efficiency: 92%

[COLLECT]
```

Çevrimdışı ödüllerin tekrar tekrar alınması, negatif zaman farkları ve kayıt hataları kontrol edilmelidir.

---

# 23. ACHIEVEMENT SYSTEM

Başarımlar oyuncunun uzun vadeli hedefler edinmesini sağlamalıdır.

Örnek başarımlar:

- Hello World — İlk başarılı işlemi tamamla.
- First Upgrade — İlk geliştirmeyi satın al.
- Million Operations — Bir milyon işlem gerçekleştir.
- Interrupt Master — Interrupt teknolojisini aç.
- Direct Memory Access — DMA teknolojisini aç.
- Bare Metal Survivor — Uzun süre bare-metal sistemle çalış.
- No More Polling — Temel iş yüklerini interrupt tabanlı hale getir.
- Real-time Ready — RTOS teknolojisini aç.
- Cold as Silicon — Yüksek iş yükünde güvenli sıcaklıkta çalış.
- Energy Efficient — Belirli işlem başına enerji hedefine ulaş.
- Bottleneck Hunter — 100 darboğaz çöz.
- Parallel World — Çoklu işlemci mimarisini aç.
- Deadline Perfect — Belirli sayıda gerçek zamanlı görevi gecikmeden tamamla.
- Silicon Intelligence — İlk Edge AI hızlandırıcısını aç.
- Uptime Legend — Belirli süre boyunca kesintisiz çalış.

Başarımlar başlangıçta büyük ekonomik bonuslar vermek zorunda değildir.

Bazıları yalnızca kozmetik, koleksiyon veya ilerleme göstergesi olarak kullanılabilir.

---

# 24. PRESTIGE SYSTEM

Prestige sistemi ilk sürüm için zorunlu değildir ancak uzun vadeli incremental deneyimde değerlendirilebilir.

Geleneksel idle oyunlarındaki sıfırlama mekanizmasının gömülü sistem karşılığı:

- Architecture Rebuild
- Next-generation Architecture
- System Refactoring
- New Silicon Generation

Oyuncu mevcut mimarisini yeniden inşa ederek kalıcı mühendislik avantajları kazanabilir.

Örnek kalıcı bonuslar:

- Başlangıç işlem kapasitesi artışı.
- Daha düşük geliştirme maliyetleri.
- Daha verimli firmware.
- Daha düşük enerji tüketimi.
- Daha yüksek araştırma hızı.
- Daha verimli çevrimdışı çalışma.
- Gelişmiş başlangıç bileşenleri.

Bu mekanik, ana sistemin uzun vadeli gelişim fikrine zarar vermemelidir.

Oyuncunun tekrarlanan ilerlemesi tematik olarak aynı sistemin yeni nesil mimarisine geçişi şeklinde temsil edilebilir.

Prestige sistemi ana oyun döngüsünün eğlenceli olduğu kanıtlanmadan geliştirilmemelidir.

---

# 25. EĞİTİCİ MEKANİKLER

Oyun eğitici olabilir ancak bir ders platformuna dönüşmemelidir.

Oyuncuya uzun teorik metinler okutulmamalıdır.

Teknik kavramlar kısa açıklamalar, görsel etkiler ve gerçek oyun sonuçları üzerinden öğretilmelidir.

Örnek:

```text
Polling

The CPU repeatedly checks whether
a peripheral needs attention.

Simple, but can waste CPU cycles.
```

```text
Interrupt

A peripheral notifies the CPU
when an event requires attention.

Reduces unnecessary polling.
```

```text
DMA

Allows supported peripherals to
transfer data without continuous
CPU involvement.

Frees CPU capacity for other work.
```

```text
RTOS

Provides mechanisms for managing
and scheduling multiple tasks.

Improves task management but
introduces resource overhead.
```

İsteğe bağlı bir Embedded Systems Encyclopedia oluşturulabilir.

Oyuncunun kilidini açtığı teknolojiler burada daha detaylı açıklanabilir.

Eğitici içerik teknik olarak yanlış bilgiler vermemelidir.

Oyun dengesi amacıyla yapılan soyutlamalar gerektiğinde açıkça belirtilmelidir.

---

# 26. SES TASARIMI

Ses tasarımı minimal ve tatmin edici olmalıdır.

Önerilen sesler:

- Elektronik işlem sesi.
- Hafif dijital tıklama.
- Yeni geliştirme satın alma sesi.
- Veri aktarım sesi.
- Sistem uyarı sesi.
- Teknoloji kilidi açılma sesi.
- Teknoloji çağı geçiş sesi.
- Hafif fan ve elektronik çalışma ortamı sesi.

Sesler yüksek frekanslı ve rahatsız edici şekilde tekrarlanmamalıdır.

Oyuncu efektleri ve müziği ayrı ayrı kapatabilmelidir.

---

# 27. TEKNİK MİMARİ

Teknoloji yığını henüz belirlenmemiştir.

Geliştirmeye başlamadan önce aşağıdaki seçenekleri değerlendir:

- TypeScript + Phaser
- TypeScript + PixiJS
- Svelte veya React + Canvas tabanlı rendering
- Godot
- Unity
- Rust tabanlı oyun framework'leri

Değerlendirme kriterleri:

- 2D pixel art desteği
- Incremental oyun geliştirme kolaylığı
- UI oluşturma kolaylığı
- Test edilebilirlik
- Performans
- Web üzerinde yayınlanabilirlik
- Mobil uyumluluk
- Uzun vadeli bakım
- AI destekli geliştirme
- Geliştirme hızı

Proje mevcut bir repository içerisinde başlatılıyorsa önce repository'yi incele ve mevcut teknoloji kararlarını dikkate al.

Herhangi bir teknik gerekçe olmadan gereksiz framework veya bağımlılık ekleme.

Web-first yaklaşımı başlangıç seçeneği olarak değerlendirilebilir ancak kesin bir gereksinim değildir.

## 27.1. Mimari ayrım

Oyun mantığı, simülasyon, ekonomi ve görselleştirme birbirinden ayrılmalıdır.

Önerilen modüller:

```text
Game
├── Core
│   ├── GameState
│   ├── GameLoop
│   ├── SimulationClock
│   └── EventSystem
│
├── Simulation
│   ├── SimulationEngine
│   ├── WorkloadModel
│   ├── CPUModel
│   ├── MemoryModel
│   ├── CommunicationModel
│   ├── PowerModel
│   ├── ThermalModel
│   ├── ReliabilityModel
│   └── BottleneckDetector
│
├── Economy
│   ├── Currency
│   ├── IncomeCalculator
│   ├── UpgradePricing
│   └── OfflineIncome
│
├── Progression
│   ├── UpgradeSystem
│   ├── TechnologyTree
│   ├── EraSystem
│   ├── AchievementSystem
│   └── PrestigeSystem
│
├── Content
│   ├── HardwareDefinitions
│   ├── FirmwareDefinitions
│   ├── WorkloadDefinitions
│   ├── UpgradeDefinitions
│   └── EraDefinitions
│
├── Rendering
│   ├── SystemRenderer
│   ├── BoardRenderer
│   ├── DataFlowRenderer
│   ├── AnimationSystem
│   └── VisualEffects
│
├── UI
│   ├── Dashboard
│   ├── SystemMetrics
│   ├── UpgradeStore
│   ├── BottleneckPanel
│   ├── UpgradePreview
│   └── Settings
│
├── Persistence
│   ├── SaveSystem
│   ├── SaveMigration
│   └── SaveValidation
│
└── Tests
```

Bu klasör yapısı doğrudan uygulanmak zorunda değildir.

Seçilen teknoloji ve projenin ölçeğine göre sadeleştirilebilir.

MVP için gereksiz abstraction ve overengineering yapılmamalıdır.

## 27.2. Simulation Tick

Oyun simülasyonu render frame rate'e bağımlı olmamalıdır.

Örnek yaklaşım:

```text
Simulation Tick: 5–10 updates/second
Rendering: Target 60 FPS
```

Sabit simülasyon adımları veya güvenilir delta-time yaklaşımı değerlendirilebilir.

Oyuncunun FPS değerinin artması veya azalması gelir miktarını değiştirmemelidir.

Arka plan sekmeleri, tarayıcı throttling ve çevrimdışı durumlar dikkate alınmalıdır.

## 27.3. Data-driven tasarım

Geliştirmeler ve oyun ekonomisi mümkün olduğunca konfigürasyonlar üzerinden yönetilmelidir.

Örnek bir geliştirme tanımı:

```json
{
  "id": "dma_controller",
  "name": "DMA Controller",
  "category": "firmware",
  "baseCost": 500,
  "maxLevel": 1,
  "prerequisites": [
    "interrupt_firmware",
    "dma_capable_mcu"
  ],
  "effects": {
    "transferCpuCostMultiplier": 0.65,
    "memoryDemandAddKb": 0.25
  },
  "unlockEra": 2
}
```

Bu veri yapısı örnek amaçlıdır.

Simülasyon motorunun gerçek kaynak modeline uygun bir şema tasarlanmalıdır.

Bir geliştirme yalnızca gerçekten desteklenen donanım veya firmware ön koşulları sağlandığında satın alınabilmelidir.

## 27.4. Kayıt sistemi

Oyuncunun ilerlemesi otomatik olarak kaydedilmelidir.

Kayıt içeriği:

- Credits
- Total Operations
- Purchased Upgrades
- Upgrade Levels
- Current Hardware
- Current Technology Era
- Unlocked Technologies
- Achievements
- Last Saved Timestamp
- Save Version
- Settings

Save Version ve Save Migration mekanizmaları bulunmalıdır.

Yeni oyun güncellemeleri mevcut oyuncuların kayıtlarını gereksiz yere bozmamalıdır.

Kayıt dışa aktarma ve içe aktarma desteği değerlendirilebilir.

---

# 28. GAME BALANCING

Bu oyun için ekonomi dengesi en az yazılım geliştirme kadar önemlidir.

İlk geliştirme hızlı satın alınabilmelidir.

Oyuncu ilk dakikalarda sistemin ilerlediğini hissetmelidir.

Örnek hedefler:

| Oynama süresi | Hedef deneyim |
|---|---|
| İlk 15 saniye | İlk gelir ve geliştirme hedefi |
| İlk 1 dakika | Birden fazla geliştirme |
| İlk 5 dakika | İlk anlamlı darboğaz |
| İlk 15 dakika | Donanım ve firmware arasında seçim |
| İlk 30 dakika | Yeni teknoloji aşaması |
| İlk 1 saat | Birden fazla kaynak türünü yönetme |
| İlk 5 saat | Belirgin sistem evrimi |
| İlk 24 saat | Uzun vadeli teknoloji hedefleri |

Bu süreler kesin değildir; playtest sonuçlarına göre değiştirilmelidir.

## 28.1. Denge prensipleri

- Oyuncu uzun süre tamamen hareketsiz kalmamalıdır.
- Her geliştirme anlamlı veya açıkça anlaşılabilir bir etki oluşturmalıdır.
- Geliştirme maliyetleri ile gelir artışı arasında tutarlı ilişki olmalıdır.
- Darboğazlar ilerleme hissini desteklemeli, ortadan kaldırmamalıdır.
- Yanlış geliştirme seçimi geri dönülemez ilerleme kaybı oluşturmamalıdır.
- Tek bir strateji bütün diğer stratejilerden her zaman üstün olmamalıdır.
- Optimizasyon, yeni donanım satın almak kadar değerli olmalıdır.
- Büyük sayılara ulaşmak tatmin edici olmalıdır.
- Sayılar büyüse bile sistemin temel mekanikleri anlamını kaybetmemelidir.

## 28.2. Headless Economy Simulation

Görsel oyun dışında çalışan bir ekonomi simülatörü geliştirilmesini değerlendir.

Bu simülatör farklı oyuncu stratejilerini otomatik olarak test edebilmelidir.

Örnek stratejiler:

- En ucuz geliştirmeyi satın al.
- En yüksek gelir artışını sağlayan geliştirmeyi satın al.
- Aktif darboğazı çöz.
- En iyi yatırım geri dönüş süresini seç.
- Donanım öncelikli ilerle.
- Firmware öncelikli ilerle.

Simülatör aşağıdaki metrikleri çıkarabilir:

- Zamana göre toplam gelir.
- Zamana göre saniyelik gelir.
- Geliştirme satın alma zamanları.
- Aktif darboğaz süreleri.
- Teknoloji açılma zamanları.
- İlerlemenin durduğu noktalar.
- Dominant stratejiler.
- Potansiyel ekonomik açıklar.

Bu mekanizma oyunun uzun vadeli dengelenmesini kolaylaştırmalıdır.

---

# 29. MVP KAPSAMI

İlk sürümün amacı büyük ve eksiksiz bir oyun geliştirmek değildir.

İlk amaç şu hipotezi test etmektir:

**Tek bir gömülü sistemi sürekli geliştirerek pasif gelir kazanmak ve oluşan darboğazları çözmek eğlenceli bir incremental oyun deneyimi oluşturuyor mu?**

## MVP içerisinde bulunması gerekenler

### Temel mekanikler

- Tek bir gelişen gömülü sistem.
- Otomatik pasif gelir.
- Manuel işlem butonu veya tıklama mekaniği.
- Credits ekonomisi.
- Geliştirme satın alma.
- Geliştirme seviyeleri.
- Geliştirme maliyetlerinin artması.
- Teknoloji kilitlerinin açılması.

### Sistem simülasyonu

- Workload Demand
- CPU Capacity
- CPU Demand
- RAM Capacity
- RAM Demand
- Communication Capacity
- Power Consumption
- Temperature
- Throughput
- Actual Income
- Potential Income

### Darboğazlar

- CPU
- RAM
- Haberleşme
- Güç
- Sıcaklık

### İlk geliştirme içerikleri

Yaklaşık 20 geliştirme:

1. Sensor Expansion
2. Sampling Rate Upgrade
3. Additional Processing Task
4. Clock Speed Upgrade
5. Polling Optimization
6. Interrupt-driven Firmware
7. SRAM Expansion
8. Flash Expansion
9. Buffer Optimization
10. Compiler Optimization
11. 32-bit MCU Upgrade
12. DMA Controller
13. UART Upgrade
14. SPI Communication
15. Improved Power Supply
16. Power Management
17. Heat Sink
18. Active Cooling
19. State Machine
20. Basic Task Scheduler veya RTOS

Bütün geliştirmelerin ilk saniyeden itibaren açık olması gerekmemektedir.

### Görselleştirme

- 2D pixel art MCU.
- Basit PCB.
- Temel sensörler.
- Hareketli veri akışları.
- Görsel donanım geliştirmeleri.
- Çalışma durumunu gösteren LED'ler.
- CPU/RAM ve diğer kaynak göstergeleri.
- Basit termal efektler.

### Kullanıcı deneyimi

- Ana dashboard.
- Geliştirme mağazası.
- Darboğaz göstergesi.
- Geliştirme açıklamaları.
- Basit teknoloji ilerlemesi.
- Otomatik kayıt.
- Temel offline income.

## MVP dışında bırakılacaklar

- Çok kapsamlı research tree.
- Prestige sistemi.
- Online multiplayer.
- Leaderboards.
- Gerçek firmware kodu yazma.
- Gerçek mikrodenetleyici emülasyonu.
- Manuel PCB routing.
- Şirket ve fabrika yönetimi.
- Yüzlerce geliştirme.
- İleri seviye rastgele olaylar.
- Karmaşık task scheduling simülasyonu.
- Çok sayıda para birimi.
- Kozmetik mağazası.
- Monetization.
- Cloud save.
- Backend sunucusu.
- Kullanıcı hesap sistemi.

Bunlar ilerleyen sürümlerde ihtiyaç doğrultusunda değerlendirilebilir.

---

# 30. GELİŞTİRME ROADMAP'İ

## Phase 0 — Design and Architecture

- Game Design Document oluştur.
- Ana oyun döngüsünü netleştir.
- Teknoloji yığınını seç.
- Simülasyon modelini tasarla.
- Ekonomi modelini oluştur.
- MVP kapsamını kesinleştir.
- İlk geliştirme listesini hazırla.
- Riskleri belirle.

## Phase 1 — Core Incremental Prototype

- Game State.
- Game Loop.
- Currency.
- Passive Income.
- Manual Processing.
- Upgrade Purchasing.
- Upgrade Pricing.
- Save System.
- Temel arayüz.

Bu aşamada henüz gelişmiş grafiklere ihtiyaç yoktur.

## Phase 2 — Embedded Simulation

- Workload System.
- CPU Model.
- Memory Model.
- Communication Model.
- Bottleneck Detection.
- Potential and Actual Income.
- Power Model.
- Thermal Model.
- Simulation Tests.

Bu aşamada oyunun diğer clicker oyunlarından farklılaşması sağlanmalıdır.

## Phase 3 — Content and Progression

- İlk 20 geliştirme.
- Geliştirme ön koşulları.
- Unlock Conditions.
- Technology Eras.
- Progression Balancing.
- İlk 30–60 dakikalık oyun deneyimi.

## Phase 4 — Pixel Art and Visual System

- PCB Renderer.
- Pixel Art Assets.
- MCU Sprites.
- Sensor Sprites.
- Memory Components.
- Communication Components.
- Data Flow Animations.
- Upgrade Visual Effects.
- System Evolution.

## Phase 5 — Polish and Player Experience

- Bottleneck Diagnostics.
- Upgrade Preview.
- Offline Progression.
- Tooltips.
- Settings.
- Audio.
- Responsive Design.
- Performance Optimization.
- Accessibility.

## Phase 6 — Balancing and Release Preparation

- Headless Economy Simulation.
- Playtesting.
- Bug Fixing.
- Save Compatibility.
- Performance Tests.
- Economic Balance.
- MVP Acceptance Tests.
- Release Build.

## Phase 7 — Post-MVP Expansion

Yalnızca temel oyun deneyiminin başarılı olduğu doğrulandıktan sonra:

- Research Tree
- Advanced Reliability
- Automation
- Distributed Embedded Systems
- DSP
- FPGA
- Edge AI
- Prestige
- Achievements
- Extended Technology Eras

---

# 31. TEST STRATEJİSİ

Oyun simülasyonu ve ekonomi mantığı kapsamlı şekilde test edilmelidir.

Test örnekleri:

- Pasif gelir doğru miktarda artıyor mu?
- Aynı süre, farklı FPS değerlerinde aynı geliri oluşturuyor mu?
- Yetersiz bakiye ile geliştirme satın alınabiliyor mu?
- Geliştirme satın alındığında bakiye doğru azalıyor mu?
- Geliştirme maliyetleri doğru artıyor mu?
- Maksimum seviyeyi aşmak mümkün mü?
- Ön koşulları sağlanmayan geliştirmeler satın alınabiliyor mu?
- CPU darboğazı throughput'u doğru sınırlıyor mu?
- RAM darboğazı doğru hesaplanıyor mu?
- Yeni bir sensör iş yükünü doğru artırıyor mu?
- DMA yalnızca ilgili veri transferi yükünü azaltıyor mu?
- Boşta duran kapasite yapay olarak gelir oluşturuyor mu?
- Darboğaz çözüldüğünde gelir artıyor mu?
- Birden fazla darboğaz doğru yönetiliyor mu?
- Thermal throttling doğru uygulanıyor mu?
- Upgrade Preview oyun durumunu değiştiriyor mu?
- Upgrade Preview sonucu gerçek satın alımla tutarlı mı?
- Oyun kayıtları doğru yükleniyor mu?
- Eski kayıtlar yeni sürümlerde çalışıyor mu?
- Offline income doğru hesaplanıyor mu?
- Offline income iki defa alınabiliyor mu?
- Bozuk veya geçersiz kayıtlar güvenli biçimde ele alınıyor mu?
- Büyük sayılar doğru gösteriliyor mu?
- Yanlış geliştirme stratejileri ekonomik deadlock oluşturuyor mu?

Mümkün olduğunca oyun mantığı UI olmadan test edilebilmelidir.

---

# 32. MVP ACCEPTANCE CRITERIA

İlk oynanabilir sürüm aşağıdaki kriterleri karşılamalıdır:

- Oyuncu oyuna girer girmez çalışan bir sistem görmelidir.
- Sistem otomatik olarak gelir üretmelidir.
- Oyuncu ilk geliştirmeyi kısa sürede satın alabilmelidir.
- Geliştirmelerin etkileri sistem metriklerinde görünmelidir.
- Oyuncu üretim geliştirmeleri ile altyapı geliştirmeleri arasındaki farkı anlayabilmelidir.
- Yeni iş yükleri doğal olarak darboğaz oluşturabilmelidir.
- Oyuncu doğru optimizasyonu seçerek kaybettiği geliri geri kazanabilmelidir.
- En az iki farklı ilerleme stratejisi uygulanabilmelidir.
- Oyuncunun ilerlemesi yanlış satın alımlar nedeniyle kalıcı olarak durmamalıdır.
- Sistem ilerledikçe görsel olarak değişmelidir.
- İlk 30–60 dakika boyunca anlamlı ilerleme bulunmalıdır.
- Oyun yeniden açıldığında ilerleme korunmalıdır.
- Çevrimdışı gelir düzgün hesaplanmalıdır.
- Temel simülasyon testleri başarılı olmalıdır.
- Oyun gömülü yazılım bilmeyen biri tarafından anlaşılabilmelidir.
- Gömülü sistem bilen bir oyuncu mekanikleri tamamen rastgele veya teknik olarak anlamsız bulmamalıdır.

---

# 33. AI DESTEKLİ GELİŞTİRME KURALLARI

Bu proje aşamalı ve kontrol edilebilir şekilde geliştirilmelidir.

Bütün oyunu tek seferde oluşturmaya çalışma.

Her geliştirme aşamasında:

1. İlgili mevcut kodu ve dokümanları incele.
2. Uygulama planı oluştur.
3. Değişiklik kapsamını belirle.
4. Küçük ve anlamlı adımlarla implementasyon yap.
5. Testleri yaz veya güncelle.
6. Testleri çalıştır.
7. Lint ve build kontrollerini gerçekleştir.
8. Yapılan değişiklikleri dokümante et.
9. Kalan problemleri açıkça belirt.
10. Bir sonraki aşamayı tanımla.

Dokümantasyon için örnek yapı:

```text
docs/
├── GAME_DESIGN.md
├── TECHNICAL_DESIGN.md
├── SIMULATION_MODEL.md
├── ECONOMY_DESIGN.md
├── UPGRADE_CATALOG.md
├── ART_DIRECTION.md
├── ROADMAP.md
├── PROGRESS.md
├── DECISIONS.md
├── BALANCING.md
└── TESTING.md
```

Dokümanlar yalnızca gerekli oldukları aşamada oluşturulabilir.

Önemli teknik kararlar, gerekçeleri ve değerlendirilen alternatifleriyle birlikte kayıt altına alınmalıdır.

Test edilmemiş özellikler tamamlandı olarak işaretlenmemelidir.

Var olmayan test sonuçları veya build başarıları raporlanmamalıdır.

---

# 34. TASARIM PRENSİPLERİ

Proje boyunca aşağıdaki prensipler korunmalıdır:

1. Fun first, realism second.
2. Easy to learn, hard to master.
3. One system, continuous progression.
4. Engineering decisions should matter.
5. Every upgrade should have a purpose.
6. Bottlenecks should emerge from scaling.
7. Optimization should feel rewarding.
8. Visual progression should be meaningful.
9. Complexity should increase gradually.
10. The player should understand cause and effect.
11. Passive income should remain satisfying.
12. Avoid unnecessary management mechanics.
13. Avoid excessive realism.
14. Avoid overengineering.
15. Make the simulation deterministic and testable.
16. Keep game content data-driven.
17. Separate simulation from rendering.
18. Build and validate the MVP before expanding.

---

# 35. SENDEN İLK AŞAMADA BEKLEDİĞİM ÇIKTI

Henüz doğrudan bütün oyunun kodunu yazmaya başlama.

İlk olarak bu konsepti detaylı şekilde analiz et ve aşağıdaki çıktıları hazırla:

## A. Concept Evaluation

- Oyun fikrinin güçlü yönleri.
- Zayıf yönleri.
- Benzer incremental oyunlardan farklılaşması.
- Oyuncunun uzun süre oynamasını sağlayacak mekanikler.
- Eğlenceyi azaltabilecek riskler.
- Basitleştirilmesi gereken noktalar.

## B. Core Game Design

- Kesinleştirilmiş core gameplay loop.
- Production ve Infrastructure upgrade ayrımı.
- Darboğaz sisteminin kesin çalışma mantığı.
- İlk 5, 15, 30 ve 60 dakikalık oynanış.
- Oyuncunun karşılaşacağı anlamlı kararlar.

## C. Simulation Design

- Kaynak modeli.
- Workload modeli.
- Throughput hesaplama.
- Gelir hesaplama.
- Darboğaz hesaplama.
- Güç ve sıcaklık hesaplama.
- Geliştirme etkilerinin uygulanması.
- Matematiksel modelin örnek senaryolarla doğrulanması.

## D. Initial Upgrade Catalogue

İlk 20–30 geliştirme için:

- İsim.
- Açıklama.
- Kategori.
- Maliyet.
- Seviye sınırı.
- Ön koşullar.
- Kapasite etkileri.
- İş yükü etkileri.
- Kaynak tüketimi.
- Trade-off'lar.
- Tahmini açılma zamanı.
- Görsel etkiler.

## E. Technology Stack Recommendation

- En az üç uygulanabilir teknoloji seçeneği.
- Her birinin avantaj ve dezavantajları.
- Önerilen teknoloji yığını.
- Gerekçesi.
- Alternatif yaklaşım.

## F. Technical Architecture

- Modül sorumlulukları.
- Game State modeli.
- Veri akışları.
- Simulation Engine.
- Economy Engine.
- Upgrade System.
- Rendering System.
- Save System.
- Test stratejisi.

## G. UI/UX and Art Direction

- Ana oyun ekranının wireframe'i.
- Sistem metriklerinin sunumu.
- Geliştirme mağazası.
- Darboğaz bildirimleri.
- Pixel art görsel yaklaşımı.
- Sistem evrim aşamaları.
- İlk MVP için asset listesi.

## H. MVP Roadmap

- Aşamalara ayrılmış uygulanabilir geliştirme planı.
- Her aşamanın giriş ve çıkış kriterleri.
- Bağımlılıklar.
- Teknik riskler.
- Test kriterleri.
- MVP dışında bırakılacak mekanikler.

## I. Open Design Decisions

Henüz netleşmemiş önemli tasarım kararlarını listele.

Her karar için alternatifleri, etkilerini ve önerdiğin yaklaşımı belirt.

---

# 36. SON VE EN ÖNEMLİ TALİMAT

Bu projenin başarısı, ne kadar gerçekçi bir gömülü sistem simülatörü oluşturduğumuzla ölçülmeyecektir.

Başarı, oyuncunun şu deneyimi yaşamasıyla ölçülecektir:

> Küçük bir sistemle başladım. Sistemim bana para kazandırdı. Yeni parçalar ve yazılım geliştirmeleri satın aldım. Sistemim büyüdü. Yeni problemler oluştu. Bu problemleri çözdüm. Gelirim daha da arttı. Şimdi sistemimin bir sonraki aşamaya nasıl dönüşeceğini görmek istiyorum.

Oyunun bütün tasarım kararlarını bu deneyim etrafında şekillendir.

Cookie Clicker kadar anlaşılır, mühendislik optimizasyonu kadar tatmin edici ve uzun vadede sürekli gelişme hissi veren bir oyun hedefle.

**One System. Endless Evolution.**
