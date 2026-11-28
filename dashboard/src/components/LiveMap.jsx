import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import { AnimatePresence, motion } from 'motion/react';
import L from 'leaflet';
import {
  Navigation,
  Satellite,
  Route,
  LocateFixed,
  MapPin,
  ExternalLink,
  Compass,
  Clock,
  Ruler,
  Waves
} from 'lucide-react';
import { SPRING_SNAPPY } from '../motionPresets';

const PRESETS = [
  {
    label: 'UI Lake',
    victim: [-6.3627, 106.8272],
    hub: [-6.3646, 106.8245],
  },
  {
    label: 'Ancol Beach',
    victim: [-6.1158, 106.8155],
    hub: [-6.1215, 106.8210],
  },
  {
    label: 'Thousand Islands',
    victim: [-5.8500, 106.5800],
    hub: [-5.8620, 106.5920],
  },
];

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(a, b) {
  const R = 6371000;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function computeBearing(a, b) {
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const dLng = toRad(b[1] - a[1]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * (180 / Math.PI) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(deg / 45) % 8];
  return { deg: Math.round(deg), cardinal };
}

function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '--';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '--';
  if (seconds < 60) return '< 1 min';
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function MapCameraController({ position, hubPos, showRoute, fitTrigger }) {
  const map = useMap();

  useEffect(() => {
    if (showRoute && hubPos && position) {
      const bounds = L.latLngBounds([hubPos, position]);
      map.fitBounds(bounds, { padding: [54, 54], maxZoom: 17, animate: true });
    } else if (position && position[0] && position[1]) {
      map.panTo(position, { animate: true, duration: 0.7 });
    }
  }, [fitTrigger, showRoute, map]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!showRoute && position && position[0] && position[1]) {
      map.panTo(position, { animate: true, duration: 0.7 });
    }
  }, [position, showRoute, map]);

  return null;
}

function MapClickHandler({ isPickingHub, onPickHub }) {
  useMapEvents({
    click(e) {
      if (isPickingHub) {
        onPickHub([e.latlng.lat, e.latlng.lng]);
      }
    },
  });
  return null;
}

function createVictimMarker(status) {
  const isCrit = status === 'KRITIS';
  const isWarn = status === 'WASPADA';
  const color = isCrit ? '#A3280B' : isWarn ? '#8A4B00' : '#164A39';

  return L.divIcon({
    className: 'custom-sar-marker',
    html: `
      <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        ${
          isCrit
            ? `<div style="position: absolute; width: 30px; height: 30px; border-radius: 50%; background: ${color}; opacity: 0.28; animation: pulse-crit 1.6s infinite;"></div>`
            : ''
        }
        <div style="width: 16px; height: 16px; border-radius: 50%; background: ${color}; border: 2.5px solid #FFFFFF; box-shadow: 0 2px 6px rgba(0,0,0,0.3); z-index: 2;"></div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function createHubMarker() {
  return L.divIcon({
    className: 'custom-hub-marker',
    html: `
      <div style="width: 28px; height: 28px; border-radius: 9px; background: #133E32; color: #FFFFFF; border: 2.5px solid #FFFFFF; box-shadow: 0 3px 10px rgba(19,62,50,0.45); display: flex; align-items: center; justify-content: center; font-family: 'IBM Plex Sans', sans-serif; font-size: 11px; font-weight: 700;">
        H
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function LiveMap({ telemetry, breadcrumbs, onSetPresetLocation }) {
  const currentPos = useMemo(
    () => [telemetry.latitude, telemetry.longitude],
    [telemetry.latitude, telemetry.longitude]
  );

  const [hubPos, setHubPos] = useState(PRESETS[0].hub);
  const [hubLabel, setHubLabel] = useState('SAR Hub (Demo)');
  const [showRoute, setShowRoute] = useState(true);
  const [routeMode, setRouteMode] = useState('road'); // 'road' | 'water'
  const [isPickingHub, setIsPickingHub] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState(null);
  const [fitTrigger, setFitTrigger] = useState(0);

  const [roadRoute, setRoadRoute] = useState(null); // { coords, distance, duration, waterLeg }
  const [routeState, setRouteState] = useState('idle'); // 'idle' | 'loading' | 'ok' | 'fallback'
  const lastFetchedRef = useRef({ hub: null, victim: null });

  const victimIcon = useMemo(() => createVictimMarker(telemetry.status), [telemetry.status]);
  const hubIcon = useMemo(() => createHubMarker(), []);
  const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  const directDistance = useMemo(() => haversineMeters(hubPos, currentPos), [hubPos, currentPos]);
  const bearing = useMemo(() => computeBearing(hubPos, currentPos), [hubPos, currentPos]);

  useEffect(() => {
    if (!geoMessage) return;
    const t = setTimeout(() => setGeoMessage(null), 4000);
    return () => clearTimeout(t);
  }, [geoMessage]);

  useEffect(() => {
    if (!showRoute || routeMode !== 'road') return;

    const prev = lastFetchedRef.current;
    const hubMoved = !prev.hub || haversineMeters(prev.hub, hubPos) > 20;
    const victimMoved = !prev.victim || haversineMeters(prev.victim, currentPos) > 20;
    if (!hubMoved && !victimMoved && roadRoute) return;

    const controller = new AbortController();
    const url = `https://router.project-osrm.org/route/v1/driving/${hubPos[1]},${hubPos[0]};${currentPos[1]},${currentPos[0]}?overview=full&geometries=geojson`;

    let cancelled = false;

    async function fetchRoute() {
      setRouteState('loading');
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('OSRM unavailable');
        const data = await res.json();
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) {
          throw new Error('No road route');
        }
        if (cancelled) return;

        const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        const roadEnd = coords[coords.length - 1];
        const waterGap = haversineMeters(roadEnd, currentPos);

        lastFetchedRef.current = { hub: hubPos, victim: currentPos };
        setRoadRoute({
          coords,
          distance: route.distance + (waterGap > 25 ? waterGap : 0),
          duration: route.duration + (waterGap > 25 ? waterGap / 1.5 : 0),
          waterLeg: waterGap > 25 ? [roadEnd, currentPos] : null,
          waterGap: waterGap > 25 ? waterGap : 0,
        });
        setRouteState('ok');
      } catch (err) {
        if (err.name === 'AbortError' || cancelled) return;
        setRoadRoute(null);
        setRouteState('fallback');
      }
    }

    fetchRoute();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [showRoute, routeMode, hubPos, currentPos]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is not supported by this browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextHub = [pos.coords.latitude, pos.coords.longitude];
        setHubPos(nextHub);
        setHubLabel('Hub Device GPS');
        setShowRoute(true);
        setIsPickingHub(false);
        setIsLocating(false);
        setFitTrigger((n) => n + 1);
      },
      () => {
        setIsLocating(false);
        setGeoMessage('Location access denied. Click "Set Hub" and pick a point on the map.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePickHub = (coords) => {
    setHubPos(coords);
    setHubLabel('SAR Hub (Manual)');
    setIsPickingHub(false);
    setShowRoute(true);
    setFitTrigger((n) => n + 1);
  };

  const handlePresetClick = (preset) => {
    onSetPresetLocation(preset.victim[0], preset.victim[1]);
    setHubPos(preset.hub);
    setHubLabel(`${preset.label} Hub`);
    setFitTrigger((n) => n + 1);
  };

  const statusText =
    telemetry.status === 'KRITIS'
      ? 'Critical'
      : telemetry.status === 'WASPADA'
      ? 'Warning'
      : telemetry.status === 'AMAN'
      ? 'Safe'
      : 'Standby';

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${hubPos[0]},${hubPos[1]}&destination=${currentPos[0]},${currentPos[1]}&travelmode=driving`;

  const displayDistance =
    routeMode === 'road' && routeState === 'ok' && roadRoute
      ? roadRoute.distance
      : directDistance;
  // Boat / rescue swim fallback speed ~ 5 m/s (~18 km/h rubber boat)
  const displayDuration =
    routeMode === 'road' && routeState === 'ok' && roadRoute
      ? roadRoute.duration
      : directDistance / 5;

  const isDirectWater = routeMode === 'water' || routeState === 'fallback' || !roadRoute;

  return (
    <section
      aria-label="Victim GPS location and rescue route map"
      className="card"
      style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <div
        style={{
          padding: '0.8rem 1.1rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.55rem',
          background: 'var(--bg-surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Navigation size={17} color="var(--accent-mint)" aria-hidden="true" />
          <h2 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            GPS &amp; Rescue Route
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.76rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--text-secondary)' }}>
            <Satellite size={14} color="var(--accent-mint)" aria-hidden="true" />
            <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
              {telemetry.satellites > 0 ? `${telemetry.satellites} sat` : '--'}
            </strong>
          </div>

          <div
            className="font-mono"
            style={{
              background: 'var(--bg-app)',
              padding: '0.24rem 0.52rem',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {telemetry.latitude.toFixed(5)}, {telemetry.longitude.toFixed(5)}
          </div>

          <button
            type="button"
            className={`map-tool-btn ${showRoute ? 'active' : ''}`}
            onClick={() => {
              setShowRoute((v) => !v);
              setFitTrigger((n) => n + 1);
            }}
            title="Show or hide rescue route from Hub to victim"
          >
            <Route size={13} aria-hidden="true" />
            <span>Route</span>
          </button>

          <button
            type="button"
            className="map-tool-btn"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            title="Use current Hub device GPS location"
          >
            <LocateFixed size={13} aria-hidden="true" />
            <span>{isLocating ? '...' : 'Hub GPS'}</span>
          </button>

          <button
            type="button"
            className={`map-tool-btn ${isPickingHub ? 'active-orange' : ''}`}
            onClick={() => setIsPickingHub((v) => !v)}
            title="Click anywhere on the map to move the SAR Hub pin"
          >
            <MapPin size={13} aria-hidden="true" />
            <span>Set Hub</span>
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="map-tool-btn"
            title="Open turn-by-turn directions in Google Maps"
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span>GMaps</span>
          </a>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: '390px',
          position: 'relative',
          cursor: isPickingHub ? 'crosshair' : 'default',
        }}
      >
        <MapContainer
          center={currentPos}
          zoom={16}
          scrollWheelZoom={true}
          style={{ width: '100%', height: '100%', minHeight: '390px' }}
        >
          <TileLayer
            key={tileUrl}
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url={tileUrl}
          />

          <MapClickHandler isPickingHub={isPickingHub} onPickHub={handlePickHub} />

          {breadcrumbs.length > 1 && (
            <Polyline
              positions={breadcrumbs}
              pathOptions={{
                color: telemetry.status === 'KRITIS' ? '#A3280B' : '#164A39',
                weight: 2.5,
                opacity: 0.55,
                dashArray: '4, 8',
              }}
            />
          )}

          {showRoute && !isDirectWater && roadRoute && (
            <>
              <Polyline
                positions={roadRoute.coords}
                pathOptions={{
                  color: '#EE6C1E',
                  weight: 4.5,
                  opacity: 0.92,
                }}
              />
              {roadRoute.waterLeg && (
                <Polyline
                  positions={roadRoute.waterLeg}
                  pathOptions={{
                    color: '#3BA38E',
                    weight: 3.5,
                    opacity: 0.95,
                    dashArray: '7, 7',
                  }}
                />
              )}
            </>
          )}

          {showRoute && isDirectWater && (
            <Polyline
              positions={[hubPos, currentPos]}
              pathOptions={{
                color: '#EE6C1E',
                weight: 3.5,
                opacity: 0.9,
                dashArray: '8, 8',
              }}
            />
          )}

          {showRoute && (
            <Marker position={hubPos} icon={hubIcon}>
              <Popup>
                <div style={{ fontSize: '0.8rem', lineHeight: 1.45, color: 'var(--text-primary)' }}>
                  <strong style={{ color: '#133E32' }}>{hubLabel}</strong>
                  <br />
                  Lat: {hubPos[0].toFixed(5)}, Lng: {hubPos[1].toFixed(5)}
                </div>
              </Popup>
            </Marker>
          )}

          <Marker position={currentPos} icon={victimIcon}>
            <Popup>
              <div style={{ fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--text-primary)' }}>
                <strong style={{ color: telemetry.status === 'KRITIS' ? '#A3280B' : '#164A39' }}>
                  {telemetry.id}: {statusText}
                </strong>
                <br />
                Risk: {telemetry.riskScore}% | SpO₂: {telemetry.spo2}% | HR: {telemetry.heartRate} BPM
                <br />
                Lat: {telemetry.latitude.toFixed(5)}, Lng: {telemetry.longitude.toFixed(5)}
              </div>
            </Popup>
          </Marker>

          <MapCameraController
            position={currentPos}
            hubPos={hubPos}
            showRoute={showRoute}
            fitTrigger={fitTrigger}
          />
        </MapContainer>

        {/* <div className="map-presets-bar">
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Presets:</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className="btn btn-outline"
              style={{ padding: '0.26rem 0.55rem', fontSize: '0.72rem', minHeight: '28px' }}
            >
              {preset.label}
            </button>
          ))}
        </div> */}

        <AnimatePresence>
          {(isPickingHub || geoMessage) && (
            <motion.div
              key="map-hint"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={SPRING_SNAPPY}
              className="map-pick-banner"
            >
              {geoMessage || 'Click anywhere on the map to set the SAR Hub position.'}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showRoute && (
            <motion.div
              key="route-hud"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={SPRING_SNAPPY}
              className="map-route-hud"
            >
              <div className="map-route-metrics">
                <div className="map-route-metric">
                  <Ruler size={13} color="var(--accent-orange-text)" aria-hidden="true" />
                  <strong className="font-mono">{formatDistance(displayDistance)}</strong>
                </div>
                <div className="map-route-metric">
                  <Clock size={13} color="var(--accent-mint)" aria-hidden="true" />
                  <strong className="font-mono">
                    {routeState === 'loading' && routeMode === 'road' ? '...' : formatDuration(displayDuration)}
                  </strong>
                </div>
                <div className="map-route-metric">
                  <Compass size={13} color="var(--primary-deep)" aria-hidden="true" />
                  <strong className="font-mono">
                    {bearing.deg}° {bearing.cardinal}
                  </strong>
                </div>
              </div>

              <div className="map-route-mode-group">
                <button
                  type="button"
                  className={`map-mode-pill ${routeMode === 'road' ? 'active' : ''}`}
                  onClick={() => setRouteMode('road')}
                >
                  <Route size={12} aria-hidden="true" />
                  <span>{roadRoute?.waterLeg && routeMode === 'road' ? 'Road + Water' : 'Road'}</span>
                </button>
                <button
                  type="button"
                  className={`map-mode-pill ${routeMode === 'water' ? 'active' : ''}`}
                  onClick={() => setRouteMode('water')}
                >
                  <Waves size={12} aria-hidden="true" />
                  <span>Direct Water</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
