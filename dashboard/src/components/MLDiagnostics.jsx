import React from 'react';
import { Cpu, BellRing, Radio } from 'lucide-react';

export default function MLDiagnostics({ telemetry, isLive }) {
  const pAman = isLive ? Math.round((telemetry.probAman || 0) * 100) : 0;
  const pWaspada = isLive ? Math.round((telemetry.probWaspada || 0) * 100) : 0;
  const pKritis = isLive ? Math.round((telemetry.probKritis || 0) * 100) : 0;

  const isKritis = isLive && telemetry.status === 'KRITIS';
  const isWaspada = isLive && telemetry.status === 'WASPADA';

  return (
    <section aria-label="Probabilitas klasifikasi TinyML" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div className="card-header" style={{ marginBottom: '0.15rem' }}>
        <h2 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Cpu size={16} color="var(--accent-mint)" aria-hidden="true" />
          Klasifikasi TinyML (Random Forest)
        </h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }} className="font-mono">
          ESP32 On-Device
        </span>
      </div>

      {!isLive ? (
        <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', padding: '0.5rem 0' }}>
          Belum ada data masuk. Nyalakan Demo Sim atau sambungkan rompi lewat USB/BLE.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.775rem', marginBottom: '0.25rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Kelas 0: Aman</span>
              <span className="font-mono" style={{ color: 'var(--accent-mint)', fontWeight: 700 }}>{pAman}%</span>
            </div>
            <div style={{ width: '100%', height: '6px', background: 'var(--border-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{ width: `${pAman}%`, height: '100%', background: 'var(--primary-emerald)', transition: 'width 0.3s' }} />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.775rem', marginBottom: '0.25rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Kelas 1: Waspada</span>
              <span className="font-mono" style={{ color: 'var(--status-warn)', fontWeight: 700 }}>{pWaspada}%</span>
            </div>
            <div style={{ width: '100%', height: '6px', background: 'var(--border-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{ width: `${pWaspada}%`, height: '100%', background: 'var(--status-warn)', transition: 'width 0.3s' }} />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.775rem', marginBottom: '0.25rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Kelas 2: Kritis (Tenggelam)</span>
              <span className="font-mono" style={{ color: 'var(--status-crit-bright)', fontWeight: 700 }}>{pKritis}%</span>
            </div>
            <div style={{ width: '100%', height: '6px', background: 'var(--border-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{ width: `${pKritis}%`, height: '100%', background: 'var(--status-crit)', transition: 'width 0.3s' }} />
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          padding: '0.7rem',
          background: 'var(--bg-app)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.75rem',
        }}
      >
        <div>
          <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
            Buzzer Peringatan
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <BellRing size={14} color={isKritis ? 'var(--status-crit-bright)' : isWaspada ? 'var(--status-warn)' : 'var(--text-muted)'} aria-hidden="true" />
            <strong style={{ fontSize: '0.775rem', color: isKritis ? 'var(--status-crit-bright)' : isWaspada ? 'var(--status-warn)' : 'var(--text-secondary)' }}>
              {isKritis ? 'Sirine Aktif' : isWaspada ? 'Nada Peringatan' : 'Standby'}
            </strong>
          </div>
        </div>

        <div>
          <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
            Transmisi Darurat
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Radio size={14} color={isKritis ? 'var(--status-crit-bright)' : 'var(--accent-mint)'} aria-hidden="true" />
            <strong style={{ fontSize: '0.775rem', color: isKritis ? 'var(--status-crit-bright)' : 'var(--text-secondary)' }}>
              {isKritis ? 'Kirim GPS + Hemat Daya' : isLive ? 'Interval Normal' : 'Standby'}
            </strong>
          </div>
        </div>
      </div>

      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
        Model: <strong>Random Forest (10 tree, depth 6)</strong> jalan lokal di ESP32.
      </p>
    </section>
  );
}
