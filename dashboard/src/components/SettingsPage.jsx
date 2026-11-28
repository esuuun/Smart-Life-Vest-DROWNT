import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Volume2,
  VolumeX,
  Bell,
  Sun,
  Moon,
  Sliders,
  RotateCcw,
  CheckCircle2,
  Radio
} from 'lucide-react';
import { CARD_STAGGER, SPRING_SNAPPY } from '../motionPresets';

export default function SettingsPage({
  isMuted,
  onToggleMute,
  theme,
  onToggleTheme,
  thresholds,
  onSaveThresholds
}) {
  const [neckThreshold, setNeckThreshold] = useState(thresholds?.neckThreshold ?? 30);
  const [hypoxiaThreshold, setHypoxiaThreshold] = useState(thresholds?.hypoxiaThreshold ?? 88);
  const [tachyThreshold, setTachyThreshold] = useState(thresholds?.tachyThreshold ?? 130);
  const [savedToast, setSavedToast] = useState(false);

  const handleSaveSettings = () => {
    if (onSaveThresholds) {
      onSaveThresholds({ neckThreshold, hypoxiaThreshold, tachyThreshold });
    }
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleResetSettings = () => {
    const defaults = { neckThreshold: 30, hypoxiaThreshold: 88, tachyThreshold: 130 };
    setNeckThreshold(defaults.neckThreshold);
    setHypoxiaThreshold(defaults.hypoxiaThreshold);
    setTachyThreshold(defaults.tachyThreshold);
    if (onSaveThresholds) onSaveThresholds(defaults);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  return (
    <div className="settings-page-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Settings</h2>
          <p className="page-subtitle">
            Configure alert thresholds, siren audio, and display theme.
          </p>
        </div>
        <div className="header-action-group">
          <button type="button" className="btn-secondary" onClick={handleResetSettings}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
          <button type="button" className="btn-primary" onClick={handleSaveSettings}>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>Save Settings</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {savedToast && (
          <motion.div
            key="saved-toast"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_SNAPPY}
            className="toast-banner"
            role="status"
            aria-live="polite"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={18} color="var(--status-safe)" aria-hidden="true" />
              <span>Alert thresholds saved and applied to live monitoring.</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="settings-grid">
        <motion.div {...CARD_STAGGER(0)} className="card settings-section-card">
          <h3 className="section-title">
            <Sliders size={18} color="var(--accent-mint)" aria-hidden="true" />
            <span>Emergency Alert Thresholds</span>
          </h3>
          <p className="section-desc">
            Limits that trigger critical status and evacuation alerts.
          </p>

          <div className="slider-group">
            <div className="slider-header">
              <label htmlFor="slider-neck" className="slider-label">
                Neck water sensor
              </label>
              <span className="slider-val font-mono">{neckThreshold}%</span>
            </div>
            <input
              id="slider-neck"
              type="range"
              min="10"
              max="70"
              value={neckThreshold}
              onChange={(e) => setNeckThreshold(Number(e.target.value))}
              className="range-input"
            />
            <span className="slider-hint">
              Triggers CRITICAL status immediately when neck water reaches ≥ {neckThreshold}%.
            </span>
          </div>

          <div className="slider-group">
            <div className="slider-header">
              <label htmlFor="slider-hypoxia" className="slider-label">
                Low SpO₂ limit
              </label>
              <span className="slider-val font-mono">&lt; {hypoxiaThreshold}%</span>
            </div>
            <input
              id="slider-hypoxia"
              type="range"
              min="75"
              max="95"
              value={hypoxiaThreshold}
              onChange={(e) => setHypoxiaThreshold(Number(e.target.value))}
              className="range-input"
            />
            <span className="slider-hint">
              Triggers hypoxia alert when SpO₂ drops below {hypoxiaThreshold}%.
            </span>
          </div>

          <div className="slider-group">
            <div className="slider-header">
              <label htmlFor="slider-tachy" className="slider-label">
                High heart rate limit
              </label>
              <span className="slider-val font-mono">&gt; {tachyThreshold} BPM</span>
            </div>
            <input
              id="slider-tachy"
              type="range"
              min="100"
              max="160"
              value={tachyThreshold}
              onChange={(e) => setTachyThreshold(Number(e.target.value))}
              className="range-input"
            />
            <span className="slider-hint">
              Flags elevated heart rate above {tachyThreshold} BPM.
            </span>
          </div>
        </motion.div>

        <motion.div {...CARD_STAGGER(1)} className="card settings-section-card">
          <h3 className="section-title">
            <Bell size={18} color="var(--accent-mint)" aria-hidden="true" />
            <span>Audio &amp; Display</span>
          </h3>
          <p className="section-desc">
            Automatic emergency siren and console contrast theme.
          </p>

          <div className="setting-toggle-row">
            <div>
              <div className="toggle-title">Critical evacuation siren (alarm.mp4)</div>
              <div className="toggle-desc">
                Plays an audio alert automatically whenever status reaches CRITICAL.
              </div>
            </div>
            <button
              type="button"
              className={`btn-toggle-switch ${!isMuted ? 'switch-on' : ''}`}
              onClick={onToggleMute}
              aria-pressed={!isMuted}
            >
              {!isMuted ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
              <span>{!isMuted ? 'Active' : 'Muted'}</span>
            </button>
          </div>

          <div className="setting-toggle-row">
            <div>
              <div className="toggle-title">Console theme</div>
              <div className="toggle-desc">
                Use light mode for bright outdoor conditions or dark mode for night operations.
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={onToggleTheme}
              style={{ minWidth: '130px', justifyContent: 'center' }}
            >
              {theme === 'dark' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
              <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>

          <div className="model-info-box">
            <div className="model-info-title">
              <Radio size={16} color="var(--accent-mint)" aria-hidden="true" />
              <span>TinyML Model Spec</span>
            </div>
            <div className="model-info-text">
              Model: <strong>Random Forest Classifier</strong> (10 Trees, Depth 6)<br />
              Features: <strong>SpO₂, Heart Rate, Waist Water, Neck Water</strong><br />
              MCU: <strong>ESP32 DevKit @ 240 MHz</strong><br />
              Telemetry: <strong>LoRa SX1278 433 MHz + BLE 4.2 + USB Serial 115200</strong>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
