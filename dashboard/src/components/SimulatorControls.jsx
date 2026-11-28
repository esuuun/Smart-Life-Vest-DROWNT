import React from 'react';
import { PlayCircle, AlertCircle, AlertOctagon, CheckCircle2 } from 'lucide-react';

export default function SimulatorControls({ currentScenario, onSelectScenario }) {
  const scenarios = [
    {
      id: 'NORMAL',
      label: '1. Berenang Normal (Aman)',
      desc: 'SpO₂ 98%, HR 75 BPM, sensor air kering atau stabil',
      color: 'var(--status-safe)',
      icon: <CheckCircle2 size={16} color="var(--accent-mint)" aria-hidden="true" />,
    },
    {
      id: 'WASPADA',
      label: '2. Tercebur di Air (Waspada)',
      desc: 'SpO₂ 92%, HR 110 BPM, sensor pinggang terendam',
      color: 'var(--status-warn)',
      icon: <AlertCircle size={16} color="var(--status-warn)" aria-hidden="true" />,
    },
    {
      id: 'KRITIS_HYPOXIA',
      label: '3. Hipoksia Akut (Kritis)',
      desc: 'SpO₂ 78%, HR 145 BPM, sensor pinggang dan leher terendam',
      color: 'var(--status-crit-bright)',
      icon: <AlertOctagon size={16} color="var(--status-crit-bright)" aria-hidden="true" />,
    },
    {
      id: 'KRITIS_FACEDOWN',
      label: '4. Korban Pingsan Telungkup (Kritis)',
      desc: 'Sensor leher terendam penuh, SpO₂ 70%, HR 45 BPM',
      color: 'var(--status-crit-bright)',
      icon: <AlertOctagon size={16} color="var(--status-crit-bright)" aria-hidden="true" />,
    },
  ];

  return (
    <section
      aria-label="Pemilih skenario simulasi SAR"
      className="card"
      style={{
        background: 'var(--bg-surface-elevated)',
        border: '1px solid var(--border-medium)',
        padding: '1rem 1.15rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <PlayCircle size={17} color="var(--status-warn)" aria-hidden="true" />
          <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Simulasi Skenario
          </h2>
        </div>
        <span style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
          Uji tampilan dan alarm tanpa alat
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
          gap: '0.65rem',
        }}
      >
        {scenarios.map((sc) => {
          const isSelected = currentScenario === sc.id;
          return (
            <button
              type="button"
              key={sc.id}
              onClick={() => onSelectScenario(sc.id)}
              aria-pressed={isSelected}
              className="btn btn-outline"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                textAlign: 'left',
                gap: '0.65rem',
                padding: '0.7rem 0.85rem',
                borderWidth: isSelected ? '2px' : '1px',
                borderColor: isSelected ? sc.color : 'var(--border-subtle)',
                background: isSelected ? 'var(--bg-surface)' : 'var(--bg-app)',
              }}
            >
              <div style={{ marginTop: '2px', flexShrink: 0 }}>{sc.icon}</div>
              <div>
                <strong style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  {sc.label}
                </strong>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 400 }}>
                  {sc.desc}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
