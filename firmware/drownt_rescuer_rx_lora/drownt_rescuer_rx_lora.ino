/* ============================================================================
   SMART LIFE VEST (DROWNT) — Firmware RECEIVER HUB / UNIT RESCUER
   Hardware: ESP32 DevKit (WROOM-32) + LoRa SX1278 (433 MHz)
   Kelompok 33 - Desain Proyek 2 (Teknik Komputer FTUI)

   FUNGSI UTAMA
     - Menerima paket LoRa SX1278 dari Main Board Korban (drownt_main_tx_lora.ino)
       * Paket 'T': Telemetri normal saat korban di permukaan
       * Paket 'S': Peringatan darurat! Korban mulai tenggelam (koordinat GPS terakhir)
       * Paket 'U': Korban kembali muncul ke permukaan
     - Mengonversi paket LoRa menjadi JSON standar yang 100% kompatibel dengan
       Web Dashboard DROWNT via:
       1. USB Serial (Web Serial, 115200 baud)
       2. BLE Bridge (Web Bluetooth, UUID sama dengan Dashboard — bisa dimatikan lewat PAKAI_BLE_HUB = 0)
     - Watchdog Terendam: jika korban masuk mode TERENDAM (paket S), Hub terus
       meneruskan koordinat GPS terakhir & status KRITIS ke Dashboard setiap 3 detik
       sampai korban muncul kembali (paket U).

   PENGATURAN ARDUINO IDE
     - Board             : ESP32 Dev Module

   PINOUT WIRING (ESP32 DevKit <-> LoRa SX1278 — SAMA PERSIS dengan TX!)
     SX1278 VCC   -> 3.3V (JANGAN 5V!)
     SX1278 GND   -> GND
     SX1278 SCK   -> GPIO 18
     SX1278 MISO  -> GPIO 19
     SX1278 MOSI  -> GPIO 23
     SX1278 NSS   -> GPIO 14
     SX1278 RST   -> GPIO 5
     SX1278 DIO0  -> GPIO 4

   LIBRARY (Library Manager)
     - LoRa (by Sandeep Mistry)
   ============================================================================ */

#include <SPI.h>
#include <LoRa.h>

// Ubah ke 0 jika hanya ingin pakai kabel USB-C (tanpa BLE Bridge)
#define PAKAI_BLE_HUB       1

#if PAKAI_BLE_HUB
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#endif

/* ============================================================================
   KONFIGURASI PIN ESP32 DEVKIT (WROOM-32) & RADIO LORA SX1278 (VSPI)
   ============================================================================ */
#define LORA_SCK            18
#define LORA_MISO           19
#define LORA_MOSI           23
#define LORA_SS             14
#define LORA_RST            5
#define LORA_DIO0           4

// Parameter Radio + Auto-Kalibrasi Frekuensi (mengatasi selisih kristal antar modul SX1278 v4.0)
#define LORA_FREQ           432925000UL // Terkalibrasi tepat: RSSI -56 dBm, SNR +9.8 dB (0% packet loss!)
#define LORA_SYNC_WORD      0x33        // Sync word Kelompok 33
#define LORA_SF             7           // Spreading Factor 7 (default stabil)
#define LORA_BW             125E3       // Bandwidth 125 kHz (default stabil)
#define LORA_CR             5           // Coding Rate 4/5 (default stabil)

// Daftar kandidat frekuensi (Hz) sebagai cadangan jika suatu saat modul LoRa diganti
const long CAL_FREQS[] = {
    432925000L, 432930000L, 432920000L, 433000000L,
    433075000L, 432950000L, 432975000L, 433025000L
};
const int CAL_COUNT = sizeof(CAL_FREQS) / sizeof(CAL_FREQS[0]);
int calIdx = 0;
bool freqLocked = false;
long activeFreq = LORA_FREQ;
unsigned long lastCalStepMs = 0;

#if PAKAI_BLE_HUB
#define BLE_HUB_NAME        "DROWNT-Hub-01"
#define BLE_SERVICE_UUID    "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define BLE_CHAR_UUID       "beb5483e-36e1-4688-b7f5-ea07361b26a8"

BLEServer* pServer = NULL;
BLECharacteristic* pCharacteristic = NULL;
bool bleConnected = false;
bool oldBleConnected = false;

class HubServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
        bleConnected = true;
    }
    void onDisconnect(BLEServer* pServer) {
        bleConnected = false;
    }
};
#endif

/* ============================================================================
   STRUKTUR DATA TELEMETRI TERAKHIR DARI KORBAN
   ============================================================================ */
struct VictimPacket {
    char pktType;           // 'T' (Normal), 'S' (Tenggelam), 'U' (Muncul)
    char id[16];
    uint32_t seq;
    char status[12];
    int risk;
    float spo2;
    float hr;
    float waistWater;
    float neckWater;
    double lat;
    double lng;
    int sat;
    float probAman;
    float probWaspada;
    float probKritis;
    int rssi;
    float snr;
    bool valid;
};

VictimPacket lastPkt;
bool victimSubmerged = false;
unsigned long lastRxTimeMs = 0;
unsigned long lastSubmergedRelayMs = 0;

/* ============================================================================
   PARSER CSV COMPACT DARI TRANSMITTER
   Format: TYPE,ID,SEQ,STATUS,RISK,SPO2,HR,WAIST,NECK,LAT,LNG,SAT,P_AMAN,P_WASP,P_KRIT
   ============================================================================ */
bool parseLoRaPayload(const String& raw, VictimPacket& out) {
    String fields[15];
    int fieldIdx = 0;
    int startIdx = 0;

    for (int i = 0; i <= (int)raw.length() && fieldIdx < 15; i++) {
        if (i == (int)raw.length() || raw.charAt(i) == ',') {
            fields[fieldIdx++] = raw.substring(startIdx, i);
            startIdx = i + 1;
        }
    }

    if (fieldIdx < 15) {
        return false; // Paket korup / tidak lengkap
    }

    out.pktType = fields[0].length() > 0 ? fields[0].charAt(0) : 'T';
    fields[1].toCharArray(out.id, sizeof(out.id));
    out.seq         = (uint32_t)fields[2].toInt();
    fields[3].toCharArray(out.status, sizeof(out.status));
    out.risk        = fields[4].toInt();
    out.spo2        = fields[5].toFloat();
    out.hr          = fields[6].toFloat();
    out.waistWater  = fields[7].toFloat();
    out.neckWater   = fields[8].toFloat();
    out.lat         = fields[9].toDouble();
    out.lng         = fields[10].toDouble();
    out.sat         = fields[11].toInt();
    out.probAman    = fields[12].toFloat();
    out.probWaspada = fields[13].toFloat();
    out.probKritis  = fields[14].toFloat();
    out.valid       = true;
    return true;
}

/* ============================================================================
   KIRIM JSON KE DASHBOARD (USB SERIAL & BLE BRIDGE)
   ============================================================================ */
void forwardToDashboard(const VictimPacket& pkt, bool isSubmergedRelay) {
    const char* modeStr = (victimSubmerged || pkt.pktType == 'S') ? "TERENDAM" : "PERMUKAAN";
    const char* finalStatus = victimSubmerged ? "KRITIS" : pkt.status;
    int finalRisk = victimSubmerged ? 100 : pkt.risk;

    char jsonBuffer[350];
    snprintf(jsonBuffer, sizeof(jsonBuffer),
        "{\"id\":\"%s\",\"seq\":%lu,\"pktType\":\"%c\",\"mode\":\"%s\","
        "\"status\":\"%s\",\"risk\":%d,"
        "\"spo2\":%.1f,\"hr\":%.1f,\"waistWater\":%.1f,\"neckWater\":%.1f,"
        "\"lat\":%.6f,\"lng\":%.6f,\"sat\":%d,"
        "\"probAman\":%.2f,\"probWaspada\":%.2f,\"probKritis\":%.2f,"
        "\"rssi\":%d,\"snr\":%.2f,\"submerged\":%s}",
        pkt.id, pkt.seq, pkt.pktType, modeStr,
        finalStatus, finalRisk,
        pkt.spo2, pkt.hr, pkt.waistWater, pkt.neckWater,
        pkt.lat, pkt.lng, pkt.sat,
        pkt.probAman, pkt.probWaspada, pkt.probKritis,
        pkt.rssi, pkt.snr,
        (victimSubmerged || isSubmergedRelay) ? "true" : "false"
    );

    // 1. Kirim lewat USB-C Serial (dibaca langsung oleh Web Serial Dashboard)
    Serial.println(jsonBuffer);

    // 2. Kirim lewat BLE Bridge jika ada device terhubung
    #if PAKAI_BLE_HUB
    if (bleConnected) {
        pCharacteristic->setValue(jsonBuffer);
        pCharacteristic->notify();
    }
    #endif
}

/* ============================================================================
   SETUP
   ============================================================================ */
void setup() {
    Serial.begin(115200);
    // Tunggu sebentar agar USB CDC ESP32-S3 siap
    delay(1500);

    Serial.println("\n========================================================");
    Serial.println("  DROWNT RESCUER HUB - RECEIVER (ESP32 DevKit + SX1278) ");
    Serial.println("  Kelompok 33 - Desain Proyek 2 (Teknik Komputer FTUI)  ");
    Serial.println("========================================================");

    memset(&lastPkt, 0, sizeof(lastPkt));

    // Inisialisasi SPI khusus pin ESP32 DevKit (VSPI)
    SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
    LoRa.setSPI(SPI);
    LoRa.setSPIFrequency(1E6); // 1 MHz SPI agar anti korup di kabel jumper breadboard
    LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

    Serial.printf("[INIT] LoRa SX1278 @ %.0f MHz (SCK=%d, MISO=%d, MOSI=%d, NSS=%d, RST=%d, DIO0=%d)... ",
                  LORA_FREQ / 1E6, LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS, LORA_RST, LORA_DIO0);

    if (!LoRa.begin(LORA_FREQ)) {
        Serial.println("GAGAL! Periksa wiring & daya 3.3V SX1278.");
        while (true) {
            delay(1000);
        }
    }

    LoRa.setSyncWord(LORA_SYNC_WORD);
    LoRa.setSpreadingFactor(LORA_SF);
    LoRa.setSignalBandwidth(LORA_BW);
    LoRa.setCodingRate4(LORA_CR);
    LoRa.enableCrc();
    lastCalStepMs = millis();
    Serial.printf("OK! Mulai di %ld Hz (auto-cal cadangan aktif)...\n", activeFreq);

    #if PAKAI_BLE_HUB
    Serial.printf("[INIT] BLE Hub Bridge '%s'... ", BLE_HUB_NAME);
    BLEDevice::init(BLE_HUB_NAME);
    BLEDevice::setMTU(517); // Wajib agar JSON ~280 byte tidak terpotong batas 20 byte default BLE
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new HubServerCallbacks());

    BLEService *pService = pServer->createService(BLE_SERVICE_UUID);
    pCharacteristic = pService->createCharacteristic(
                        BLE_CHAR_UUID,
                        BLECharacteristic::PROPERTY_READ   |
                        BLECharacteristic::PROPERTY_NOTIFY |
                        BLECharacteristic::PROPERTY_INDICATE
                      );
    pCharacteristic->addDescriptor(new BLE2902());
    pService->start();

    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(BLE_SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();
    Serial.println("OK!");
    #endif
}

/* ============================================================================
   LOOP UTAMA
   ============================================================================ */
void loop() {
    unsigned long now = millis();

    // 1. Cek apakah ada paket LoRa masuk
    int packetSize = LoRa.parsePacket();
    if (packetSize) {
        String incoming = "";
        while (LoRa.available()) {
            incoming += (char)LoRa.read();
        }
        incoming.trim();

        int rssi = LoRa.packetRssi();
        float snr = LoRa.packetSnr();
        long freqErr = LoRa.packetFrequencyError();

        VictimPacket pkt;
        if (parseLoRaPayload(incoming, pkt)) {
            if (!freqLocked) {
                freqLocked = true;
                Serial.printf("[LOCKED!] Frekuensi tepat ditemukan: %ld Hz | RSSI=%d dBm | SNR=%.1f dB | FreqErr=%ld Hz\n",
                              activeFreq, rssi, snr, freqErr);
            }
            pkt.rssi = rssi;
            pkt.snr  = snr;
            lastPkt  = pkt;
            lastRxTimeMs = now;

            if (pkt.pktType == 'S') {
                victimSubmerged = true;
                lastSubmergedRelayMs = now;
            } else if (pkt.pktType == 'U' || pkt.pktType == 'T') {
                victimSubmerged = false;
            }

            forwardToDashboard(lastPkt, false);
        } else {
            Serial.printf("[DEBUG RX @ %ld Hz] len=%d | RSSI=%d dBm | SNR=%.1f dB | FreqErr=%ld Hz | raw=%s\n",
                          activeFreq, packetSize, rssi, snr, freqErr, incoming.c_str());
        }
    }

    // Auto-kalibrasi: jika belum lock paket valid setelah 6 detik, geser ke frekuensi kandidat berikutnya
    if (!freqLocked && (now - lastCalStepMs >= 6000UL)) {
        lastCalStepMs = now;
        calIdx = (calIdx + 1) % CAL_COUNT;
        activeFreq = CAL_FREQS[calIdx];
        LoRa.setFrequency(activeFreq);
        Serial.printf("[CAL] Coba frekuensi %ld Hz (NoiseFloor=%d dBm)...\n", activeFreq, LoRa.rssi());
    }

    // 2. Watchdog Terendam: selama korban di bawah air (TX sedang sleep),
    //    kirim ulang posisi GPS terakhir setiap 3 detik agar alarm Dashboard tetap aktif
    if (victimSubmerged && lastPkt.valid && (now - lastSubmergedRelayMs >= 3000UL)) {
        lastSubmergedRelayMs = now;
        forwardToDashboard(lastPkt, true);
    }

    // 3. Handle Reconnect BLE Hub
    #if PAKAI_BLE_HUB
    if (!bleConnected && oldBleConnected) {
        delay(200);
        pServer->startAdvertising();
        oldBleConnected = bleConnected;
    }
    if (bleConnected && !oldBleConnected) {
        oldBleConnected = bleConnected;
    }
    #endif
}
