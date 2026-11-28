import React, { useState } from 'react';
import { Terminal, Filter, Trash2, Play } from 'lucide-react';

export default function TelemetryLog({ logs, onClearLogs, isLive, onToggleSimulator }) {
  const [filterCriticalOnly, setFilterCriticalOnly] = useState(false);

  const displayedLogs = filterCriticalOnly
    ? logs.filter((l) => l.status === 'KRITIS' || l.status === 'WASPADA')
    : logs;

  return (
    <section aria-label="Aliran paket telemetri" className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="card-header">
        <h2 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Terminal size={16} color="var(--accent-mint)" aria-hidden="true" />
          Aliran paket LoRa / Serial
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={() => setFilterCriticalOnly(!filterCriticalOnly)}
            className={`btn ${filterCriticalOnly ? 'btn-danger' : 'btn-outline'}`}
            aria-pressed={filterCriticalOnly}
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
          >
            <Filter size={12} aria-hidden="true" />
            <span>{filterCriticalOnly ? 'Waspada / Kritis' : 'Semua'}</span>
          </button>

          <button
            type="button"
            onClick={onClearLogs}
            disabled={logs.length === 0}
            className="btn btn-outline"
            style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }}
            title="Bersihkan log sesi"
            aria-label="Bersihkan log sesi"
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          maxHeight: '220px',
          overflowY: 'auto',
          background: 'var(--bg-app)',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border-subtle)',
          padding: '0.65rem 0.85rem',
          fontSize: '0.75rem',
          lineHeight: 1.6,
        }}
        className="font-mono"
      >
        {displayedLogs.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.25rem 0.5rem', fontFamily: 'inherit' }}>
            <p style={{ marginBottom: '0.65rem' }}>
              {logs.length === 0
                ? 'Belum ada paket telemetri yang masuk pada sesi ini.'
                : 'Tidak ada paket Waspada atau Kritis pada log saat ini.'}
            </p>
            {logs.length === 0 && !isLive && onToggleSimulator && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onToggleSimulator}
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.775rem' }}
              >
                <Play size={13} aria-hidden="true" />
                <span>Mulai Demo Simulasi</span>
              </button>
            )}
          </div>
        ) : (
          displayedLogs
            .slice(-40)
            .reverse()
            .map((entry, idx) => {
              const isCrit = entry.status === 'KRITIS';
              const isWarn = entry.status === 'WASPADA';
              const color = isCrit ? 'var(--status-crit-bright)' : isWarn ? 'var(--status-warn)' : 'var(--accent-mint)';

              return (
                <div
                  key={`${entry.seq}-${idx}`}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.55rem',
                    borderBottom: '1px solid var(--border-subtle)',
                    padding: '0.28rem 0',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>[{entry.timestamp}]</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>#{entry.seq}</span>
                  <span style={{ color, fontWeight: 700 }}>{entry.status}</span>
                  <span>SpO₂:{entry.spo2 > 0 ? `${entry.spo2}%` : '--'}</span>
                  <span>HR:{entry.heartRate > 0 ? entry.heartRate : '--'}</span>
                  <span>P:{entry.waistWater ?? 0}%</span>
                  <span>L:{entry.neckWater ?? 0}%</span>
                  <span style={{ color: 'var(--text-muted)', marginLeft: 'auto' }}>
                    {entry.latitude.toFixed(4)}, {entry.longitude.toFixed(4)}
                  </span>
                </div>
              );
            })
        )}
      </div>
    </section>
  );
}
