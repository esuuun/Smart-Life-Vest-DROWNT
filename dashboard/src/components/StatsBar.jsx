import React from 'react';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  AlertTriangle,
  Radio,
  Wind,
  Heart
} from 'lucide-react';
import { CARD_STAGGER, SPRING_SNAPPY } from '../motionPresets';

export default function StatsBar({ telemetry, isLive, thresholds }) {
  const neckLimit = thresholds?.neckThreshold ?? 30;
  const hypoxiaLimit = thresholds?.hypoxiaThreshold ?? 88;
  const tachyLimit = thresholds?.tachyThreshold ?? 130;

  const waistPct = Number(telemetry.waistWater || 0);
  const neckPct = Number(telemetry.neckWater || 0);
  const isSubmerged = isLive && (telemetry.isSubmerged || neckPct >= neckLimit);
  const isHypoxia = isLive && telemetry.spo2 > 0 && telemetry.spo2 < hypoxiaLimit;
  const isKritis = isLive && (telemetry.status === 'KRITIS' || isSubmerged || isHypoxia);
  const isWaspada = isLive && !isKritis && (telemetry.status === 'WASPADA' || waistPct > 30);

  const solidClass = isKritis ? 'tile-solid-crit' : isWaspada ? 'tile-solid-warn' : 'tile-solid-safe';
  const statusWord = !isLive ? 'Standby' : isKritis ? 'Critical' : isWaspada ? 'Warning' : 'Safe';

  return (
    <section aria-label="Primary vital summary" className="kpi-trio">
      <motion.div
        {...CARD_STAGGER(0)}
        whileHover={{ y: -3 }}
        transition={SPRING_SNAPPY}
        className={`kpi-tile ${solidClass}`}
      >
        <div>
          <div className="kpi-label">Risk ({telemetry.id})</div>
          <div className="kpi-value font-mono">{isLive ? `${telemetry.riskScore}%` : '--'}</div>
          <div className="kpi-sub">{statusWord}</div>
        </div>
        <div className="kpi-icon-circle" style={{ background: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }}>
          {!isLive ? (
            <Radio size={22} aria-hidden="true" />
          ) : isKritis ? (
            <AlertTriangle size={22} aria-hidden="true" />
          ) : (
            <ShieldCheck size={22} aria-hidden="true" />
          )}
        </div>
      </motion.div>

      <motion.div
        {...CARD_STAGGER(1)}
        whileHover={{ y: -3 }}
        transition={SPRING_SNAPPY}
        className="kpi-tile"
      >
        <div>
          <div className="kpi-label">SpO₂</div>
          <div className="kpi-value font-mono" style={{ color: telemetry.spo2 > 0 && telemetry.spo2 < hypoxiaLimit ? 'var(--status-crit)' : 'var(--text-primary)' }}>
            {telemetry.spo2 > 0 ? `${telemetry.spo2}%` : '--'}
          </div>
          <div className="kpi-sub">
            {telemetry.spo2 === 0 ? 'No reading' : telemetry.spo2 < hypoxiaLimit ? 'Low' : 'Normal'}
          </div>
        </div>
        <div className="kpi-icon-circle" style={{ background: 'var(--status-safe-bg)', color: 'var(--status-safe)' }}>
          <Wind size={22} aria-hidden="true" />
        </div>
      </motion.div>

      <motion.div
        {...CARD_STAGGER(2)}
        whileHover={{ y: -3 }}
        transition={SPRING_SNAPPY}
        className="kpi-tile"
      >
        <div>
          <div className="kpi-label">Heart Rate</div>
          <div className="kpi-value font-mono">
            {telemetry.heartRate > 0 ? telemetry.heartRate : '--'}
            <span style={{ fontSize: '0.85rem', fontWeight: 500, marginLeft: '4px', color: 'var(--text-muted)' }}>BPM</span>
          </div>
          <div className="kpi-sub">
            {telemetry.heartRate === 0 ? 'No reading' : telemetry.heartRate > tachyLimit ? 'High' : telemetry.heartRate < 50 ? 'Low' : 'Normal'}
          </div>
        </div>
        <div className="kpi-icon-circle" style={{ background: 'var(--accent-orange-soft)', color: 'var(--accent-orange-dark)' }}>
          <Heart size={22} aria-hidden="true" />
        </div>
      </motion.div>
    </section>
  );
}
