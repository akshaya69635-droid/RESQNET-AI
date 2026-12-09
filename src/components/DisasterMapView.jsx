import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, MapPin, ShieldAlert } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber } from '../utils/geo.js';

function makeMarkerIcon(color, label, shape = 'circle', pulse = false) {
  const borderRadius = shape === 'square' ? '6px' : shape === 'diamond' ? '4px' : '999px';
  const transform = shape === 'diamond' ? 'rotate(45deg)' : 'none';
  const innerTransform = shape === 'diamond' ? 'rotate(-45deg)' : 'none';
  return L.divIcon({
    className: 'resqnet-map-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="
      width: 26px; height: 26px;
      border-radius: ${borderRadius};
      background: ${color};
      border: 2px solid #070d19;
      box-shadow: 0 0 0 2px ${color}66, 0 4px 10px rgba(0,0,0,0.6);
      display: flex; align-items: center; justify-content: center;
      color: #070d19; font-weight: 800; font-size: 11px;
      transform: ${transform};
      ${pulse ? 'animation: pulseAnim 1.4s infinite;' : ''}
    "><span style="transform:${innerTransform}">${label}</span></div>`,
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

    // 1. Road Network Edges (open vs blocked)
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

    // 2. Optimized Active Vehicle Routes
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
            `Optimized Route: ${veh.name} → ${veh.assignedDestinationName} (${veh.assignedRoute.distanceKm} km, Risk ${veh.assignedRoute.avgRiskScore})`
          );
          routeLine.addTo(group);
        }
      });
    }

    // 3. Disaster Locations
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
        });
        marker.on('click', () => setSelectedItem({ kind: 'disaster', data: dis }));
        marker.bindPopup(
          `<b>${dis.name}</b><br/>Severity: ${dis.severity || 'Assessed'}<br/>Affected: ${formatNumber(dis.estimatedAffectedPop)}<br/><i>Simulated Disaster Zone</i>`
        );
        marker.addTo(group);
      });
    }

    // 4. Warehouses
    if (visibleLayers.warehouses) {
      (state.warehouses || []).forEach((wh) => {
        const marker = L.marker([wh.lat, wh.lng], {
          icon: makeMarkerIcon('#06b6d4', 'W', 'square'),
        });
        marker.on('click', () => setSelectedItem({ kind: 'warehouse', data: wh }));
        marker.bindPopup(
          `<b>${wh.name}</b><br/>Food: ${formatNumber(wh.inventory.food)} | Water: ${formatNumber(wh.inventory.water)}<br/><i>Simulated Depot</i>`
        );
        marker.addTo(group);
      });
    }

    // 5. Emergency Shelters / Delivery Destinations
    if (visibleLayers.shelters) {
      (state.shelters || []).forEach((sh) => {
        const marker = L.marker([sh.lat, sh.lng], {
          icon: makeMarkerIcon('#10b981', 'S', 'diamond'),
        });
        marker.on('click', () => setSelectedItem({ kind: 'shelter', data: sh }));
        marker.bindPopup(
          `<b>${sh.name}</b><br/>Occupancy: ${formatNumber(sh.currentOccupancy)} / ${formatNumber(sh.capacityPop)}<br/><i>Simulated Shelter</i>`
        );
        marker.addTo(group);
      });
    }

    // 6. Fleet Vehicles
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
        });
        marker.on('click', () => setSelectedItem({ kind: 'vehicle', data: veh }));
        marker.bindPopup(
          `<b>${veh.name}</b> (${veh.type})<br/>Status: ${veh.status}<br/>${
            veh.assignedDestinationName ? `Dest: ${veh.assignedDestinationName} (ETA ${veh.etaMinutes}m)` : 'Standby'
          }<br/><i>Simulated Vehicle Telemetry</i>`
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
        <div className="alert-banner" style={{ borderColor: 'rgba(6,182,212,0.35)', background: 'rgba(6,182,212,0.08)', color: '#a5f3fc' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={15} />
            <span>
              <strong>Live Operational Map (Hyderabad Flood Scenario):</strong> All disaster zones, depots, shelters, and vehicle movements are <strong>simulated telemetry</strong> overlaid on OpenStreetMap. Click any marker or road corridor for details.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(visibleLayers).map(([k, on]) => (
              <button
                key={k}
                type="button"
                className={`btn ${on ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11, textTransform: 'capitalize' }}
                onClick={() => toggleLayer(k)}
              >
                <Layers size={11} />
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
            <span><strong style={{ color: '#ef4444' }}>●</strong> Disaster Zone</span>
            <span><strong style={{ color: '#06b6d4' }}>■</strong> Warehouse Depot</span>
            <span><strong style={{ color: '#10b981' }}>◆</strong> Emergency Shelter</span>
            <span><strong style={{ color: '#3b82f6' }}>●</strong> En-Route Vehicle</span>
            <span><strong style={{ color: '#06b6d4' }}>━━</strong> Optimized Route</span>
            <span><strong style={{ color: '#ef4444' }}>╌╌</strong> Blocked Road</span>
          </div>
        </div>

        {!compact && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Selected Entity Telemetry</h3>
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
                  <div style={{ color: '#fca5a5', fontSize: 12 }}>Reason: {selectedItem.data.blockReason}</div>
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
                    <ShieldAlert size={13} />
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
