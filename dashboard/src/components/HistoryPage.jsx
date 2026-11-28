import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  History,
  Search,
  Download,
  Trash2,
  ChevronDown,
  ChevronUp,
  Play,
  X
} from 'lucide-react';
import { SPRING_SNAPPY } from '../motionPresets';

function formatStatus(st) {
  if (st === 'KRITIS') return 'Critical';
  if (st === 'WASPADA') return 'Warning';
  if (st === 'AMAN') return 'Safe';
  return st || 'Standby';
}

export default function HistoryPage({ logs, onClearLogs, onExportCSV, onToggleSimulator }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedLog, setSelectedLog] = useState(null);
  const [page, setPage] = useState(1);
  const rowsPerPage = 20;

  useEffect(() => {
    if (!selectedLog) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedLog(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLog]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchStatus = statusFilter === 'ALL' || log.status === statusFilter;
      const q = searchTerm.toLowerCase();
      const matchSearch =
        q === '' ||
        log.timestamp?.toLowerCase().includes(q) ||
        String(log.seq).includes(q) ||
        log.status?.toLowerCase().includes(q) ||
        formatStatus(log.status).toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [logs, statusFilter, searchTerm]);

  const displayLogs = useMemo(() => [...filteredLogs].reverse(), [filteredLogs]);
  const totalPages = Math.max(1, Math.ceil(displayLogs.length / rowsPerPage));
  const paginatedLogs = displayLogs.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const filterTabs = [
    { id: 'ALL', label: 'All', count: logs.length },
    { id: 'AMAN', label: 'Safe', count: logs.filter((l) => l.status === 'AMAN').length },
    { id: 'WASPADA', label: 'Warning', count: logs.filter((l) => l.status === 'WASPADA').length },
    { id: 'KRITIS', label: 'Critical', count: logs.filter((l) => l.status === 'KRITIS').length },
  ];

  return (
    <div className="history-page-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Telemetry History</h2>
          <p className="page-subtitle">
            Recorded sensor readings and GPS positions from this session.
          </p>
        </div>
        <div className="header-action-group">
          <button type="button" className="btn-secondary" onClick={onExportCSV} disabled={logs.length === 0}>
            <Download size={16} aria-hidden="true" />
            <span>Export CSV ({logs.length})</span>
          </button>
          <button
            type="button"
            className="btn-danger-outline"
            disabled={logs.length === 0}
            onClick={() => {
              if (window.confirm('Clear all recorded telemetry logs from this session?')) {
                onClearLogs();
                setSelectedLog(null);
              }
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      <div className="card history-filter-card">
        <div className="filter-tabs-group" role="tablist" aria-label="Filter telemetry by status">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <motion.button
                type="button"
                role="tab"
                aria-selected={active}
                key={tab.id}
                whileTap={{ scale: 0.96 }}
                className={`filter-tab-btn ${active ? 'active' : ''}`}
                style={{ position: 'relative', background: active ? 'transparent' : undefined }}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
              >
                {active && (
                  <motion.span
                    layoutId="historyFilterPill"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '99px',
                      background: 'var(--primary-deep)',
                      zIndex: 0,
                    }}
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1 }}>{tab.label}</span>
                <span className="tab-count-pill" style={{ position: 'relative', zIndex: 1 }}>{tab.count}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="search-input-wrapper">
          <label htmlFor="history-search" className="sr-only">
            Search timestamp, packet sequence, or status
          </label>
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            id="history-search"
            type="text"
            className="search-input"
            placeholder="Search time or packet #..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="card table-container-card">
        <div className="table-wrapper">
          <table className="telemetry-table">
            <thead>
              <tr>
                <th style={{ width: '120px' }}>Status</th>
                <th style={{ width: '95px' }}>Risk</th>
                <th style={{ width: '105px' }}>Time</th>
                <th style={{ width: '75px' }}>Seq</th>
                <th>SpO₂</th>
                <th>Heart Rate</th>
                <th>Waist Water</th>
                <th>Neck Water</th>
                <th>GPS Coordinates</th>
                <th style={{ textAlign: 'center', width: '80px' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="table-empty-cell">
                    <History size={28} color="var(--text-muted)" style={{ margin: '0 auto 0.6rem' }} aria-hidden="true" />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                      {logs.length === 0
                        ? 'No packets recorded yet. Start Demo Sim or connect a DROWNT vest.'
                        : 'No packets match the current filter or search query.'}
                    </p>
                    {logs.length === 0 && onToggleSimulator && (
                      <button type="button" className="btn btn-primary" onClick={onToggleSimulator}>
                        <Play size={14} aria-hidden="true" />
                        <span>Start Demo Sim</span>
                      </button>
                    )}
                    {logs.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          setStatusFilter('ALL');
                          setSearchTerm('');
                        }}
                      >
                        Reset Filter
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((row, idx) => {
                  const isKritis = row.status === 'KRITIS';
                  const isWaspada = row.status === 'WASPADA';
                  const isExpanded = selectedLog?.seq === row.seq;
                  return (
                    <tr
                      key={`${row.seq}-${idx}`}
                      className={`table-row ${isKritis ? 'row-crit' : isWaspada ? 'row-warn' : ''}`}
                      onClick={() => setSelectedLog(isExpanded ? null : row)}
                    >
                      <td>
                        <span className={`badge ${isKritis ? 'badge-crit' : isWaspada ? 'badge-warn' : 'badge-safe'}`}>
                          {formatStatus(row.status)}
                        </span>
                      </td>
                      <td className="font-mono font-bold">
                        <span style={{ color: isKritis ? 'var(--status-crit)' : isWaspada ? 'var(--status-warn)' : 'var(--accent-mint)' }}>
                          {row.riskScore}%
                        </span>
                      </td>
                      <td className="font-mono text-muted">{row.timestamp}</td>
                      <td className="font-mono">#{row.seq}</td>
                      <td className="font-mono">{row.spo2 > 0 ? `${row.spo2}%` : '--'}</td>
                      <td className="font-mono">{row.heartRate > 0 ? `${row.heartRate} BPM` : '--'}</td>
                      <td className="font-mono">{row.waistWater != null ? `${Number(row.waistWater).toFixed(1)}%` : '--'}</td>
                      <td className="font-mono">{row.neckWater != null ? `${Number(row.neckWater).toFixed(1)}%` : '--'}</td>
                      <td className="font-mono text-muted" style={{ fontSize: '0.8rem' }}>
                        {row.latitude ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}` : 'No GPS'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn-icon-subtle"
                          aria-label={isExpanded ? `Close packet ${row.seq} details` : `Inspect packet ${row.seq}`}
                          aria-expanded={isExpanded}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(isExpanded ? null : row);
                          }}
                        >
                          {isExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="table-pagination-bar">
            <span className="pagination-info">
              Showing {(page - 1) * rowsPerPage + 1} to {Math.min(page * rowsPerPage, displayLogs.length)} of {displayLogs.length} packets
            </span>
            <div className="pagination-controls">
              <button type="button" className="btn-pagination" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span className="pagination-current font-mono">
                {page} / {totalPages}
              </span>
              <button type="button" className="btn-pagination" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedLog && (
          <motion.section
            key={`detail-${selectedLog.seq}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={SPRING_SNAPPY}
            aria-label={`Packet ${selectedLog.seq} inspection`}
            className="card packet-detail-card"
          >
            <div className="detail-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <h3 className="detail-title">Packet #{selectedLog.seq} Inspector</h3>
                <span
                  className={`badge ${
                    selectedLog.status === 'KRITIS'
                      ? 'badge-crit'
                      : selectedLog.status === 'WASPADA'
                      ? 'badge-warn'
                      : 'badge-safe'
                  }`}
                >
                  {formatStatus(selectedLog.status)}
                </span>
              </div>
              <button
                type="button"
                className="btn-icon-subtle"
                onClick={() => setSelectedLog(null)}
                aria-label="Close packet inspector"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="detail-grid">
              <div className="detail-metric">
                <span className="lbl">Arrival time</span>
                <span className="val font-mono">{selectedLog.timestamp}</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">Risk index</span>
                <span className="val font-mono">{selectedLog.riskScore}%</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">Blood oxygen (SpO₂)</span>
                <span className="val font-mono">{selectedLog.spo2}%</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">Heart rate (PPG)</span>
                <span className="val font-mono">{selectedLog.heartRate} BPM</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">Waist water sensor</span>
                <span className="val font-mono">{selectedLog.waistWater}%</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">Neck water sensor</span>
                <span className="val font-mono">{selectedLog.neckWater}%</span>
              </div>
              <div className="detail-metric">
                <span className="lbl">TinyML probabilities</span>
                <span className="val font-mono" style={{ fontSize: '0.825rem' }}>
                  Safe: {(selectedLog.probAman * 100).toFixed(0)}% | Warning: {(selectedLog.probWaspada * 100).toFixed(0)}% | Critical: {(selectedLog.probKritis * 100).toFixed(0)}%
                </span>
              </div>
              <div className="detail-metric">
                <span className="lbl">GPS position &amp; satellites</span>
                <span className="val font-mono" style={{ fontSize: '0.825rem' }}>
                  {selectedLog.latitude?.toFixed(6)}, {selectedLog.longitude?.toFixed(6)} ({selectedLog.satellites || 0} Sats)
                </span>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
