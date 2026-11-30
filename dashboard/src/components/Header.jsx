import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Menu,
  Download,
  Sun,
  Moon,
  AlertTriangle,
  ArrowLeft
} from 'lucide-react';
import { SPRING_SNAPPY } from '../motionPresets';

export default function Header({
  activePage,
  selectedVestId,
  onBackToFleet,
  onToggleMobileSidebar,
  connectionState,
  isSimulatorActive,
  onExportCSV,
  currentStatus,
  packetCount,
  theme,
  onToggleTheme
}) {
  const isKritis = currentStatus === 'KRITIS';

  const pageNames = {
    overview: selectedVestId ? `Monitor · ${selectedVestId}` : 'Life Vests',
    reports: 'Reports',
    history: 'History',
    devices: 'Hardware & Sensors',
    settings: 'Settings',
  };

  return (
    <>
      <AnimatePresence>
        {isKritis && (
          <motion.div
            key="emergency-banner"
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={SPRING_SNAPPY}
            className="emergency-alert-banner"
            role="alert"
          >
            <div className="banner-content">
              <AlertTriangle size={18} aria-hidden="true" />
              <span>
                <strong>Emergency:</strong> Neck water sensor triggered or SpO₂ dropped below safe limit.
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="topbar-container">
        <div className="topbar-left">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            className="mobile-menu-btn"
            onClick={onToggleMobileSidebar}
            aria-label="Open navigation menu"
          >
            <Menu size={18} aria-hidden="true" />
            <span>Menu</span>
          </motion.button>
          {activePage === 'overview' && selectedVestId && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              className="btn-back-fleet"
              onClick={onBackToFleet}
              aria-label="Back to all life vests"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Vests</span>
            </motion.button>
          )}
          <motion.h1
            key={`${activePage}-${selectedVestId || 'fleet'}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="topbar-page-title"
          >
            {pageNames[activePage] || 'Life Vests'}
          </motion.h1>
        </div>

        <div className="topbar-right">
          <div className="status-pill-top">
            <span
              className={`status-dot ${connectionState.connected ? 'is-live' : isSimulatorActive ? 'is-sim' : ''}`}
              aria-hidden="true"
            />
            <span>
              {connectionState.connected
                ? connectionState.ble
                  ? 'BLE'
                  : 'USB'
                : isSimulatorActive
                ? 'Simulation'
                : 'Standby'}
            </span>
            <span className="font-mono" style={{ opacity: 0.75 }}>
              {packetCount} pkt
            </span>
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.93 }}
            transition={SPRING_SNAPPY}
            onClick={onToggleTheme}
            className="icon-btn"
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.93 }}
            transition={SPRING_SNAPPY}
            onClick={onExportCSV}
            className="icon-btn"
            title="Download CSV"
            aria-label="Download CSV data"
          >
            <Download size={17} aria-hidden="true" />
          </motion.button>
        </div>
      </header>
    </>
  );
}
