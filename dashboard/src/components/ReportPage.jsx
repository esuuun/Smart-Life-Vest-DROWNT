import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  Printer,
  Copy,
  Check,
  AlertTriangle,
  Heart,
  Wind,
  Droplets,
  MapPin,
  Clock,
  ShieldCheck,
  Activity,
  Download,
  Play
} from 'lucide-react';
import { CARD_STAGGER, SPRING_SNAPPY } from '../motionPresets';

export default function ReportPage({ telemetry, logs, onExportCSV, onToggleSimulator, onGoOverview }) {
  const [copied, setCopied] = useState(false);

  const totalPackets = logs.length;

  if (totalPackets === 0) {
    return (
      <div className="report-page-container">
        <div className="page-header-row">
          <div>
            <h2 className="page-title">Session Report</h2>
            <p className="page-subtitle">
              Chronological summary ready to print or archive.
            </p>
          </div>
        </div>

        <div className="empty-state-panel">
          <FileText size={32} color="var(--text-muted)" aria-hidden="true" />
          <h3>No session data yet</h3>
          <p>
            Start Demo Sim or connect a life vest via USB/BLE to generate a report from live telemetry.
          </p>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.25rem' }}>
            {onToggleSimulator && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onToggleSimulator();
                  if (onGoOverview) onGoOverview();
                }}
              >
                <Play size={15} aria-hidden="true" />
                <span>Start Demo Sim</span>
              </button>
            )}
            {onGoOverview && (
              <button type="button" className="btn btn-outline" onClick={onGoOverview}>
                Back to Monitor
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const amanLogs = logs.filter((l) => l.status === 'AMAN').length;
  const waspadaLogs = logs.filter((l) => l.status === 'WASPADA').length;
  const kritisLogs = logs.filter((l) => l.status === 'KRITIS').length;

  const pctAman = ((amanLogs / totalPackets) * 100).toFixed(1);
  const pctWaspada = ((waspadaLogs / totalPackets) * 100).toFixed(1);
  const pctKritis = ((kritisLogs / totalPackets) * 100).toFixed(1);

  const validSpo2 = logs.map((l) => Number(l.spo2 || 0)).filter((v) => v > 0);
  const minSpo2 = validSpo2.length > 0 ? Math.min(...validSpo2).toFixed(1) : '--';
  const avgSpo2 = validSpo2.length > 0 ? (validSpo2.reduce((a, b) => a + b, 0) / validSpo2.length).toFixed(1) : '--';

  const validHR = logs.map((l) => Number(l.heartRate || 0)).filter((v) => v > 0);
  const maxHR = validHR.length > 0 ? Math.max(...validHR).toFixed(1) : '--';
  const minHR = validHR.length > 0 ? Math.min(...validHR).toFixed(1) : '--';
  const avgHR = validHR.length > 0 ? (validHR.reduce((a, b) => a + b, 0) / validHR.length).toFixed(1) : '--';

  const maxRisk = Math.max(...logs.map((l) => Number(l.riskScore || 0)));
  const maxWaterNeck = Math.max(...logs.map((l) => Number(l.neckWater || 0)));

  const firstTime = logs[0].timestamp;
  const lastTime = logs[logs.length - 1].timestamp;

  const worstStatus =
    kritisLogs > 0 ? 'CRITICAL (Drowning Detected)' : waspadaLogs > 0 ? 'WARNING (In Water)' : 'SAFE (Normal)';

  const reportNarrative = `
SEARCH & RESCUE (SAR) INCIDENT CHRONOLOGY REPORT
DROWNT Smart Life Vest System, Unit ${telemetry?.id || 'VEST-01'}
Computer Engineering Dept., Universitas Indonesia (Group 33)

================================================================================
OPERATIONAL SUMMARY & METADATA
================================================================================
Device ID          : ${telemetry?.id || 'VEST-01'}
Session Start      : ${firstTime}
Last Packet        : ${lastTime}
Total Samples      : ${totalPackets} Telemetry Packets
Worst Status       : ${worstStatus}
Peak Risk Index    : ${maxRisk}%

================================================================================
SAR GEOLOCATION & LAST KNOWN POSITION
================================================================================
Latitude           : ${telemetry?.latitude?.toFixed(6) || '-6.362700'}
Longitude          : ${telemetry?.longitude?.toFixed(6) || '106.827200'}
Satellites Locked  : ${telemetry?.satellites || 0} GPS Satellites
GPS Module         : u-blox NEO-6M

================================================================================
PHYSIOLOGICAL & WATER DIAGNOSTICS
================================================================================
- Oxygen (SpO2)    : Min ${minSpo2}% | Avg ${avgSpo2}%
- Heart Rate       : ${minHR} to ${maxHR} BPM (Avg ${avgHR} BPM)
- Neck Water       : Peak submersion ${maxWaterNeck.toFixed(1)}%
- Status Split     : Safe (${pctAman}%) | Warning (${pctWaspada}%) | Critical (${pctKritis}%)

================================================================================
ON-DEVICE TINYML CONCLUSION
================================================================================
${
  kritisLogs > 0
    ? 'HIGH ALERT: Drowning event detected via neck water submersion and/or critical oxygen desaturation. Evacuation siren triggered and distress beacon transmitted to SAR hub.'
    : waspadaLogs > 0
    ? 'CAUTION: Wearer detected floating in water with mild stress response. Periodic position monitoring recommended.'
    : 'SAFE: Wearer is dry or onboard vessel. All physiological and water sensor readings remain within normal range.'
}
`.trim();

  const handleCopyReport = () => {
    navigator.clipboard.writeText(reportNarrative);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="report-page-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">SAR Incident Report</h2>
          <p className="page-subtitle">
            Automated chronological summary from {totalPackets} recorded telemetry packets.
          </p>
        </div>
        <div className="header-action-group">
          <button type="button" className="btn-secondary" onClick={handleCopyReport}>
            {copied ? <Check size={16} color="var(--accent-mint)" aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>
          <button type="button" className="btn-secondary" onClick={onExportCSV}>
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      <div className="report-summary-grid">
        <motion.div {...CARD_STAGGER(0)} whileHover={{ y: -2 }} transition={SPRING_SNAPPY} className="card report-metric-card">
          <div className="metric-header">
            <span className="metric-label">Worst session status</span>
            <AlertTriangle size={18} color={kritisLogs > 0 ? 'var(--status-crit)' : waspadaLogs > 0 ? 'var(--status-warn)' : 'var(--accent-mint)'} aria-hidden="true" />
          </div>
          <div className="metric-val" style={{ color: kritisLogs > 0 ? 'var(--status-crit)' : waspadaLogs > 0 ? 'var(--status-warn)' : 'var(--accent-mint)' }}>
            {kritisLogs > 0 ? 'CRITICAL' : waspadaLogs > 0 ? 'WARNING' : 'SAFE'}
          </div>
          <div className="metric-desc">Peak risk index: {maxRisk}%</div>
        </motion.div>

        <motion.div {...CARD_STAGGER(1)} whileHover={{ y: -2 }} transition={SPRING_SNAPPY} className="card report-metric-card">
          <div className="metric-header">
            <span className="metric-label">Lowest SpO₂</span>
            <Wind size={18} color="var(--accent-mint)" aria-hidden="true" />
          </div>
          <div className="metric-val font-mono">{minSpo2 === '--' ? '--' : `${minSpo2}%`}</div>
          <div className="metric-desc">Session avg: {avgSpo2 === '--' ? '--' : `${avgSpo2}%`}</div>
        </motion.div>

        <motion.div {...CARD_STAGGER(2)} whileHover={{ y: -2 }} transition={SPRING_SNAPPY} className="card report-metric-card">
          <div className="metric-header">
            <span className="metric-label">Heart rate range</span>
            <Heart size={18} color="var(--chart-hr)" aria-hidden="true" />
          </div>
          <div className="metric-val font-mono">
            {minHR} - {maxHR} <span style={{ fontSize: '0.9rem' }}>BPM</span>
          </div>
          <div className="metric-desc">Average: {avgHR} BPM</div>
        </motion.div>

        <motion.div {...CARD_STAGGER(3)} whileHover={{ y: -2 }} transition={SPRING_SNAPPY} className="card report-metric-card">
          <div className="metric-header">
            <span className="metric-label">Peak neck water</span>
            <Droplets size={18} color="var(--chart-spo2)" aria-hidden="true" />
          </div>
          <div className="metric-val font-mono">{maxWaterNeck.toFixed(1)}%</div>
          <div className="metric-desc">{maxWaterNeck >= 30 ? 'Submerged (>= 30%)' : 'Above water'}</div>
        </motion.div>
      </div>

      <div className="report-split-grid">
        <div className="report-left-col">
          <div className="card">
            <h3 className="section-title">
              <Activity size={18} color="var(--accent-mint)" aria-hidden="true" />
              <span>Status distribution</span>
            </h3>
            <p className="section-desc">Share of telemetry packets across each risk zone.</p>

            <div className="distribution-bars">
              <div className="dist-row">
                <div className="dist-info">
                  <span className="badge badge-safe">Safe</span>
                  <span className="font-mono">{pctAman}% ({amanLogs} pkt)</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill fill-safe" style={{ width: `${pctAman}%` }} />
                </div>
              </div>

              <div className="dist-row">
                <div className="dist-info">
                  <span className="badge badge-warn">Warning</span>
                  <span className="font-mono">{pctWaspada}% ({waspadaLogs} pkt)</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill fill-warn" style={{ width: `${pctWaspada}%` }} />
                </div>
              </div>

              <div className="dist-row">
                <div className="dist-info">
                  <span className="badge badge-crit">Critical</span>
                  <span className="font-mono">{pctKritis}% ({kritisLogs} pkt)</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill fill-crit" style={{ width: `${pctKritis}%` }} />
                </div>
              </div>
            </div>

            <div className="mission-info-box">
              <div className="info-item">
                <Clock size={16} color="var(--text-muted)" aria-hidden="true" />
                <div>
                  <div className="item-label">Recording window</div>
                  <div className="item-val">{firstTime} to {lastTime}</div>
                </div>
              </div>
              <div className="info-item">
                <MapPin size={16} color="var(--text-muted)" aria-hidden="true" />
                <div>
                  <div className="item-label">Last GPS coordinates</div>
                  <div className="item-val font-mono">
                    {telemetry?.latitude?.toFixed(6)}, {telemetry?.longitude?.toFixed(6)}
                  </div>
                </div>
              </div>
              <div className="info-item">
                <ShieldCheck size={16} color="var(--text-muted)" aria-hidden="true" />
                <div>
                  <div className="item-label">Inference model</div>
                  <div className="item-val">Random Forest (10 Trees, On-Device ESP32)</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="report-right-col">
          <div className="card report-paper-card">
            <div className="paper-header">
              <div className="paper-seal">DROWNT SAR</div>
              <div className="paper-meta">
                <div>REF: SAR-{new Date().getFullYear()}-{telemetry?.id || 'VEST-01'}</div>
                <div>PRINTED: {new Date().toLocaleString('en-US')}</div>
              </div>
            </div>
            <pre className="paper-content">{reportNarrative}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
