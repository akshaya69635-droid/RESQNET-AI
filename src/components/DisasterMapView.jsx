import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, MapPin, ShieldAlert } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber } from '../utils/geo.js';

/**
 * Builds a DOM element safely using textContent (no raw HTML interpolation / XSS risk).
 */
function buildSafePopupNode(title, lines, note) {
  const root = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = title;
  root.appendChild(heading);

  lines.forEach((line) => {
    root.appendChild(document.createElement('br'));
    const span = document.createElement('span');
    span.textContent = line;
    root.appendChild(span);
  });

  if (note) {
    root.appendChild(document.createElement('br'));
    const em = document.createElement('em');
    em.textContent = note;
    root.appendChild(em);
  }
  return root;
}

const ALLOWED_MARKER_SYMBOLS = new Set(['!', 'W', 'S', 'V']);

function makeMarkerIcon(color, symbol, shape = 'circle', pulse = false) {
  const safeSymbol = ALLOWED_MARKER_SYMBOLS.has(symbol) ? symbol : '?';
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#94a3b8';

  const outer = document.createElement('div');
  outer.style.width = '26px';
  outer.style.height = '26px';
  outer.style.borderRadius = shape === 'square' ? '6px' : shape === 'diamond' ? '4px' : '999px';
  outer.style.background = safeColor;
  outer.style.border = '2px solid #070d19';
  outer.style.boxShadow = `0 0 0 2px ${safeColor}66, 0 4px 10px rgba(0,0,0,0.6)`;
  outer.style.display = 'flex';
  outer.style.alignItems = 'center';
  outer.style.justifyContent = 'center';
  outer.style.color = '#070d19';
  outer.style.fontWeight = '800';
  outer.style.fontSize = '11px';
  outer.style.transform = shape === 'diamond' ? 'rotate(45deg)' : 'none';
  if (pulse) {
    outer.style.animation = 'pulseAnim 1.4s infinite';
  }

  const inner = document.createElement('span');
  inner.style.transform = shape === 'diamond' ? 'rotate(-45deg)' : 'none';
  inner.textContent = safeSymbol;
  outer.appendChild(inner);

  return L.divIcon({
    className: 'resqnet-map-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: outer.outerHTML,
  });
}

export default function DisasterMapView({
  state,
  compact = false,
  onToggleRoadBlock,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layersRef = useRef(null);

  const [selectedItem, setSelectedItem] = useState(null);
  const [visibleLayers, setVisibleLayers] = useState({
    disasters: true,
    warehouses: true,
    shelters: true,
    vehicles: true,
    roads: true,
    routes: true,
  });

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [17.392, 78.4867],
      zoom: compact ? 11 : 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layersRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, [compact]);

  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

    const nodeMap = new Map((state.roadNodes || []).map((n) => [n.id, n]));

    if (visibleLayers.roads) {
      (state.roadEdges || []).forEach((edge) => {
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);
        if (!from || !to) return;

        const polyline = L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          edge.blocked
            ? { color: '#ef4444', weight: 3.5, dashArray: '6, 6', opacity: 0.9 }
            : { color: '#334155', weight: 2, opacity: 0.55 }
        );

        polyline.on('click', () => {
          setSelectedItem({ kind: 'road', data: edge });
        });
        polyline.bindTooltip(
          `${edge.roadName} (${edge.blocked ? 'BLOCKED' : `${edge.distanceKm} km`})`,
          { sticky: true }
        );
        polyline.addTo(group);
      });
    }

    if (visibleLayers.routes) {
      (state.vehicles || []).forEach((veh) => {
        if ((veh.status === 'en_route' || veh.status === 'assigned') && veh.assignedRoute?.waypoints?.length) {
          const coords = veh.assignedRoute.waypoints.map((wp) => [wp.lat, wp.lng]);
          const routeLine = L.polyline(coords, {
            color: '#06b6d4',
            weight: 4.5,
            opacity: 0.92,
          });
          routeLine.bindTooltip(
            `Optimized Route: ${veh.name} -> ${veh.assignedDestinationName} (${veh.assignedRoute.distanceKm} km, Risk ${veh.assignedRoute.avgRiskScore})`
          );
          routeLine.addTo(group);
        }
      });
    }

    if (visibleLayers.disasters) {
      (state.disasters || []).forEach((dis) => {
        const color =
          dis.severity === 'Critical'
            ? '#ef4444'
            : dis.severity === 'High'
              ? '#f59e0b'
              : '#3b82f6';
        L.circle([dis.lat, dis.lng], {
          radius: Math.max(600, Math.min(2200, (dis.estimatedAffectedPop || 2000) * 0.1)),
          color,
          fillColor: color,
          fillOpacity: 0.16,
          weight: 1.5,
        }).addTo(group);

        const marker = L.marker([dis.lat, dis.lng], {
          icon: makeMarkerIcon(color, '!', 'circle', dis.severity === 'Critical'),
          title: dis.name,
        });
        marker.on('click', () => setSelectedItem({ kind: 'disaster', data: dis }));
        marker.bindPopup(
          buildSafePopupNode(
            dis.name,
            [
              `Severity: ${dis.severity || 'Assessed'}`,
              `Affected: ${formatNumber(dis.estimatedAffectedPop)}`,
            ],
            'Simulated Disaster Zone'
          )
        );
        marker.addTo(group);
      });
    }

    if (visibleLayers.warehouses) {
      (state.warehouses || []).forEach((wh) => {
        const marker = L.marker([wh.lat, wh.lng], {
          icon: makeMarkerIcon('#06b6d4', 'W', 'square'),
          title: wh.name,
        });
        marker.on('click', () => setSelectedItem({ kind: 'warehouse', data: wh }));
        marker.bindPopup(
          buildSafePopupNode(
            wh.name,
            [`Food: ${formatNumber(wh.inventory.food)} | Water: ${formatNumber(wh.inventory.water)}`],
            'Simulated Depot'
          )
        );
        marker.addTo(group);
      });
    }

    if (visibleLayers.shelters) {
      (state.shelters || []).forEach((sh) => {
        const marker = L.marker([sh.lat, sh.lng], {
          icon: makeMarkerIcon('#10b981', 'S', 'diamond'),
          title: sh.name,
        });
        marker.on('click', () => setSelectedItem({ kind: 'shelter', data: sh }));
        marker.bindPopup(
          buildSafePopupNode(
            sh.name,
            [`Occupancy: ${formatNumber(sh.currentOccupancy)} / ${formatNumber(sh.capacityPop)}`],
            'Simulated Shelter'
          )
        );
        marker.addTo(group);
      });
    }

    if (visibleLayers.vehicles) {
      (state.vehicles || []).forEach((veh) => {
        const color =
          veh.status === 'en_route'
            ? '#3b82f6'
            : veh.status === 'blocked_hold'
              ? '#ef4444'
              : '#94a3b8';
        const marker = L.marker([veh.lat, veh.lng], {
          icon: makeMarkerIcon(color, 'V', 'circle', veh.status === 'en_route'),
          title: veh.name,
        });
        marker.on('click', () => setSelectedItem({ kind: 'vehicle', data: veh }));
        marker.bindPopup(
          buildSafePopupNode(
            `${veh.name} (${veh.type})`,
            [
              `Status: ${veh.status}`,
              veh.assignedDestinationName
                ? `Dest: ${veh.assignedDestinationName} (ETA ${veh.etaMinutes}m)`
                : 'Standby',
            ],
            'Simulated Vehicle Telemetry'
          )
        );
        marker.addTo(group);
      });
    }
  }, [state.disasters, state.warehouses, state.shelters, state.vehicles, state.roadEdges, state.roadNodes, visibleLayers]);

  const toggleLayer = (key) => {
    setVisibleLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div>
      {!compact && (
        <div
          className="alert-banner"
          style={{ borderColor: 'rgba(6,182,212,0.35)', background: 'rgba(6,182,212,0.08)', color: '#a5f3fc' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={15} aria-hidden="true" />
            <span>
              <strong>Live Operational Map (Hyderabad Flood Scenario):</strong> All disaster zones, depots, shelters, and vehicle movements are <strong>simulated telemetry</strong> overlaid on OpenStreetMap. Click any marker or road corridor for details.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Map Layer Toggles">
            {Object.entries(visibleLayers).map(([k, on]) => (
              <button
                key={k}
                type="button"
                className={`btn ${on ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11, textTransform: 'capitalize' }}
                aria-pressed={on}
                onClick={() => toggleLayer(k)}
              >
                <Layers size={11} aria-hidden="true" />
                {k}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={compact ? '' : 'grid-2'} style={!compact ? { gridTemplateColumns: '2.2fr 1fr' } : undefined}>
        <div className="card" style={{ padding: 10 }}>
          <div
            ref={mapContainerRef}
            role="region"
            aria-label="Hyderabad Live Disaster Operations Map"
            style={{ width: '100%', height: compact ? 340 : 540, borderRadius: 8 }}
          />
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 14,
              marginTop: 10,
              fontSize: 11.5,
              color: 'var(--text-secondary)',
            }}
          >
            <span><strong style={{ color: '#ef4444' }} aria-hidden="true">●</strong> Disaster Zone</span>
            <span><strong style={{ color: '#06b6d4' }} aria-hidden="true">■</strong> Warehouse Depot</span>
            <span><strong style={{ color: '#10b981' }} aria-hidden="true">◆</strong> Emergency Shelter</span>
            <span><strong style={{ color: '#3b82f6' }} aria-hidden="true">●</strong> En-Route Vehicle</span>
            <span><strong style={{ color: '#06b6d4' }} aria-hidden="true">━━</strong> Optimized Route</span>
            <span><strong style={{ color: '#ef4444' }} aria-hidden="true">╌╌</strong> Blocked Road</span>
          </div>
        </div>

        {!compact && (
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Selected Entity Telemetry</h2>
              {selectedItem && <StatusBadge value={selectedItem.kind} />}
            </div>

            {!selectedItem ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                Select any disaster marker, warehouse, shelter, vehicle, or road segment on the map to inspect real-time telemetry and controls.
              </div>
            ) : selectedItem.kind === 'road' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                <div style={{ fontWeight: 600 }}>{selectedItem.data.roadName}</div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {selectedItem.data.id} · {selectedItem.data.distanceKm} km · Base {selectedItem.data.baseTimeMin} min
                </div>
                <div>
                  Status:{' '}
                  <StatusBadge
                    value={selectedItem.data.blocked ? 'Critical' : 'success'}
                    label={selectedItem.data.blocked ? 'BLOCKED' : 'OPEN'}
                  />
                </div>
                {selectedItem.data.blockReason && (
                  <div style={{ color: '#fecaca', fontSize: 12 }}>Reason: {selectedItem.data.blockReason}</div>
                )}
                {onToggleRoadBlock && (
                  <button
                    type="button"
                    className={`btn ${selectedItem.data.blocked ? 'btn-success' : 'btn-danger'}`}
                    onClick={() => {
                      onToggleRoadBlock(selectedItem.data.id);
                      setSelectedItem((prev) =>
                        prev
                          ? { ...prev, data: { ...prev.data, blocked: !prev.data.blocked } }
                          : null
                      );
                    }}
                  >
                    <ShieldAlert size={13} aria-hidden="true" />
                    {selectedItem.data.blocked ? 'Reopen Road & Reroute' : 'Block Road & Reroute'}
                  </button>
                )}
              </div>
            ) : (
              <pre
                className="mono"
                style={{
                  fontSize: 11.5,
                  background: '#070d19',
                  padding: 10,
                  borderRadius: 6,
                  overflowX: 'auto',
                  color: '#cbd5e1',
                  margin: 0,
                }}
              >
                {JSON.stringify(selectedItem.data, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
