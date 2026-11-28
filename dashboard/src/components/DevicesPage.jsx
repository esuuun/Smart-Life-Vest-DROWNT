import React from 'react';
import { motion } from 'motion/react';
import {
  Cpu,
  Activity,
  Droplets,
  Navigation,
  Bluetooth,
  Zap,
  Server
} from 'lucide-react';
import { CARD_STAGGER, SPRING_SNAPPY } from '../motionPresets';

export default function DevicesPage({ telemetry, connectionState }) {
  const isConnected = connectionState?.connected;
  const isBle = connectionState?.ble;

  const devicesList = [
    {
      id: 'mcu',
      name: 'ESP32 Dev Module (WROOM-32)',
      role: 'Main controller & on-device TinyML inference',
      icon: Cpu,
      status: isConnected ? 'Active' : 'Standby',
      isOnline: isConnected,
      specs: [
        { label: 'Core Architecture', val: 'Xtensa Dual-Core 32-bit @ 240 MHz' },
        { label: 'SRAM / Flash', val: '520 KB SRAM / 4 MB SPI Flash' },
        { label: 'RTOS', val: 'FreeRTOS Preemptive Multitasking' },
        { label: 'ML Model', val: 'Random Forest 10 Trees (C-Transpiled)' },
      ],
    },
    {
      id: 'max30102',
      name: 'MAX30102 Pulse Oximeter',
      role: 'Optical SpO₂ & heart rate sensor on collar',
      icon: Activity,
      status: telemetry?.spo2 > 0 ? 'Reading signal' : isConnected ? 'Awaiting skin contact' : 'Standby',
      isOnline: isConnected,
      specs: [
        { label: 'I2C Interface', val: '100 kHz (SDA: GPIO 21, SCL: GPIO 22)' },
        { label: 'Live Reading', val: `${telemetry?.spo2 > 0 ? `${telemetry.spo2}% SpO₂` : 'Waiting'} | ${telemetry?.heartRate > 0 ? `${telemetry.heartRate} BPM` : 'Waiting'}` },
        { label: 'LED Drive Current', val: '0x3F (~12.5 mA Red & IR)' },
        { label: 'Sampling Rate', val: '100 Hz Raw Optical' },
      ],
    },
    {
      id: 'water',
      name: 'Dual Water Sensors (Waist & Neck)',
      role: 'Water entry detection & drowning fail-safe',
      icon: Droplets,
      status: telemetry?.neckWater >= 30 ? 'Neck submerged' : telemetry?.waistWater > 30 ? 'In water' : 'Dry',
      isOnline: isConnected,
      specs: [
        { label: 'Waist Sensor', val: `GPIO 26 (ADC1_CH9): ${Number(telemetry?.waistWater || 0).toFixed(1)}%` },
        { label: 'Neck Sensor', val: `GPIO 27 (ADC1_CH7): ${Number(telemetry?.neckWater || 0).toFixed(1)}%` },
        { label: 'ADC Resolution', val: '12-bit (0 to 4095)' },
        { label: 'Fail-Safe Rule', val: 'Critical triggered when Neck >= 30%' },
      ],
    },
    {
      id: 'gps',
      name: 'u-blox NEO-6M GPS',
      role: 'SAR coordinate tracker',
      icon: Navigation,
      status: telemetry?.satellites > 0 ? `Locked (${telemetry.satellites} Sats)` : isConnected ? 'Searching' : 'Standby',
      isOnline: isConnected,
      specs: [
        { label: 'Interface', val: 'Hardware UART2 (RX: 16, TX: 17)' },
        { label: 'Baud Rate', val: '9600 bps NMEA-0183' },
        { label: 'Last Position', val: `${telemetry?.latitude?.toFixed(6) || '-6.3627'}, ${telemetry?.longitude?.toFixed(6) || '106.8272'}` },
        { label: 'Update Interval', val: '1 Hz GPS Fix' },
      ],
    },
    {
      id: 'ble',
      name: 'LoRa SX1278 & BLE 4.2 Link',
      role: 'Long-range 5 km telemetry & local wireless link',
      icon: Bluetooth,
      status: isConnected && isBle ? 'Connected (BLE)' : 'Standby (LifeVest-01)',
      isOnline: isConnected && isBle,
      specs: [
        { label: 'BLE Device Name', val: 'LifeVest-01' },
        { label: 'Long-Range Radio', val: 'LoRa SX1278 433 MHz' },
        { label: 'Service UUID', val: '4fafc201-1fb5-459e-8fcc-c5c9c331914b' },
        { label: 'Payload Format', val: 'JSON Telemetry Stream (500 ms)' },
      ],
    },
  ];

  return (
    <div className="devices-page-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Hardware &amp; Sensors</h2>
          <p className="page-subtitle">
            Onboard modules and ESP32 pin mapping used in the DROWNT life vest.
          </p>
        </div>
        <div className="header-action-group">
          <span className={`badge ${isConnected ? 'badge-safe' : 'badge-neutral'}`} style={{ padding: '0.45rem 0.85rem' }}>
            <Server size={14} aria-hidden="true" />
            <span>{isConnected ? 'Node Connected' : 'Node Standby'}</span>
          </span>
        </div>
      </div>

      <div className="devices-grid">
        {devicesList.map((dev, devIdx) => {
          const Icon = dev.icon;
          return (
            <motion.div
              key={dev.id}
              {...CARD_STAGGER(devIdx)}
              whileHover={{ y: -2 }}
              transition={SPRING_SNAPPY}
              className="card device-card"
            >
              <div className="device-card-header">
                <div className="device-icon-box">
                  <Icon size={22} color="var(--accent-mint)" aria-hidden="true" />
                </div>
                <div className="device-title-box">
                  <h3 className="device-name">{dev.name}</h3>
                  <p className="device-role">{dev.role}</p>
                </div>
                <span className={`badge ${dev.isOnline ? 'badge-safe' : 'badge-neutral'}`} style={{ marginLeft: 'auto' }}>
                  {dev.status}
                </span>
              </div>

              <div className="device-specs-grid">
                {dev.specs.map((s, idx) => (
                  <div key={idx} className="spec-item">
                    <span className="spec-label">{s.label}</span>
                    <span className="spec-val font-mono">{s.val}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="card pinout-card">
        <h3 className="section-title">
          <Zap size={18} color="var(--accent-mint)" aria-hidden="true" />
          <span>ESP32 DevKit Pinout &amp; Wiring</span>
        </h3>
        <p className="section-desc">Hardware GPIO map for the DROWNT vest node.</p>

        <div className="pinout-table-wrapper">
          <table className="pinout-table">
            <thead>
              <tr>
                <th>Module / Sensor</th>
                <th>Signal</th>
                <th>ESP32 Pin</th>
                <th>Voltage</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>MAX30102</strong></td>
                <td>I2C SDA</td>
                <td className="font-mono">GPIO 21</td>
                <td>3.3V</td>
                <td>I2C data line (100 kHz)</td>
              </tr>
              <tr>
                <td><strong>MAX30102</strong></td>
                <td>I2C SCL</td>
                <td className="font-mono">GPIO 22</td>
                <td>3.3V</td>
                <td>I2C clock line</td>
              </tr>
              <tr>
                <td><strong>Waist Water Sensor</strong></td>
                <td>Analog Output</td>
                <td className="font-mono">GPIO 26</td>
                <td>3.3V (ADC)</td>
                <td>Early water-entry detection</td>
              </tr>
              <tr>
                <td><strong>Neck Water Sensor</strong></td>
                <td>Analog Output</td>
                <td className="font-mono">GPIO 27</td>
                <td>3.3V (ADC)</td>
                <td>Submersion fail-safe trigger</td>
              </tr>
              <tr>
                <td><strong>GPS NEO-6M</strong></td>
                <td>UART RX</td>
                <td className="font-mono">GPIO 16</td>
                <td>3.3V</td>
                <td>Connected to GPS TX pin (Serial2)</td>
              </tr>
              <tr>
                <td><strong>GPS NEO-6M</strong></td>
                <td>UART TX</td>
                <td className="font-mono">GPIO 17</td>
                <td>3.3V</td>
                <td>Connected to GPS RX pin (Serial2)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
