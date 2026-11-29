/* ============================================================================
   SMART LIFE VEST (DROWNT) — Firmware MAIN BOARD (TRANSMITTER / KORBAN)
   Edge AI (TinyML) + MAX30102 + Sensor Air + GPS + BLE + LoRa SX1278
   Kelompok 33 - Desain Proyek 2 (Teknik Komputer FTUI)
   Board: ESP32 Dev Module (WROOM-32 / ESP32 DevKit)

   TIDAK ADA PIEZO di main board. Semua fungsi akustik dimatikan lewat
   PAKAI_PINGER = 0 di bagian PENGATURAN. Kodenya tetap disimpan; ubah ke 1
   hanya kalau nanti driver transducer (TC4427) disambung ke GPIO 25 board ini.

   ISI KODE
     - Model Random Forest TinyML (n=10, depth=6, 4 fitur: SpO2, HR, Air Pinggang, Air Leher)
     - MAX30102: HR (32-bit Adaptive Peak Detector anti-overflow) dan SpO2
     - Sensor air pinggang dan leher, difilter median 5 sampel + EMA
     - GPS NEO-6M: posisi valid terakhir disimpan
     - BLE ke dashboard (UUID sama dengan Web Dashboard DROWNT)
     - LoRa SX1278 (433 MHz) ke unit rescuer (drownt_rescuer_rx_lora.ino)

   DUA MODE KERJA
     PERMUKAAN  Semua sistem aktif. LoRa kirim paket T tiap 5 detik (AMAN)
                atau tiap 2 detik (WASPADA/KRITIS).
     TERENDAM   Sensor leher basah terus 3 detik. Radio tidak tembus air,
                jadi LoRa di-sleep, iklan BLE berhenti, MAX30102 dimatikan.
                Sensor air tetap dibaca.
     Begitu leher MULAI basah, LoRa langsung mengirim paket S (posisi GPS
     terakhir) sebelum antena keburu tenggelam. Setelah leher kering 5 detik,
     semua sistem menyala lagi dan LoRa mengirim paket U (muncul).

   PIN (ESP32 Dev Module)
     MAX30102      SDA 21, SCL 22
     GPS NEO-6M    RX 16 (ke TX GPS), TX 17 (ke RX GPS)
     Sensor air    Pinggang 25, Leher 27
     LoRa SX1278   SCK 18, MISO 19, MOSI 23, NSS 33, RST 5, DIO0 4

   LIBRARY (Library Manager)
     - SparkFun MAX3010x Pulse and Proximity Sensor Library
     - TinyGPSPlus (by Mikal Hart)
     - LoRa (by Sandeep Mistry)
   ============================================================================ */

#include <Wire.h>
#include <SPI.h>
#include <LoRa.h>
#include "MAX30105.h"
#include <TinyGPSPlus.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <string.h>

/* ============================================================================
   PENGATURAN UTAMA
   ============================================================================ */
#define PAKAI_PINGER          0       // 0 = mati (tanpa piezo), 1 = aktif (TC4427 di GPIO 32)
#define PIN_PINGER            32      // Pin driver transducer jika PAKAI_PINGER = 1

#define DEVICE_ID             "VEST-01"
#define BLE_DEVICE_NAME       "LifeVest-01"
#define BLE_SERVICE_UUID      "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define BLE_CHAR_UUID         "beb5483e-36e1-4688-b7f5-ea07361b26a8"

// Pin I2C (MAX30102)
#define I2C_SDA_PIN           21
#define I2C_SCL_PIN           22

// Pin GPS NEO-6M (Serial2)
#define GPS_RX_PIN            16      // Ke TX modul GPS
#define GPS_TX_PIN            17      // Ke RX modul GPS
#define GPS_BAUD              9600

// Pin Sensor Air (ADC)
#define PIN_WATER_WAIST       25
#define PIN_WATER_NECK        27

// Pin LoRa SX1278 (VSPI ESP32)
#define LORA_SCK              18
#define LORA_MISO             19
#define LORA_MOSI             23
#define LORA_SS               33
#define LORA_RST              5
#define LORA_DIO0             4

// Parameter Radio LoRa (HARUS SAMA PERSIS dengan Receiver Hub!)
#define LORA_FREQ             433E6   // 433 MHz untuk SX1278 (ubah ke 915E6 / 920E6 jika pakai SX1276)
#define LORA_SYNC_WORD        0x33    // Sync word khusus Kelompok 33
#define LORA_SF               7       // Spreading Factor 7 (default stabil)
#define LORA_BW               125E3   // Bandwidth 125 kHz (default stabil)
#define LORA_CR               5       // Coding Rate 4/5 (default stabil)
#define LORA_TX_POWER         17      // dBm (PA_BOOST standar modul SX1278 biru)

// Parameter MAX30102
#define LED_POWER             0x3F
#define FINGER_MIN_IR         8000
#define FINGER_RELEASE_IR     3500

// Parameter Filter Sensor Air & State Machine Terendam
#define WATER_EMA_ALPHA       0.25f   // Koefisien EMA (0.1 - 0.5)
#define NECK_WET_THRESHOLD    30.0f   // >= 30% dianggap leher basah
#define NECK_DRY_THRESHOLD    15.0f   // <= 15% dianggap leher kering (hysteresis)
#define SUBMERGE_CONFIRM_MS   3000UL  // Leher basah terus 3 detik -> Mode TERENDAM
#define SURFACE_CONFIRM_MS    5000UL  // Leher kering terus 5 detik -> Mode PERMUKAAN

// Interval Kirim Telemetri
#define INTERVAL_BLE_SER_MS   500UL   // Serial & BLE setiap 0.5 detik (saat PERMUKAAN)
#define INTERVAL_LORA_AMAN_MS 5000UL  // LoRa setiap 5 detik (saat AMAN)
#define INTERVAL_LORA_ALRT_MS 2000UL  // LoRa setiap 2 detik (saat WASPADA / KRITIS)

/* ============================================================================
   MODEL TINYML RANDOM FOREST (disalin apa adanya dari kode lama)
   Auto-generated TinyML Random Forest Model (n=10, depth=6)
   Input:  input[0]=SpO2, input[1]=HR, input[2]=WaterWaist, input[3]=WaterNeck
   Output: output[0]=ProbAman, output[1]=ProbWaspada, output[2]=ProbKritis
   ============================================================================ */
static inline void set_vec3(double *arr, double a, double b, double c) {
    arr[0] = a;
    arr[1] = b;
    arr[2] = c;
}
void add_vectors(double *v1, double *v2, int size, double *result) {
    for(int i = 0; i < size; ++i)
        result[i] = v1[i] + v2[i];
}
void mul_vector_number(double *v1, double num, int size, double *result) {
    for(int i = 0; i < size; ++i)
        result[i] = v1[i] * num;
}
void predict_drownt(double * input, double * output) {
    double var0[3];
    double var1[3];
    double var2[3];
    double var3[3];
    double var4[3];
    double var5[3];
    double var6[3];
    double var7[3];
    double var8[3];
    double var9[3];
    double var10[3];
    if (input[3] <= 16.912599563598633) {
        if (input[0] <= 96.21861267089844) {
            if (input[0] <= 87.0) {
                set_vec3(var10, 0.0, 0.0, 1.0);
            } else {
                if (input[0] <= 95.11266326904297) {
                    if (input[2] <= 19.601022243499756) {
                        set_vec3(var10, 1.0, 0.0, 0.0);
                    } else {
                        set_vec3(var10, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[2] <= 24.879436492919922) {
                        set_vec3(var10, 1.0, 0.0, 0.0);
                    } else {
                        set_vec3(var10, 0.0, 1.0, 0.0);
                    }
                }
            }
        } else {
            if (input[0] <= 98.00188827514648) {
                if (input[2] <= 27.502238750457764) {
                    set_vec3(var10, 1.0, 0.0, 0.0);
                } else {
                    set_vec3(var10, 0.0, 1.0, 0.0);
                }
            } else {
                set_vec3(var10, 1.0, 0.0, 0.0);
            }
        }
    } else {
        if (input[0] <= 93.27442932128906) {
            if (input[3] <= 22.580631256103516) {
                if (input[3] <= 22.473576545715332) {
                    if (input[3] <= 18.08793830871582) {
                        if (input[2] <= 72.53097534179688) {
                            set_vec3(var10, 0.0, 0.6666666666666666, 0.3333333333333333);
                        } else {
                            set_vec3(var10, 0.0, 0.0, 1.0);
                        }
                    } else {
                        set_vec3(var10, 0.0, 0.0, 1.0);
                    }
                } else {
                    set_vec3(var10, 0.0, 1.0, 0.0);
                }
            } else {
                set_vec3(var10, 0.0, 0.0, 1.0);
            }
        } else {
            set_vec3(var10, 0.0, 1.0, 0.0);
        }
    }
    double var11[3];
    if (input[2] <= 22.15372085571289) {
        if (input[3] <= 32.90376853942871) {
            set_vec3(var11, 1.0, 0.0, 0.0);
        } else {
            set_vec3(var11, 0.0, 0.0, 1.0);
        }
    } else {
        if (input[0] <= 88.97673416137695) {
            set_vec3(var11, 0.0, 0.0, 1.0);
        } else {
            if (input[3] <= 30.841583251953125) {
                set_vec3(var11, 0.0, 1.0, 0.0);
            } else {
                set_vec3(var11, 0.0, 0.0, 1.0);
            }
        }
    }
    add_vectors(var10, var11, 3, var9);
    double var12[3];
    if (input[2] <= 17.524185180664062) {
        if (input[3] <= 34.53039360046387) {
            set_vec3(var12, 1.0, 0.0, 0.0);
        } else {
            set_vec3(var12, 0.0, 0.0, 1.0);
        }
    } else {
        if (input[3] <= 16.03221607208252) {
            if (input[3] <= 6.479576349258423) {
                if (input[0] <= 85.88521194458008) {
                    set_vec3(var12, 0.0, 0.0, 1.0);
                } else {
                    set_vec3(var12, 0.0, 1.0, 0.0);
                }
            } else {
                if (input[1] <= 130.46627807617188) {
                    if (input[0] <= 87.0) {
                        set_vec3(var12, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var12, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[0] <= 87.07321166992188) {
                        set_vec3(var12, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var12, 0.0, 1.0, 0.0);
                    }
                }
            }
        } else {
            if (input[3] <= 17.98166847229004) {
                if (input[2] <= 70.91705703735352) {
                    set_vec3(var12, 0.0, 1.0, 0.0);
                } else {
                    if (input[1] <= 151.16582489013672) {
                        if (input[0] <= 88.50648880004883) {
                            set_vec3(var12, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var12, 0.0, 1.0, 0.0);
                        }
                    } else {
                        set_vec3(var12, 0.0, 1.0, 0.0);
                    }
                }
            } else {
                if (input[0] <= 93.39421844482422) {
                    if (input[3] <= 22.580631256103516) {
                        if (input[1] <= 100.38983154296875) {
                            set_vec3(var12, 0.0, 1.0, 0.0);
                        } else {
                            set_vec3(var12, 0.0, 0.019230769230769232, 0.9807692307692307);
                        }
                    } else {
                        set_vec3(var12, 0.0, 0.0, 1.0);
                    }
                } else {
                    set_vec3(var12, 0.0, 1.0, 0.0);
                }
            }
        }
    }
    add_vectors(var9, var12, 3, var8);
    double var13[3];
    if (input[2] <= 22.15372085571289) {
        if (input[0] <= 93.68829345703125) {
            set_vec3(var13, 0.0, 0.0, 1.0);
        } else {
            set_vec3(var13, 1.0, 0.0, 0.0);
        }
    } else {
        if (input[1] <= 82.42146301269531) {
            set_vec3(var13, 0.0, 0.0, 1.0);
        } else {
            if (input[3] <= 16.034945487976074) {
                if (input[0] <= 87.0) {
                    set_vec3(var13, 0.0, 0.0, 1.0);
                } else {
                    set_vec3(var13, 0.0, 1.0, 0.0);
                }
            } else {
                if (input[0] <= 93.39421844482422) {
                    if (input[3] <= 18.041781425476074) {
                        if (input[0] <= 87.14458465576172) {
                            set_vec3(var13, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var13, 0.0, 1.0, 0.0);
                        }
                    } else {
                        if (input[1] <= 96.99796295166016) {
                            set_vec3(var13, 0.0, 0.2, 0.8);
                        } else {
                            set_vec3(var13, 0.0, 0.0, 1.0);
                        }
                    }
                } else {
                    set_vec3(var13, 0.0, 1.0, 0.0);
                }
            }
        }
    }
    add_vectors(var8, var13, 3, var7);
    double var14[3];
    if (input[3] <= 15.099550247192383) {
        if (input[2] <= 22.157761573791504) {
            set_vec3(var14, 1.0, 0.0, 0.0);
        } else {
            if (input[1] <= 135.52609252929688) {
                if (input[2] <= 81.87349700927734) {
                    if (input[0] <= 86.6869125366211) {
                        set_vec3(var14, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var14, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[0] <= 87.0) {
                        set_vec3(var14, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var14, 0.0, 1.0, 0.0);
                    }
                }
            } else {
                if (input[3] <= 6.361717700958252) {
                    if (input[0] <= 84.9917106628418) {
                        set_vec3(var14, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var14, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[1] <= 155.33686065673828) {
                        if (input[3] <= 7.322883367538452) {
                            set_vec3(var14, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var14, 0.0, 0.5189873417721519, 0.4810126582278481);
                        }
                    } else {
                        if (input[1] <= 158.06736755371094) {
                            set_vec3(var14, 0.0, 0.2, 0.8);
                        } else {
                            set_vec3(var14, 0.0, 0.0, 1.0);
                        }
                    }
                }
            }
        }
    } else {
        if (input[0] <= 93.27442932128906) {
            if (input[3] <= 18.93958568572998) {
                if (input[2] <= 62.07185745239258) {
                    set_vec3(var14, 0.0, 1.0, 0.0);
                } else {
                    if (input[0] <= 87.51628112792969) {
                        set_vec3(var14, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var14, 0.0, 1.0, 0.0);
                    }
                }
            } else {
                if (input[3] <= 22.70266056060791) {
                    if (input[2] <= 65.60127639770508) {
                        set_vec3(var14, 0.0, 1.0, 0.0);
                    } else {
                        set_vec3(var14, 0.0, 0.0, 1.0);
                    }
                } else {
                    set_vec3(var14, 0.0, 0.0, 1.0);
                }
            }
        } else {
            set_vec3(var14, 0.0, 1.0, 0.0);
        }
    }
    add_vectors(var7, var14, 3, var6);
    double var15[3];
    if (input[2] <= 17.524185180664062) {
        if (input[0] <= 93.68829345703125) {
            set_vec3(var15, 0.0, 0.0, 1.0);
        } else {
            set_vec3(var15, 1.0, 0.0, 0.0);
        }
    } else {
        if (input[0] <= 88.99232864379883) {
            set_vec3(var15, 0.0, 0.0, 1.0);
        } else {
            if (input[3] <= 31.574199676513672) {
                set_vec3(var15, 0.0, 1.0, 0.0);
            } else {
                set_vec3(var15, 0.0, 0.0, 1.0);
            }
        }
    }
    add_vectors(var6, var15, 3, var5);
    double var16[3];
    if (input[0] <= 90.29013442993164) {
        if (input[0] <= 88.99232864379883) {
            set_vec3(var16, 0.0, 0.0, 1.0);
        } else {
            if (input[3] <= 30.2672700881958) {
                set_vec3(var16, 0.0, 1.0, 0.0);
            } else {
                set_vec3(var16, 0.0, 0.0, 1.0);
            }
        }
    } else {
        if (input[2] <= 22.15372085571289) {
            if (input[3] <= 40.43387031555176) {
                set_vec3(var16, 1.0, 0.0, 0.0);
            } else {
                set_vec3(var16, 0.0, 0.0, 1.0);
            }
        } else {
            if (input[3] <= 31.789849281311035) {
                set_vec3(var16, 0.0, 1.0, 0.0);
            } else {
                set_vec3(var16, 0.0, 0.0, 1.0);
            }
        }
    }
    add_vectors(var5, var16, 3, var4);
    double var17[3];
    if (input[0] <= 90.6403923034668) {
        if (input[3] <= 9.415399551391602) {
            if (input[0] <= 87.0) {
                set_vec3(var17, 0.0, 0.0, 1.0);
            } else {
                set_vec3(var17, 0.0, 1.0, 0.0);
            }
        } else {
            if (input[2] <= 61.623783111572266) {
                if (input[2] <= 60.9774112701416) {
                    if (input[3] <= 31.647231101989746) {
                        if (input[1] <= 111.3760986328125) {
                            set_vec3(var17, 0.0, 1.0, 0.0);
                        } else {
                            set_vec3(var17, 0.0, 0.0, 1.0);
                        }
                    } else {
                        set_vec3(var17, 0.0, 0.0, 1.0);
                    }
                } else {
                    set_vec3(var17, 0.0, 1.0, 0.0);
                }
            } else {
                if (input[0] <= 89.41382217407227) {
                    set_vec3(var17, 0.0, 0.0, 1.0);
                } else {
                    if (input[3] <= 40.624691009521484) {
                        set_vec3(var17, 0.0, 1.0, 0.0);
                    } else {
                        set_vec3(var17, 0.0, 0.0, 1.0);
                    }
                }
            }
        }
    } else {
        if (input[0] <= 96.17595672607422) {
            if (input[3] <= 37.8552885055542) {
                if (input[2] <= 20.047212600708008) {
                    set_vec3(var17, 1.0, 0.0, 0.0);
                } else {
                    set_vec3(var17, 0.0, 1.0, 0.0);
                }
            } else {
                set_vec3(var17, 0.0, 0.0, 1.0);
            }
        } else {
            if (input[2] <= 26.221489906311035) {
                set_vec3(var17, 1.0, 0.0, 0.0);
            } else {
                set_vec3(var17, 0.0, 1.0, 0.0);
            }
        }
    }
    add_vectors(var4, var17, 3, var3);
    double var18[3];
    if (input[0] <= 89.91395950317383) {
        if (input[2] <= 71.30355834960938) {
            if (input[3] <= 14.253886699676514) {
                if (input[1] <= 119.79433822631836) {
                    if (input[3] <= 5.939317464828491) {
                        if (input[2] <= 68.88050079345703) {
                            set_vec3(var18, 0.0, 1.0, 0.0);
                        } else {
                            set_vec3(var18, 0.0, 0.0, 1.0);
                        }
                    } else {
                        set_vec3(var18, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[0] <= 85.92390823364258) {
                        set_vec3(var18, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var18, 0.0, 1.0, 0.0);
                    }
                }
            } else {
                if (input[3] <= 23.4641752243042) {
                    if (input[3] <= 20.97260284423828) {
                        set_vec3(var18, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var18, 0.0, 1.0, 0.0);
                    }
                } else {
                    set_vec3(var18, 0.0, 0.0, 1.0);
                }
            }
        } else {
            if (input[3] <= 11.520169734954834) {
                if (input[1] <= 130.6210479736328) {
                    if (input[3] <= 10.588211059570312) {
                        if (input[0] <= 87.0) {
                            set_vec3(var18, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var18, 0.0, 1.0, 0.0);
                        }
                    } else {
                        set_vec3(var18, 0.0, 1.0, 0.0);
                    }
                } else {
                    if (input[2] <= 83.05875396728516) {
                        if (input[0] <= 86.66640853881836) {
                            set_vec3(var18, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var18, 0.0, 1.0, 0.0);
                        }
                    } else {
                        set_vec3(var18, 0.0, 0.0, 1.0);
                    }
                }
            } else {
                set_vec3(var18, 0.0, 0.0, 1.0);
            }
        }
    } else {
        if (input[2] <= 22.15372085571289) {
            if (input[3] <= 38.55550956726074) {
                set_vec3(var18, 1.0, 0.0, 0.0);
            } else {
                set_vec3(var18, 0.0, 0.0, 1.0);
            }
        } else {
            if (input[3] <= 32.269317626953125) {
                set_vec3(var18, 0.0, 1.0, 0.0);
            } else {
                set_vec3(var18, 0.0, 0.0, 1.0);
            }
        }
    }
    add_vectors(var3, var18, 3, var2);
    double var19[3];
    if (input[3] <= 15.375060081481934) {
        if (input[1] <= 93.85237503051758) {
            if (input[2] <= 26.769408226013184) {
                set_vec3(var19, 1.0, 0.0, 0.0);
            } else {
                if (input[0] <= 86.98477554321289) {
                    set_vec3(var19, 0.0, 0.0, 1.0);
                } else {
                    set_vec3(var19, 0.0, 1.0, 0.0);
                }
            }
        } else {
            if (input[2] <= 18.768545627593994) {
                set_vec3(var19, 1.0, 0.0, 0.0);
            } else {
                if (input[1] <= 135.444091796875) {
                    if (input[3] <= 8.787459373474121) {
                        if (input[0] <= 87.0) {
                            set_vec3(var19, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var19, 0.0, 1.0, 0.0);
                        }
                    } else {
                        if (input[3] <= 8.873868942260742) {
                            set_vec3(var19, 0.0, 0.0, 1.0);
                        } else {
                            set_vec3(var19, 0.0, 0.8643410852713178, 0.13565891472868216);
                        }
                    }
                } else {
                    if (input[0] <= 87.0) {
                        set_vec3(var19, 0.0, 0.0, 1.0);
                    } else {
                        set_vec3(var19, 0.0, 1.0, 0.0);
                    }
                }
            }
        }
    } else {
        if (input[3] <= 18.939433097839355) {
            if (input[0] <= 87.14458465576172) {
                set_vec3(var19, 0.0, 0.0, 1.0);
            } else {
                set_vec3(var19, 0.0, 1.0, 0.0);
            }
        } else {
            if (input[0] <= 93.46842193603516) {
                if (input[0] <= 88.99232864379883) {
                    set_vec3(var19, 0.0, 0.0, 1.0);
                } else {
                    if (input[0] <= 89.01523971557617) {
                        set_vec3(var19, 0.0, 1.0, 0.0);
                    } else {
                        set_vec3(var19, 0.0, 0.0, 1.0);
                    }
                }
            } else {
                set_vec3(var19, 0.0, 1.0, 0.0);
            }
        }
    }
    add_vectors(var2, var19, 3, var1);
    mul_vector_number(var1, 0.1, 3, var0);
    output[0] = var0[0]; output[1] = var0[1]; output[2] = var0[2];
}

/* ============================================================================
   OBJEK PERIFERAL & VARIABEL GLOBAL
   ============================================================================ */
MAX30105 particleSensor;
TinyGPSPlus gps;
HardwareSerial SerialGPS(2);

BLEServer* pServer = NULL;
BLECharacteristic* pCharacteristic = NULL;
bool deviceConnected = false;
bool oldDeviceConnected = false;
bool bleAdvertisingActive = false;

bool max30102Ready = false;
bool loraReady = false;

class LifeVestServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
        deviceConnected = true;
        Serial.println("[BLE] Client Dashboard Terhubung!");
    }
    void onDisconnect(BLEServer* pServer) {
        deviceConnected = false;
        Serial.println("[BLE] Client Terputus.");
    }
};

// State Mode Kerja
enum OperatingMode { MODE_PERMUKAAN, MODE_TERENDAM };
OperatingMode currentMode = MODE_PERMUKAAN;

unsigned long neckWetStartMs = 0;
unsigned long neckDryStartMs = 0;
bool sentSubmergeAlert = false;

// Sensor Vital & Air
float currentBPM = 0.0f;
float currentSpO2 = 0.0f;
bool fingerDetected = false;
uint32_t beatCount = 0;

// Filter Median 5 + EMA untuk Sensor Air
int waistSamples[5] = {0, 0, 0, 0, 0};
int neckSamples[5]  = {0, 0, 0, 0, 0};
int waterSampleIdx  = 0;
bool waterFilterInit = false;
float pctWaterWaist = 0.0f;
float pctWaterNeck  = 0.0f;

// GPS Valid Terakhir (Default: Danau Kenanga UI Depok sebelum lock satelit)
double lastValidLat = -6.362700;
double lastValidLng = 106.827200;
int lastValidSat    = 0;
bool hasGpsFix      = false;

// Hasil Inferensi TinyML
double mlInput[4];
double mlProb[3]    = {1.0, 0.0, 0.0};
int predictedClass  = 0;       // 0=AMAN, 1=WASPADA, 2=KRITIS
int riskScore       = 0;       // 0-100
const char* statusStr = "AMAN";

// Penjadwalan
uint32_t packetSeq = 0;
unsigned long lastTelemetryMs = 0;
unsigned long lastLoRaTxMs    = 0;

/* ============================================================================
   DETEKTOR DENYUT NADI 32-BIT ADAPTIF (ANTI-OVERFLOW ESP32 & MAX30102)
   ============================================================================ */
float irDC = 0.0f;
float irAC = 0.0f;
float irAC_prev = 0.0f;
bool isRising = false;
unsigned long lastBeatMs = 0;
float bpmHistory[4] = {0, 0, 0, 0};
int bpmHistIdx = 0;

bool detectHeartBeat(long sample) {
    if (sample < FINGER_MIN_IR) {
        irDC = 0.0f;
        irAC = 0.0f;
        return false;
    }
    if (irDC == 0.0f) {
        irDC = (float)sample;
        return false;
    }
    irDC = (irDC * 0.95f) + ((float)sample * 0.05f);
    float rawAC = (float)sample - irDC;

    irAC_prev = irAC;
    irAC = (irAC * 0.70f) + (rawAC * 0.30f);

    bool beatDetected = false;
    float minPeak = max(20.0f, irDC * 0.0008f);
    if (irAC > minPeak && irAC < irAC_prev && isRising) {
        unsigned long now = millis();
        unsigned long delta = now - lastBeatMs;
        if (delta >= 300 && delta <= 1500) {
            float instantBPM = 60000.0f / (float)delta;
            bpmHistory[bpmHistIdx] = instantBPM;
            bpmHistIdx = (bpmHistIdx + 1) % 4;
            float sum = 0.0f;
            int count = 0;
            for (int i = 0; i < 4; i++) {
                if (bpmHistory[i] > 30.0f) {
                    sum += bpmHistory[i];
                    count++;
                }
            }
            if (count > 0) currentBPM = sum / count;
            beatCount++;
            lastBeatMs = now;
            beatDetected = true;
        } else if (delta > 1500) {
            lastBeatMs = now;
        }
        isRising = false;
    } else if (irAC > irAC_prev) {
        isRising = true;
    }
    return beatDetected;
}

/* ============================================================================
   FILTER MEDIAN 5 SAMPEL + EMA UNTUK SENSOR AIR
   ============================================================================ */
int median5(int arr[5]) {
    int tmp[5];
    for (int i = 0; i < 5; i++) tmp[i] = arr[i];
    // Insertion sort sederhana untuk 5 elemen
    for (int i = 1; i < 5; i++) {
        int key = tmp[i];
        int j = i - 1;
        while (j >= 0 && tmp[j] > key) {
            tmp[j + 1] = tmp[j];
            j--;
        }
        tmp[j + 1] = key;
    }
    return tmp[2];
}

void updateWaterSensors() {
    int rawWaist = analogRead(PIN_WATER_WAIST);
    int rawNeck  = analogRead(PIN_WATER_NECK);

    if (!waterFilterInit) {
        for (int i = 0; i < 5; i++) {
            waistSamples[i] = rawWaist;
            neckSamples[i]  = rawNeck;
        }
        pctWaterWaist = constrain((rawWaist / 4095.0f) * 100.0f, 0.0f, 100.0f);
        pctWaterNeck  = constrain((rawNeck  / 4095.0f) * 100.0f, 0.0f, 100.0f);
        waterFilterInit = true;
        return;
    }

    waistSamples[waterSampleIdx] = rawWaist;
    neckSamples[waterSampleIdx]  = rawNeck;
    waterSampleIdx = (waterSampleIdx + 1) % 5;

    float medWaistPct = constrain((median5(waistSamples) / 4095.0f) * 100.0f, 0.0f, 100.0f);
    float medNeckPct  = constrain((median5(neckSamples)  / 4095.0f) * 100.0f, 0.0f, 100.0f);

    pctWaterWaist = (WATER_EMA_ALPHA * medWaistPct) + ((1.0f - WATER_EMA_ALPHA) * pctWaterWaist);
    pctWaterNeck  = (WATER_EMA_ALPHA * medNeckPct)  + ((1.0f - WATER_EMA_ALPHA) * pctWaterNeck);
}

/* ============================================================================
   FUNGSI PINGER AKUSTIK (NONAKTIF JIKA PAKAI_PINGER = 0)
   ============================================================================ */
#if PAKAI_PINGER
unsigned long lastPingMs = 0;
void pingerInit() {
    pinMode(PIN_PINGER, OUTPUT);
    digitalWrite(PIN_PINGER, LOW);
}
void pingerUpdate() {
    if (currentMode == MODE_TERENDAM && millis() - lastPingMs >= 2000UL) {
        lastPingMs = millis();
        // Contoh burst 40 kHz pendek (sesuaikan dengan resonansi transducer)
        tone(PIN_PINGER, 40000, 10);
    }
}
#endif

/* ============================================================================
   INFERENSI TINYML & FAIL-SAFE
   ============================================================================ */
void runInference() {
    double effectiveSpO2 = (currentSpO2 > 50.0f) ? (double)currentSpO2 : 98.0;
    double effectiveHR   = (currentBPM  > 30.0f) ? (double)currentBPM  : 75.0;

    mlInput[0] = effectiveSpO2;
    mlInput[1] = effectiveHR;
    mlInput[2] = (double)pctWaterWaist;
    mlInput[3] = (double)pctWaterNeck;

    predict_drownt(mlInput, mlProb);

    if (mlProb[2] >= mlProb[1] && mlProb[2] >= mlProb[0]) {
        predictedClass = 2;
    } else if (mlProb[1] >= mlProb[0]) {
        predictedClass = 1;
    } else {
        predictedClass = 0;
    }

    // Fail-safe medis: leher basah >= 30% atau mode terendam wajib KRITIS
    if (pctWaterNeck >= NECK_WET_THRESHOLD || currentMode == MODE_TERENDAM) {
        predictedClass = 2;
        mlProb[0] = 0.01;
        mlProb[1] = 0.01;
        mlProb[2] = 0.98;
    }

    riskScore = constrain((int)((mlProb[1] * 40.0) + (mlProb[2] * 100.0)), 0, 100);
    statusStr = (predictedClass == 2) ? "KRITIS" : (predictedClass == 1 ? "WASPADA" : "AMAN");
}

/* ============================================================================
   PENGIRIMAN PAKET LORA (FORMAT COMPACT CSV)
   T = Telemetri normal di permukaan
   S = Submerging (leher mulai basah -> kirim posisi GPS terakhir sebelum tenggelam)
   U = Surfaced / Muncul kembali setelah leher kering 5 detik
   ============================================================================ */
void kirimLoRa(char pktType) {
    if (!loraReady) return;

    // Pastikan radio aktif (idle) sebelum transmit
    LoRa.idle();

    char payload[160];
    snprintf(payload, sizeof(payload),
        "%c,%s,%lu,%s,%d,%.1f,%.1f,%.1f,%.1f,%.6f,%.6f,%d,%.2f,%.2f,%.2f",
        pktType, DEVICE_ID, packetSeq, statusStr, riskScore,
        currentSpO2, currentBPM, pctWaterWaist, pctWaterNeck,
        lastValidLat, lastValidLng, lastValidSat,
        mlProb[0], mlProb[1], mlProb[2]
    );

    LoRa.beginPacket();
    LoRa.print(payload);
    int txOk = LoRa.endPacket();

    lastLoRaTxMs = millis();
    Serial.printf("[LoRa TX %c | ok=%d] %s\n", pktType, txOk, payload);
}

/* ============================================================================
   TRANSISI MODE: PERMUKAAN <-> TERENDAM
   ============================================================================ */
void masukModeTerendam() {
    currentMode = MODE_TERENDAM;
    Serial.println("[MODE] >>> MASUK MODE TERENDAM (LoRa & BLE tetap aktif kirim darurat tiap 2 detik)");
}

void masukModePermukaan() {
    currentMode = MODE_PERMUKAAN;
    sentSubmergeAlert = false;
    Serial.println("[MODE] <<< KEMBALI KE PERMUKAAN");

    if (loraReady) {
        packetSeq++;
        runInference();
        kirimLoRa('U'); // Paket U: korban kembali muncul di permukaan
    }
}

/* ============================================================================
   SETUP
   ============================================================================ */
void setup() {
    Serial.begin(115200);
    delay(500);

    Serial.println("\n========================================================");
    Serial.println("  SMART LIFE VEST (DROWNT) - MAIN BOARD (TX + LoRa)     ");
    Serial.println("  Kelompok 33 - Desain Proyek 2 (Teknik Komputer FTUI)  ");
    Serial.println("========================================================");

    // 1. Sensor Air (INPUT_PULLDOWN agar tidak noise saat sensor belum terpasang)
    pinMode(PIN_WATER_WAIST, INPUT_PULLDOWN);
    pinMode(PIN_WATER_NECK, INPUT_PULLDOWN);

    // 2. Pinger (jika aktif)
    #if PAKAI_PINGER
    pingerInit();
    #endif

    // 3. MAX30102 (I2C)
    Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
    Wire.setClock(100000);
    Serial.print("[INIT] MAX30102... ");
    if (!particleSensor.begin(Wire, I2C_SPEED_STANDARD)) {
        Serial.println("GAGAL! Cek kabel SDA=21, SCL=22.");
        max30102Ready = false;
    } else {
        Serial.println("OK!");
        particleSensor.setup(LED_POWER, 1, 2, 100, 411, 4096);
        particleSensor.setPulseAmplitudeRed(LED_POWER);
        particleSensor.setPulseAmplitudeIR(LED_POWER);
        particleSensor.setPulseAmplitudeGreen(0);
        max30102Ready = true;
    }

    // 4. GPS NEO-6M (Serial2)
    Serial.printf("[INIT] GPS NEO-6M (RX=%d, TX=%d)... OK!\n", GPS_RX_PIN, GPS_TX_PIN);
    SerialGPS.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

    // 5. LoRa SX1278 (SPI)
    Serial.printf("[INIT] LoRa SX1278 @ %.0f MHz... ", LORA_FREQ / 1E6);
    SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
    LoRa.setSPI(SPI);
    LoRa.setSPIFrequency(1E6); // 1 MHz SPI agar anti korup di kabel jumper breadboard
    LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
    if (!LoRa.begin(LORA_FREQ)) {
        Serial.println("GAGAL! Cek kabel SPI LoRa (SCK=18, MISO=19, MOSI=23, NSS=33, RST=5, DIO0=4).");
        loraReady = false;
    } else {
        LoRa.setSyncWord(LORA_SYNC_WORD);
        LoRa.setSpreadingFactor(LORA_SF);
        LoRa.setSignalBandwidth(LORA_BW);
        LoRa.setCodingRate4(LORA_CR);
        LoRa.setTxPower(LORA_TX_POWER);
        LoRa.enableCrc();
        loraReady = true;
        Serial.println("OK!");
    }

    // 6. BLE Server untuk Dashboard
    Serial.printf("[INIT] BLE Server '%s'... ", BLE_DEVICE_NAME);
    BLEDevice::init(BLE_DEVICE_NAME);
    BLEDevice::setMTU(517); // Wajib agar JSON ~280 byte tidak terpotong batas 20 byte default BLE
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new LifeVestServerCallbacks());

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
    bleAdvertisingActive = true;
    Serial.println("OK!");
}

/* ============================================================================
   LOOP UTAMA
   ============================================================================ */
void loop() {
    unsigned long now = millis();

    // 1. Selalu baca sensor air (Median 5 + EMA) di kedua mode
    updateWaterSensors();

    // 2. Evaluasi State Machine PERMUKAAN <-> TERENDAM
    if (currentMode == MODE_PERMUKAAN) {
        if (pctWaterNeck >= NECK_WET_THRESHOLD) {
            if (neckWetStartMs == 0) {
                neckWetStartMs = now;
            }
            // Begitu leher MULAI basah, langsung kirim paket S (posisi GPS terakhir) sebelum tenggelam!
            if (!sentSubmergeAlert) {
                sentSubmergeAlert = true;
                packetSeq++;
                runInference();
                kirimLoRa('S');
            }
            // Jika basah terus >= 3 detik -> masuk mode TERENDAM
            if (now - neckWetStartMs >= SUBMERGE_CONFIRM_MS) {
                neckDryStartMs = 0;
                masukModeTerendam();
            }
        } else {
            neckWetStartMs = 0;
            if (pctWaterNeck <= NECK_DRY_THRESHOLD) {
                sentSubmergeAlert = false;
            }
        }
    } else {
        // Sedang di MODE_TERENDAM
        #if PAKAI_PINGER
        pingerUpdate();
        #endif

        if (pctWaterNeck <= NECK_DRY_THRESHOLD) {
            if (neckDryStartMs == 0) {
                neckDryStartMs = now;
            }
            // Jika leher kering terus >= 5 detik -> kembali ke PERMUKAAN & kirim paket U
            if (now - neckDryStartMs >= SURFACE_CONFIRM_MS) {
                neckWetStartMs = 0;
                masukModePermukaan();
            }
        } else {
            neckDryStartMs = 0;
        }
    }

    // 3. MODE PERMUKAAN: Baca GPS NEO-6M dan simpan koordinat valid terakhir
    while (SerialGPS.available() > 0) {
        if (gps.encode(SerialGPS.read())) {
            if (gps.location.isValid()) {
                lastValidLat = gps.location.lat();
                lastValidLng = gps.location.lng();
                hasGpsFix = true;
            }
            if (gps.satellites.isValid()) {
                lastValidSat = gps.satellites.value();
            }
        }
    }

    // 4. MODE PERMUKAAN: Baca Sensor MAX30102
    if (max30102Ready) {
        long irValue  = particleSensor.getIR();
        long redValue = particleSensor.getRed();

        if (irValue > FINGER_MIN_IR) {
            fingerDetected = true;
            detectHeartBeat(irValue);

            if (irValue > 1000 && redValue > 1000) {
                double ratio = (double)redValue / (double)irValue;
                double spo2Est = constrain(104.0 - (17.0 * ratio), 70.0, 100.0);
                currentSpO2 = (currentSpO2 == 0.0f) ? (float)spo2Est : (currentSpO2 * 0.85f) + ((float)spo2Est * 0.15f);
            }
        } else if (irValue < FINGER_RELEASE_IR) {
            fingerDetected = false;
            currentBPM = 0.0f;
            currentSpO2 = 0.0f;
            beatCount = 0;
            irDC = 0.0f;
            irAC = 0.0f;
        }
    }

    // 5. Inferensi TinyML + Telemetri Serial & BLE setiap 500 ms
    if (now - lastTelemetryMs >= INTERVAL_BLE_SER_MS) {
        lastTelemetryMs = now;
        packetSeq++;
        runInference();

        char jsonBuffer[320];
        snprintf(jsonBuffer, sizeof(jsonBuffer),
            "{\"id\":\"%s\",\"seq\":%lu,\"mode\":\"%s\",\"status\":\"%s\",\"risk\":%d,"
            "\"spo2\":%.1f,\"hr\":%.1f,\"waistWater\":%.1f,\"neckWater\":%.1f,"
            "\"lat\":%.6f,\"lng\":%.6f,\"sat\":%d,"
            "\"probAman\":%.2f,\"probWaspada\":%.2f,\"probKritis\":%.2f,\"submerged\":%s}",
            DEVICE_ID, packetSeq,
            (currentMode == MODE_TERENDAM) ? "TERENDAM" : "PERMUKAAN",
            statusStr, riskScore,
            currentSpO2, currentBPM, pctWaterWaist, pctWaterNeck,
            lastValidLat, lastValidLng, lastValidSat,
            mlProb[0], mlProb[1], mlProb[2],
            (currentMode == MODE_TERENDAM) ? "true" : "false"
        );

        Serial.println(jsonBuffer);

        if (deviceConnected) {
            pCharacteristic->setValue(jsonBuffer);
            pCharacteristic->notify();
        }

        // 6. Kirim LoRa terus sesuai interval status (5s AMAN, 2s WASPADA/KRITIS/TERENDAM)
        unsigned long loraInterval = (predictedClass == 0) ? INTERVAL_LORA_AMAN_MS : INTERVAL_LORA_ALRT_MS;
        if (now - lastLoRaTxMs >= loraInterval) {
            kirimLoRa((currentMode == MODE_TERENDAM) ? 'S' : 'T');
        }
    }

    // 7. Handle Reconnect BLE
    if (!deviceConnected && oldDeviceConnected) {
        delay(200);
        pServer->startAdvertising();
        bleAdvertisingActive = true;
        oldDeviceConnected = deviceConnected;
    }
    if (deviceConnected && !oldDeviceConnected) {
        oldDeviceConnected = deviceConnected;
    }
}
