import React from 'react';
import { motion } from 'motion/react';
import {
  LifeBuoy,
  ArrowRight,
  Lock,
  Radio,
  Usb,
  Bluetooth,
  Play,
  Square,
  ShieldCheck,
  AlertTriangle,
  MapPin
} from 'lucide-react';
import { CARD_STAGGER, SPRING_SNAPPY } from '../motionPresets';

const UNPAIRED_SLOTS = [
  { id: 'VEST-02', label: 'Unit 02', note: 'LoRa channel 02' },
  { id: 'VEST-03', label: 'Unit 03', note: 'LoRa channel 03' },
];

function formatStatusLabel(status, isLive) {
  if (!isLive) return 'Standby';
  if (status === 'KRITIS') return 'Critical';
  if (status === 'WASPADA') return 'Warning';
  if (status === 'AMAN') return 'Safe';
  return 'Standby';
}

export default function VestFleetPage({
  telemetry,
  connectionState,
  isConnecting,
  isSimulatorActive,
  onSelectVest,
  onConnectSerial,
  onDisconnectSerial,
  onConnectBLE,
  onDisconnectBLE,
  onToggleSimulator,
  thresholds
}) {
  const isLive = Boolean(connectionState?.connected || isSimulatorActive);
  const neckLimit = thresholds?.neckThreshold ?? 30;
  const hypoxiaLimit = thresholds?.hypoxiaThreshold ?? 88;

  const isKritis =
    isLive &&
    (telemetry.status === 'KRITIS' ||
      telemetry.isSubmerged ||
      Number(telemetry.neckWater || 0) >= neckLimit ||
      (telemetry.spo2 > 0 && telemetry.spo2 < hypoxiaLimit));
  const isWaspada =
    isLive && !isKritis && (telemetry.status === 'WASPADA' || Number(telemetry.waistWater || 0) > 30);

  const badgeClass = !isLive
    ? 'badge-neutral'
    : isKritis
    ? 'badge-crit'
    : isWaspada
    ? 'badge-warn'
    : 'badge-safe';

  const statusLabel = formatStatusLabel(telemetry.status, isLive);
  const linkLabel = connectionState?.connected
    ? connectionState.ble
      ? 'Bluetooth BLE'
      : 'USB Serial'
    : isSimulatorActive
    ? 'Demo Simulation'
    : 'Ready to connect';

  return (
    <div className="fleet-page">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Connected Fleet</h2>
          <p className="page-subtitle">
            Select an active life vest to inspect live vitals, water sensors, and GPS route.
          </p>
        </div>

        <div className="header-action-group">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isConnecting}
            className={connectionState?.connected && !connectionState?.ble ? 'btn-primary' : 'btn-secondary'}
            onClick={connectionState?.connected && !connectionState?.ble ? onDisconnectSerial : onConnectSerial}
          >
            <Usb size={15} aria-hidden="true" />
            <span>{connectionState?.connected && !connectionState?.ble ? 'USB Connected' : 'USB Serial'}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isConnecting}
            className={connectionState?.connected && connectionState?.ble ? 'btn-primary' : 'btn-secondary'}
            onClick={connectionState?.connected && connectionState?.ble ? onDisconnectBLE : onConnectBLE}
          >
            <Bluetooth size={15} aria-hidden="true" />
            <span>{connectionState?.connected && connectionState?.ble ? 'BLE Connected' : 'Bluetooth'}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            className={isSimulatorActive ? 'btn-primary' : 'btn-secondary'}
            onClick={onToggleSimulator}
          >
            {isSimulatorActive ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            <span>{isSimulatorActive ? 'Stop Sim' : 'Demo Sim'}</span>
          </motion.button>
        </div>
      </div>

      <div className="fleet-grid" role="list" aria-label="Life vest units">
        {/* Active Unit: VEST-01 */}
        <motion.button
          type="button"
          role="listitem"
          {...CARD_STAGGER(0)}
          whileHover={{ y: -4 }}
          whileTap={{ scale: 0.985 }}
          transition={SPRING_SNAPPY}
          onClick={() => onSelectVest(telemetry.id || 'VEST-01')}
          className={`card vest-card vest-card-active ${isKritis ? 'is-crit' : isWaspada ? 'is-warn' : ''}`}
          aria-label={`Open live sensor monitor for ${telemetry.id || 'VEST-01'}, status ${statusLabel}`}
        >
          <div className="vest-card-head">
            <div className={`vest-icon-badge ${isKritis ? 'is-crit' : isWaspada ? 'is-warn' : ''}`}>
              {isKritis ? (
                <AlertTriangle size={20} aria-hidden="true" />
              ) : isLive ? (
                <ShieldCheck size={20} aria-hidden="true" />
              ) : (
                <LifeBuoy size={20} aria-hidden="true" />
              )}
            </div>

            <div className="vest-title-group">
              <div className="vest-id font-mono">{telemetry.id || 'VEST-01'}</div>
              <div className="vest-meta">Unit 01 · ESP32 + LoRa 433 MHz</div>
            </div>

            <span className={`badge ${badgeClass}`}>{statusLabel}</span>
          </div>

          <div className="vest-metrics-strip">
            <div className="vest-metric-cell">
              <span className="vest-metric-lbl">Risk</span>
              <span className="vest-metric-val font-mono">
                {isLive ? `${telemetry.riskScore}%` : '--'}
              </span>
            </div>
            <div className="vest-metric-cell">
              <span className="vest-metric-lbl">SpO₂</span>
              <span className="vest-metric-val font-mono">
                {telemetry.spo2 > 0 ? `${telemetry.spo2}%` : '--'}
              </span>
            </div>
            <div className="vest-metric-cell">
              <span className="vest-metric-lbl">Heart Rate</span>
              <span className="vest-metric-val font-mono">
                {telemetry.heartRate > 0 ? `${telemetry.heartRate}` : '--'}
              </span>
            </div>
          </div>

          <div className="vest-card-footer">
            <div className="vest-link-info">
              <Radio size={13} color="var(--primary-teal)" aria-hidden="true" />
              <span>{linkLabel}</span>
              {isLive && (
                <span className="vest-gps-tag font-mono">
                  <MapPin size={12} aria-hidden="true" />
                  {telemetry.latitude.toFixed(4)}, {telemetry.longitude.toFixed(4)}
                </span>
              )}
            </div>

            <span className="vest-open-cta">
              <span>Open</span>
              <ArrowRight size={15} aria-hidden="true" />
            </span>
          </div>
        </motion.button>

        {/* Unpaired / Future Hardware Slots */}
        {UNPAIRED_SLOTS.map((slot, idx) => (
          <motion.div
            key={slot.id}
            role="listitem"
            {...CARD_STAGGER(idx + 1)}
            aria-disabled="true"
            className="card vest-card vest-card-locked"
          >
            <div className="vest-card-head">
              <div className="vest-icon-badge is-locked">
                <Lock size={18} aria-hidden="true" />
              </div>

              <div className="vest-title-group">
                <div className="vest-id font-mono">{slot.id}</div>
                <div className="vest-meta">
                  {slot.label} · {slot.note}
                </div>
              </div>

              <span className="badge badge-neutral">Not Paired</span>
            </div>

            <div className="vest-metrics-strip is-locked">
              <div className="vest-metric-cell">
                <span className="vest-metric-lbl">Risk</span>
                <span className="vest-metric-val font-mono">--</span>
              </div>
              <div className="vest-metric-cell">
                <span className="vest-metric-lbl">SpO₂</span>
                <span className="vest-metric-val font-mono">--</span>
              </div>
              <div className="vest-metric-cell">
                <span className="vest-metric-lbl">Heart Rate</span>
                <span className="vest-metric-val font-mono">--</span>
              </div>
            </div>

            <div className="vest-card-footer">
              <span className="vest-locked-note">Hardware slot available</span>
              <span className="vest-soon-pill">Unassigned</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
