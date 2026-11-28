import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Play,
  Square,
  Usb,
  Bluetooth,
  Volume2,
  VolumeX,
  Droplets,
  Activity,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertOctagon
} from 'lucide-react';
import StatsBar from './StatsBar';
import SignalCharts from './SignalCharts';
import LiveMap from './LiveMap';
import PingerPanel from './PingerPanel';
import { CARD_STAGGER, SPRING_GENTLE, SPRING_SNAPPY } from '../motionPresets';

function RadialRing({ value, label, color, sub }) {
  const pct = Math.max(0, Math.min(100, Math.round(value || 0)));
  const r = 30;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="gauge-item">
      <svg width="78" height="78" viewBox="0 0 78 78" aria-label={`${label}: ${pct}%`}>
        <circle cx="39" cy="39" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="7" />
        <motion.circle
          cx="39"
          cy="39"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={SPRING_GENTLE}
          transform="rotate(-90 39 39)"
        />
        <text
          x="39"
          y="43"
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize="14"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
        >
          {pct}%
        </text>
      </svg>
      <span className="gauge-label">{label}</span>
      {sub && <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{sub}</span>}
    </div>
  );
}

export default function OverviewPage({
  telemetry,
  breadcrumbs,
  logs,
  connectionState,
  isConnecting,
  onConnectSerial,
  onDisconnectSerial,
  onConnectBLE,
  onDisconnectBLE,
  isSimulatorActive,
  onToggleSimulator,
  isMuted,
  onToggleMute,
  currentScenario,
  onSelectScenario,
  onSetPresetLocation,
  thresholds,
  theme
}) {
  const isLive = Boolean(connectionState?.connected || isSimulatorActive);
  const waistPct = Number(telemetry.waistWater || 0);
  const neckPct = Number(telemetry.neckWater || 0);
  const neckLimit = thresholds?.neckThreshold ?? 30;
  const mlTop = isLive
    ? Math.round(Math.max(telemetry.probAman || 0, telemetry.probWaspada || 0, telemetry.probKritis || 0) * 100)
    : 0;

  const formatStatus = (st) => {
    if (st === 'KRITIS') return 'Critical';
    if (st === 'WASPADA') return 'Warning';
    if (st === 'AMAN') return 'Safe';
    return 'Standby';
  };

  const scenarios = [
    { id: 'NORMAL', label: 'Safe', icon: CheckCircle2 },
    { id: 'WASPADA', label: 'Warning', icon: AlertCircle },
    { id: 'KRITIS_HYPOXIA', label: 'Hypoxia', icon: AlertOctagon },
    { id: 'KRITIS_FACEDOWN', label: 'Face-Down', icon: AlertOctagon },
  ];

  const recentLogs = logs.slice(-5).reverse();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
    <div className="workspace-grid">
      <div className="workspace-main">
        <StatsBar telemetry={telemetry} isLive={isLive} thresholds={thresholds} />

        <motion.div {...CARD_STAGGER(3)}>
          <LiveMap
            telemetry={telemetry}
            breadcrumbs={breadcrumbs}
            onSetPresetLocation={onSetPresetLocation}
            theme={theme}
          />
        </motion.div>

        <motion.div {...CARD_STAGGER(4)}>
          <SignalCharts
            telemetry={telemetry}
            isConnected={connectionState?.connected}
            isSimulatorActive={isSimulatorActive}
            theme={theme}
          />
        </motion.div>
      </div>

      <aside aria-label="Sensor summary and quick controls" className="workspace-rail">
        <motion.section {...CARD_STAGGER(1)} className="card" aria-label="Water sensors and TinyML indicators">
          <div className="card-head">
            <div className="card-title-row">
              <Droplets size={17} color="var(--primary-teal)" aria-hidden="true" />
              <span>Sensors &amp; AI</span>
            </div>
            <span className={`badge ${neckPct >= neckLimit && isLive ? 'badge-crit' : isLive ? 'badge-safe' : 'badge-neutral'}`}>
              {isLive ? formatStatus(telemetry.status) : 'Standby'}
            </span>
          </div>

          <div className="gauges-row">
            <RadialRing
              value={waistPct}
              label="Waist Water"
              color={waistPct > 30 ? 'var(--accent-orange)' : 'var(--primary-teal)'}
            />
            <RadialRing
              value={neckPct}
              label="Neck Water"
              color={neckPct >= neckLimit ? 'var(--status-crit)' : 'var(--primary-teal)'}
            />
            <RadialRing
              value={mlTop}
              label="AI Confidence"
              color={telemetry.status === 'KRITIS' ? 'var(--status-crit)' : 'var(--status-safe)'}
            />
          </div>
        </motion.section>

        <motion.section {...CARD_STAGGER(2)} className="card" aria-label="Connection and simulation controls">
          <div className="card-head">
            <div className="card-title-row">
              <Activity size={17} color="var(--accent-orange)" aria-hidden="true" />
              <span>Controls</span>
            </div>
          </div>

          <div className="control-tiles-grid">
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={onToggleSimulator}
              aria-pressed={isSimulatorActive}
              className={`control-tile ${isSimulatorActive ? 'is-on' : ''}`}
            >
              <div className="control-tile-top">
                {isSimulatorActive ? <Square size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                <span className="control-tile-state">{isSimulatorActive ? 'ON' : 'OFF'}</span>
              </div>
              <span className="control-tile-name">Demo Sim</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={onToggleMute}
              aria-pressed={!isMuted}
              className={`control-tile ${!isMuted ? 'is-on' : ''}`}
            >
              <div className="control-tile-top">
                {!isMuted ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
                <span className="control-tile-state">{!isMuted ? 'ON' : 'MUTED'}</span>
              </div>
              <span className="control-tile-name">Alarm Siren</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              disabled={isConnecting}
              onClick={connectionState.connected && !connectionState.ble ? onDisconnectSerial : onConnectSerial}
              className={`control-tile ${connectionState.connected && !connectionState.ble ? 'is-on' : ''}`}
            >
              <div className="control-tile-top">
                <Usb size={18} aria-hidden="true" />
                <span className="control-tile-state">{connectionState.connected && !connectionState.ble ? 'ON' : 'OFF'}</span>
              </div>
              <span className="control-tile-name">USB Serial</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              disabled={isConnecting}
              onClick={connectionState.connected && connectionState.ble ? onDisconnectBLE : onConnectBLE}
              className={`control-tile ${connectionState.connected && connectionState.ble ? 'is-on' : ''}`}
            >
              <div className="control-tile-top">
                <Bluetooth size={18} aria-hidden="true" />
                <span className="control-tile-state">{connectionState.connected && connectionState.ble ? 'ON' : 'OFF'}</span>
              </div>
              <span className="control-tile-name">Bluetooth</span>
            </motion.button>
          </div>

          <AnimatePresence>
            {isSimulatorActive && (
              <motion.div
                key="scenario-pills"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ overflow: 'hidden' }}
              >
                <div className="scenario-pills" role="group" aria-label="Simulation scenarios">
                  {scenarios.map((sc) => {
                    const Icon = sc.icon;
                    return (
                      <motion.button
                        type="button"
                        key={sc.id}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onSelectScenario(sc.id)}
                        aria-pressed={currentScenario === sc.id}
                        className={`scenario-pill ${currentScenario === sc.id ? 'active' : ''}`}
                      >
                        <Icon size={14} aria-hidden="true" />
                        <span>{sc.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        <motion.section {...CARD_STAGGER(3)} className="card" aria-label="Recent activity">
          <div className="card-head">
            <div className="card-title-row">
              <span>Activity</span>
            </div>
            <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              {logs.length} pkt
            </span>
          </div>

          {recentLogs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '1rem 0.5rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              No incoming packets yet.
            </div>
          ) : (
            <div className="activity-list">
              <AnimatePresence initial={false}>
                {recentLogs.map((entry) => {
                  const crit = entry.status === 'KRITIS';
                  const warn = entry.status === 'WASPADA';
                  const bg = crit ? 'var(--status-crit-bg)' : warn ? 'var(--status-warn-bg)' : 'var(--status-safe-bg)';
                  const fg = crit ? 'var(--status-crit)' : warn ? 'var(--status-warn)' : 'var(--status-safe)';
                  return (
                    <motion.div
                      key={`${entry.seq}-${entry.timestamp}`}
                      layout
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      transition={SPRING_SNAPPY}
                      className="activity-row"
                    >
                      <div className="activity-icon" style={{ background: bg, color: fg }}>
                        {crit ? <AlertTriangle size={16} aria-hidden="true" /> : <ShieldCheck size={16} aria-hidden="true" />}
                      </div>
                      <div className="activity-meta">
                        <div className="activity-title">{formatStatus(entry.status)} #{entry.seq}</div>
                        <div className="activity-sub font-mono">
                          SpO₂ {entry.spo2 > 0 ? `${entry.spo2}%` : '--'} · HR {entry.heartRate > 0 ? entry.heartRate : '--'}
                        </div>
                      </div>
                      <div className="activity-right font-mono">{entry.timestamp}</div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </motion.section>
      </aside>
    </div>

      <motion.div {...CARD_STAGGER(5)}>
        <PingerPanel
          telemetry={{
            submerged: Boolean(telemetry?.isSubmerged || neckPct >= neckLimit),
            loraOk: Boolean(connectionState?.connected),
            lat: telemetry?.latitude,
            lon: telemetry?.longitude,
            fixTime: Date.now(),
          }}
        />
      </motion.div>
    </div>
  );
}
