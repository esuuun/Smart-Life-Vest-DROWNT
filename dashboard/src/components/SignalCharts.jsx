import React, { useRef, useEffect, useState } from 'react';
import { Activity, TrendingUp, Pause, Play } from 'lucide-react';

const NWAVE = 200;
const NTREND = 60;

function readCssVar(name, fallback) {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export default function SignalCharts({ telemetry, isConnected, isSimulatorActive, theme }) {
  const waveCanvasRef = useRef(null);
  const trendCanvasRef = useRef(null);
  const [isPaused, setIsPaused] = useState(false);

  const waveDataRef = useRef(new Array(NWAVE).fill(0));
  const trendDataRef = useRef({ hr: [], spo2: [] });
  const animFrameRef = useRef(null);
  const phaseRef = useRef(0);

  const drawTrend = () => {
    const c = trendCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    const P = 24;

    const hrColor = readCssVar('--chart-hr', '#B8281C');
    const spo2Color = readCssVar('--chart-spo2', '#0F6E65');
    const mutedColor = readCssVar('--text-muted', '#4F665B');
    const gridColor = readCssVar('--border-subtle', '#DCE3DE');

    ctx.clearRect(0, 0, W, H);
    ctx.font = '600 12px "IBM Plex Mono", monospace';

    const { hr, spo2 } = trendDataRef.current;

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = Math.round(P + ((H - P * 2) * i) / 3);
      ctx.beginPath();
      ctx.moveTo(P + 16, y);
      ctx.lineTo(W - P - 16, y);
      ctx.stroke();
    }

    const renderSeries = (arr, lo, hi, col, labelSide) => {
      const getY = (v) => H - P - ((v - lo) / (hi - lo)) * (H - P * 2);

      ctx.fillStyle = mutedColor;
      if (labelSide === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText(`${hi}`, 6, Math.round(getY(hi)) + 4);
        ctx.fillText(`${lo}`, 6, Math.round(getY(lo)) + 4);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(`${hi}%`, W - 6, Math.round(getY(hi)) + 4);
        ctx.fillText(`${lo}%`, W - 6, Math.round(getY(lo)) + 4);
      }

      const validPts = arr
        .map((v, i) => ({
          v,
          x: P + 34 + (i / Math.max(NTREND - 1, 1)) * (W - P * 2 - 68),
        }))
        .filter((pt) => pt.v > 0);

      if (validPts.length < 2) return;

      ctx.beginPath();
      validPts.forEach((pt, i) => {
        const py = Math.max(P, Math.min(H - P, getY(pt.v)));
        if (i === 0) ctx.moveTo(pt.x, py);
        else ctx.lineTo(pt.x, py);
      });
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.stroke();

      const last = validPts[validPts.length - 1];
      const lastY = Math.max(P, Math.min(H - P, getY(last.v)));
      ctx.beginPath();
      ctx.arc(last.x, lastY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    };

    renderSeries(hr, 40, 150, hrColor, 'left');
    renderSeries(spo2, 80, 100, spo2Color, 'right');
  };

  useEffect(() => {
    if (!telemetry) return;
    const hr = Number(telemetry.heartRate || 0);
    const sp = Number(telemetry.spo2 || 0);
    if (hr > 0 || sp > 0) {
      const trend = trendDataRef.current;
      trend.hr.push(hr);
      trend.spo2.push(sp);
      if (trend.hr.length > NTREND) {
        trend.hr.shift();
        trend.spo2.shift();
      }
    }
    drawTrend();
  }, [telemetry, theme]);

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawWave = () => {
      const c = waveCanvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      const W = c.width;
      const H = c.height;
      const P = 20;

      const hrColor = readCssVar('--chart-hr', '#B8281C');
      const gridColor = readCssVar('--border-medium', '#9EB0A6');

      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = gridColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      const wave = waveDataRef.current;
      if (wave.length < 2) return;

      let maxVal = 1;
      for (const v of wave) maxVal = Math.max(maxVal, Math.abs(v));
      const scale = (H / 2 - P) / Math.max(maxVal, 30);

      ctx.beginPath();
      wave.forEach((v, i) => {
        const px = (i / (NWAVE - 1)) * W;
        const py = H / 2 - v * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });

      ctx.strokeStyle = hrColor;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    if (isPaused || prefersReduced) {
      drawWave();
      return;
    }

    const render = () => {
      const active = isConnected || isSimulatorActive;
      const hr = Number(telemetry?.heartRate || 0);
      const isSkinOn = hr > 0;

      if (active && isSkinOn) {
        const freq = (hr / 60) * 0.08;
        phaseRef.current += freq;
        const p = phaseRef.current;
        const primaryWave = Math.sin(p) * 0.7;
        const dicroticWave = Math.sin(p * 2 + 1.2) * 0.32;
        const noise = (Math.random() - 0.5) * 0.04;
        waveDataRef.current.push((primaryWave + dicroticWave + noise) * 120);
      } else if (active) {
        waveDataRef.current.push((Math.random() - 0.5) * 3);
      } else {
        waveDataRef.current.push(0);
      }

      if (waveDataRef.current.length > NWAVE) {
        waveDataRef.current.shift();
      }

      drawWave();
      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isConnected, isSimulatorActive, telemetry?.heartRate, isPaused, theme]);

  return (
    <section aria-label="Physiological signal charts" className="charts-grid">
      <div className="card" style={{ padding: '1.15rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={17} color="var(--chart-hr)" aria-hidden="true" />
            <h2 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              PPG (0.5–5 Hz)
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setIsPaused((p) => !p)}
              aria-pressed={isPaused}
              aria-label={isPaused ? 'Resume PPG chart' : 'Pause PPG chart'}
              style={{ padding: '0.25rem 0.55rem', fontSize: '0.74rem' }}
            >
              {isPaused ? <Play size={12} aria-hidden="true" /> : <Pause size={12} aria-hidden="true" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
        </div>
        <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
          <canvas
            ref={waveCanvasRef}
            width={800}
            height={160}
            aria-label="Real-time PPG waveform chart"
            style={{ width: '100%', height: '126px', display: 'block' }}
          />
        </div>
      </div>

      <div className="card" style={{ padding: '1rem 1.15rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.65rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <TrendingUp size={17} color="var(--chart-spo2)" aria-hidden="true" />
            <h2 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              HR &amp; SpO₂ Trend
            </h2>
          </div>
          <div className="font-mono" style={{ display: 'flex', gap: '0.75rem', fontSize: '0.72rem', fontWeight: 600 }}>
            <span style={{ color: 'var(--chart-hr)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--chart-hr)', display: 'inline-block' }} aria-hidden="true" />
              HR
            </span>
            <span style={{ color: 'var(--chart-spo2)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--chart-spo2)', display: 'inline-block' }} aria-hidden="true" />
              SpO₂
            </span>
          </div>
        </div>
        <div style={{ background: 'var(--bg-surface-soft)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
          <canvas
            ref={trendCanvasRef}
            width={800}
            height={160}
            aria-label="Heart rate and oxygen saturation trend chart"
            style={{ width: '100%', height: '126px', display: 'block' }}
          />
        </div>
      </div>
    </section>
  );
}
