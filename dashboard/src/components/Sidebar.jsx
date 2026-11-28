import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutGrid,
  FileText,
  History,
  Cpu,
  Settings,
  PanelLeftClose
} from 'lucide-react';
import { SPRING_SNAPPY } from '../motionPresets';

export default function Sidebar({
  activePage,
  setActivePage,
  isCollapsed,
  setIsCollapsed,
  connectionState,
  currentStatus,
  packetCount,
  isMobileOpen,
  setIsMobileOpen
}) {
  useEffect(() => {
    if (!isMobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen, setIsMobileOpen]);

  const navItems = [
    { id: 'overview', label: 'Monitor', icon: LayoutGrid, badge: null },
    { id: 'reports', label: 'Reports', icon: FileText, badge: currentStatus === 'KRITIS' ? '!' : null },
    { id: 'history', label: 'History', icon: History, badge: packetCount > 0 ? packetCount : null },
    { id: 'devices', label: 'Hardware', icon: Cpu, badge: connectionState?.connected ? 'ON' : null },
    { id: 'settings', label: 'Settings', icon: Settings, badge: null },
  ];

  const handleNavClick = (id) => {
    setActivePage(id);
    if (setIsMobileOpen) setIsMobileOpen(false);
  };

  return (
    <>
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="sidebar-backdrop"
            onClick={() => setIsMobileOpen(false)}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={{ opacity: 0 }}
        animate={{
          opacity: 1,
          width: isCollapsed ? 78 : 232,
        }}
        transition={SPRING_SNAPPY}
        aria-label="Primary navigation"
        className={`sidebar-container ${isCollapsed ? 'collapsed' : ''} ${isMobileOpen ? 'mobile-open' : ''}`}
      >
        <div className="sidebar-header">
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            className="sidebar-brand-btn"
            onClick={() => handleNavClick('overview')}
            aria-label="DROWNT, return to Monitor"
          >
            <motion.div layout className="brand-title">
              {isCollapsed ? (
                <>
                  DR<span className="brand-accent">.</span>
                </>
              ) : (
                <>
                  DROWN<span className="brand-accent">T</span>
                </>
              )}
            </motion.div>
            <AnimatePresence initial={false}>
              {!isCollapsed && (
                <motion.div
                  key="brand-sub"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="brand-subtitle"
                >
                  Group 33 FTUI
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>
        </div>

        <nav className="sidebar-nav" aria-label="Page navigation">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <motion.button
                type="button"
                key={item.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.04, ...SPRING_SNAPPY }}
                whileHover={{ x: isCollapsed ? 0 : 4, scale: isCollapsed ? 1.06 : 1 }}
                whileTap={{ scale: 0.95 }}
                className={`nav-item ${isActive ? 'active' : ''}`}
                style={{ position: 'relative', background: 'transparent', boxShadow: 'none' }}
                onClick={() => handleNavClick(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-label={isCollapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebarActivePill"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '12px',
                      background: 'var(--sidebar-active-bg)',
                      boxShadow: '0 6px 16px rgba(0, 0, 0, 0.18)',
                      zIndex: 0,
                    }}
                  />
                )}
                <Icon size={19} aria-hidden="true" style={{ position: 'relative', zIndex: 1, flexShrink: 0 }} />
                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.span
                      key={`lbl-${item.id}`}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.16 }}
                      style={{ position: 'relative', zIndex: 1 }}
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
                {!isCollapsed && item.badge && (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className={`nav-badge ${item.badge === '!' ? 'badge-alert' : ''}`}
                    style={{ position: 'relative', zIndex: 1 }}
                  >
                    {item.badge}
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <AnimatePresence initial={false}>
            {!isCollapsed && (
              <motion.div
                key="sidebar-footer"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16 }}
                className="sidebar-footer"
              >
                <strong>Group 33</strong>
                <span>Computer Eng. UI</span>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            className="collapse-toggle-btn"
            onClick={() => setIsCollapsed(!isCollapsed)}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
          >
            <motion.span
              animate={{ rotate: isCollapsed ? 180 : 0 }}
              transition={SPRING_SNAPPY}
              style={{ display: 'inline-flex', alignItems: 'center' }}
            >
              <PanelLeftClose size={18} aria-hidden="true" />
            </motion.span>
            {!isCollapsed && <span>Collapse</span>}
          </motion.button>
        </div>
      </motion.aside>
    </>
  );
}
