import React, { useState, useEffect, useRef } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import VestFleetPage from './components/VestFleetPage';
import OverviewPage from './components/OverviewPage';
import ReportPage from './components/ReportPage';
import HistoryPage from './components/HistoryPage';
import DevicesPage from './components/DevicesPage';
import SettingsPage from './components/SettingsPage';
import { serialService } from './services/serialService';
import { bleService } from './services/bleService';
import { PAGE_VARIANTS } from './motionPresets';

const DEFAULT_THRESHOLDS = {
  neckThreshold: 30,
  hypoxiaThreshold: 88,
  tachyThreshold: 130,
};

function loadSavedThresholds() {
  try {
    const raw = localStorage.getItem('drownt_sar_thresholds');
    if (!raw) return DEFAULT_THRESHOLDS;
    const parsed = JSON.parse(raw);
    return {
      neckThreshold: Number(parsed.neckThreshold) || DEFAULT_THRESHOLDS.neckThreshold,
      hypoxiaThreshold: Number(parsed.hypoxiaThreshold) || DEFAULT_THRESHOLDS.hypoxiaThreshold,
      tachyThreshold: Number(parsed.tachyThreshold) || DEFAULT_THRESHOLDS.tachyThreshold,
    };
  } catch {
    return DEFAULT_THRESHOLDS;
  }
}

// Initial Standby Telemetry State (Honest offline zeros, no fabricated metrics)
const initialTelemetry = {
  id: 'VEST-01',
  seq: 0,
  timestamp: '--:--:--',
  status: 'STANDBY',
  riskScore: 0,
  spo2: 0,
  heartRate: 0,
  waistWater: 0,
  neckWater: 0,
  isSubmerged: false,
  inWater: false,
  latitude: -6.3627,
  longitude: 106.8272,
  satellites: 0,
  probAman: 0,
  probWaspada: 0,
  probKritis: 0,
};

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [selectedVestId, setSelectedVestId] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [telemetry, setTelemetry] = useState(initialTelemetry);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [connectionState, setConnectionState] = useState({ connected: false });
  const [isSimulatorActive, setIsSimulatorActive] = useState(false);
  const [currentScenario, setCurrentScenario] = useState('NORMAL');
  const [isMuted, setIsMuted] = useState(false);
  const [theme, setTheme] = useState('light');
  const [thresholds, setThresholds] = useState(loadSavedThresholds);
  const [isConnecting, setIsConnecting] = useState(false);
  const [notice, setNotice] = useState(null);
  const alarmAudioRef = useRef(null);

  const showNotice = (type, message) => {
    setNotice({ type, message });
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const handleSaveThresholds = (next) => {
    setThresholds(next);
    try {
      localStorage.setItem('drownt_sar_thresholds', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Siapkan elemen Audio untuk alarm.mp4
  useEffect(() => {
    const audio = new Audio(`${import.meta.env.BASE_URL}alarm.mp4`);
    audio.loop = true;
    alarmAudioRef.current = audio;

    return () => {
      audio.pause();
    };
  }, []);

  // Sync mute state ke elemen audio
  useEffect(() => {
    if (alarmAudioRef.current) {
      alarmAudioRef.current.muted = isMuted;
      if (isMuted) {
        alarmAudioRef.current.pause();
      }
    }
  }, [isMuted]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const audioCtxRef = useRef(null);

  // Ping warning lembut untuk status WASPADA (Web Audio API)
  const playWarningTone = () => {
    if (isMuted) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.22);
    } catch (e) {
      console.warn('Audio Context error:', e);
    }
  };

  // Handler penerimaan data baru (baik dari Serial USB, BLE, maupun Simulator)
  const handleDataReceived = (newData) => {
    setTelemetry(newData);

    // Tambahkan titik breadcrumb hanya jika GPS sudah lock (satellites > 0) dan bukan lonjakan besar
    if (newData.latitude && newData.longitude && newData.satellites > 0) {
      setBreadcrumbs((prev) => {
        const last = prev[prev.length - 1];
        if (!last) return [[newData.latitude, newData.longitude]];
        const dLat = Math.abs(last[0] - newData.latitude);
        const dLng = Math.abs(last[1] - newData.longitude);
        // Reset trail jika lonjakan > ~300m (misal ganti lokasi uji / baru lock GPS)
        if (dLat > 0.003 || dLng > 0.003) {
          return [[newData.latitude, newData.longitude]];
        }
        if (dLat > 0.00002 || dLng > 0.00002) {
          return [...prev.slice(-100), [newData.latitude, newData.longitude]];
        }
        return prev;
      });
    }

    // Tambah ke riwayat log
    setLogs((prev) => [...prev, newData]);

    // Putar file alarm.mp4 jika status KRITIS
    if (newData.status === 'KRITIS') {
      if (!isMuted && alarmAudioRef.current) {
        if (alarmAudioRef.current.paused) {
          alarmAudioRef.current.currentTime = 0;
          alarmAudioRef.current.play().catch((err) => {
            console.log('Autoplay audio dicegah oleh browser, tunggu klik user:', err);
          });
        }
      }
    } else {
      // Jika status turun dari KRITIS ke WASPADA/AMAN -> matikan sirine mp4
      if (alarmAudioRef.current && !alarmAudioRef.current.paused) {
        alarmAudioRef.current.pause();
        alarmAudioRef.current.currentTime = 0;
      }
      if (newData.status === 'WASPADA') {
        playWarningTone();
      }
    }
  };

  // Koneksi Web Serial USB
  const handleConnectSerial = async () => {
    setIsConnecting(true);
    setNotice(null);
    try {
      if (isSimulatorActive) {
        serialService.stopSimulator();
        setIsSimulatorActive(false);
      }
      await serialService.connect(handleDataReceived, setConnectionState);
    } catch (err) {
      console.error('Serial connect error:', err);
      showNotice('error', 'USB Serial connection failed: ' + err.message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectSerial = async () => {
    await serialService.disconnect(setConnectionState);
  };

  // Koneksi Nirkabel Web Bluetooth (BLE)
  const handleConnectBLE = async () => {
    setIsConnecting(true);
    setNotice(null);
    try {
      if (isSimulatorActive) {
        serialService.stopSimulator();
        setIsSimulatorActive(false);
      }
      await bleService.connect(handleDataReceived, setConnectionState);
    } catch (err) {
      console.error('BLE connect error:', err);
      if (err.name !== 'NotFoundError') {
        showNotice('error', 'Bluetooth BLE connection failed: ' + err.message);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectBLE = async () => {
    await bleService.disconnect(setConnectionState);
  };

  // Simulator Toggle & Scenario Change
  const handleToggleSimulator = () => {
    if (isSimulatorActive) {
      serialService.stopSimulator();
      setIsSimulatorActive(false);
    } else {
      if (connectionState.connected) {
        serialService.disconnect(setConnectionState);
      }
      setIsSimulatorActive(true);
      serialService.startSimulator(currentScenario, handleDataReceived);
    }
  };

  const handleSelectScenario = (scenarioId) => {
    setCurrentScenario(scenarioId);
    if (isSimulatorActive) {
      serialService.startSimulator(scenarioId, handleDataReceived);
    }
  };

  // Quick Preset Locations
  const handleSetPresetLocation = (lat, lng) => {
    setTelemetry((prev) => ({ ...prev, latitude: lat, longitude: lng }));
    setBreadcrumbs([[lat, lng]]);
  };

  // Export Data Sesi ke CSV
  const handleExportCSV = () => {
    if (logs.length === 0) {
      showNotice('info', 'No telemetry packets recorded yet. Start Demo Sim or connect a vest first.');
      return;
    }

    const headers = [
      'Timestamp',
      'Seq',
      'Device_ID',
      'Status_ML',
      'Risk_Score',
      'SpO2_Percent',
      'Heart_Rate_BPM',
      'Water_Waist_Percent',
      'Water_Neck_Percent',
      'In_Water',
      'Latitude',
      'Longitude',
      'Satellites',
      'Prob_Safe',
      'Prob_Warning',
      'Prob_Critical'
    ];

    const csvRows = logs.map((l) => [
      l.timestamp,
      l.seq,
      l.id,
      l.status,
      l.riskScore,
      l.spo2,
      l.heartRate,
      l.waistWater != null ? l.waistWater : '',
      l.neckWater != null ? l.neckWater : '',
      l.inWater ? 1 : 0,
      l.latitude,
      l.longitude,
      l.satellites,
      l.probAman,
      l.probWaspada,
      l.probKritis
    ]);

    const csvContent = [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `DROWNT_SAR_Session_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <MotionConfig reducedMotion="never">
      <div className="app-shell">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <Sidebar
          activePage={activePage}
          setActivePage={(page) => {
            if (page === 'overview' && activePage === 'overview') {
              setSelectedVestId(null);
            }
            setActivePage(page);
          }}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={setIsSidebarCollapsed}
          connectionState={connectionState}
          isSimulatorActive={isSimulatorActive}
          currentStatus={telemetry.status}
          packetCount={logs.length}
          isMobileOpen={isMobileSidebarOpen}
          setIsMobileOpen={setIsMobileSidebarOpen}
        />

        <div className={`main-viewport ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
          <Header
            activePage={activePage}
            selectedVestId={selectedVestId}
            onBackToFleet={() => setSelectedVestId(null)}
            onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            connectionState={connectionState}
            isConnecting={isConnecting}
            onConnectSerial={handleConnectSerial}
            onDisconnectSerial={handleDisconnectSerial}
            onConnectBLE={handleConnectBLE}
            onDisconnectBLE={handleDisconnectBLE}
            isSimulatorActive={isSimulatorActive}
            onToggleSimulator={handleToggleSimulator}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted(!isMuted)}
            onExportCSV={handleExportCSV}
            currentStatus={telemetry.status}
            packetCount={logs.length}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />

          <main id="main-content" className="content-area">
            <AnimatePresence>
              {isConnecting && (
                <motion.div
                  key="connecting-banner"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="toast-banner toast-info"
                  role="status"
                  aria-live="polite"
                >
                  <span>Connecting to DROWNT device... select a port or device in the browser prompt.</span>
                </motion.div>
              )}

              {notice && (
                <motion.div
                  key="notice-banner"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className={`toast-banner ${notice.type === 'error' ? 'toast-error' : 'toast-info'}`}
                  role="alert"
                >
                  <span>{notice.message}</span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setNotice(null)}
                    aria-label="Dismiss notification"
                    style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                  >
                    Dismiss
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              <motion.div
                key={activePage === 'overview' ? `overview-${selectedVestId || 'fleet'}` : activePage}
                variants={PAGE_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                {activePage === 'overview' && !selectedVestId && (
                  <VestFleetPage
                    telemetry={telemetry}
                    connectionState={connectionState}
                    isConnecting={isConnecting}
                    isSimulatorActive={isSimulatorActive}
                    onSelectVest={(vestId) => setSelectedVestId(vestId)}
                    onConnectSerial={handleConnectSerial}
                    onDisconnectSerial={handleDisconnectSerial}
                    onConnectBLE={handleConnectBLE}
                    onDisconnectBLE={handleDisconnectBLE}
                    onToggleSimulator={handleToggleSimulator}
                    thresholds={thresholds}
                  />
                )}

                {activePage === 'overview' && selectedVestId && (
                  <OverviewPage
                    telemetry={telemetry}
                    breadcrumbs={breadcrumbs}
                    logs={logs}
                    connectionState={connectionState}
                    isConnecting={isConnecting}
                    onConnectSerial={handleConnectSerial}
                    onDisconnectSerial={handleDisconnectSerial}
                    onConnectBLE={handleConnectBLE}
                    onDisconnectBLE={handleDisconnectBLE}
                    isSimulatorActive={isSimulatorActive}
                    onToggleSimulator={handleToggleSimulator}
                    isMuted={isMuted}
                    onToggleMute={() => setIsMuted(!isMuted)}
                    currentScenario={currentScenario}
                    onSelectScenario={handleSelectScenario}
                    onSetPresetLocation={handleSetPresetLocation}
                    thresholds={thresholds}
                    theme={theme}
                  />
                )}

                {activePage === 'reports' && (
                  <ReportPage
                    telemetry={telemetry}
                    logs={logs}
                    currentScenario={currentScenario}
                    onExportCSV={handleExportCSV}
                    onToggleSimulator={handleToggleSimulator}
                    onGoOverview={() => {
                      setSelectedVestId(telemetry.id || 'VEST-01');
                      setActivePage('overview');
                    }}
                  />
                )}

                {activePage === 'history' && (
                  <HistoryPage
                    logs={logs}
                    onClearLogs={() => setLogs([])}
                    onExportCSV={handleExportCSV}
                    onToggleSimulator={handleToggleSimulator}
                  />
                )}

                {activePage === 'devices' && (
                  <DevicesPage
                    telemetry={telemetry}
                    connectionState={connectionState}
                  />
                )}

                {activePage === 'settings' && (
                  <SettingsPage
                    isMuted={isMuted}
                    onToggleMute={() => setIsMuted(!isMuted)}
                    theme={theme}
                    onToggleTheme={handleToggleTheme}
                    currentStatus={telemetry.status}
                    thresholds={thresholds}
                    onSaveThresholds={handleSaveThresholds}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
