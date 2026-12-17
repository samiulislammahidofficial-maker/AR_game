import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Maximize2, X } from 'lucide-react';
import { isEnemyPingVisible } from '../game/teamBattle';
import type {
  BlueZoneState,
  Coordinates,
  LootItem,
  MatchMode,
  RemotePlayer,
  TeamId,
} from '../types/game';

interface TacticalMapProps {
  playerCoords: Coordinates;
  headingDeg: number;
  zone: BlueZoneState;
  loot: LootItem[];
  remotePlayers: RemotePlayer[];
  selfUid: string | null;
  matchMode?: MatchMode;
  selfTeam?: TeamId;
  expanded: boolean;
  onToggleExpand: () => void;
}

const RARITY_COLORS: Record<LootItem['rarity'], string> = {
  common: '#CBD5E1',
  rare: '#38BDF8',
  epic: '#A78BFA',
  legendary: '#F59E0B',
};

export const TacticalMap: React.FC<TacticalMapProps> = ({
  playerCoords,
  headingDeg,
  zone,
  loot,
  remotePlayers,
  selfUid,
  matchMode = 'ffa',
  selfTeam = 'none',
  expanded,
  onToggleExpand,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zoneCircleRef = useRef<L.Circle | null>(null);
  const playerMarkerRef = useRef<L.Marker | null>(null);
  const lootLayerRef = useRef<L.LayerGroup | null>(null);
  const opponentsLayerRef = useRef<L.LayerGroup | null>(null);

  // Periodic 500ms clock tick so 3-second enemy gunshot pings automatically expire cleanly
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (matchMode !== '2v2') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [matchMode]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [playerCoords.lat, playerCoords.lng],
      zoom: 17,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const circle = L.circle([zone.center.lat, zone.center.lng], {
      radius: zone.radiusMeters,
      color: '#38BDF8',
      weight: 2.5,
      fillColor: '#0284C7',
      fillOpacity: 0.14,
    }).addTo(map);

    const lootGroup = L.layerGroup().addTo(map);
    const opponentsGroup = L.layerGroup().addTo(map);

    const playerIcon = L.divIcon({
      className: '',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      html: `<div style="width:20px;height:20px;display:flex;align-items:center;justify-content:center;transform:rotate(${headingDeg}deg);">
        <svg width="18" height="18" viewBox="0 0 24 24">
          <polygon points="12,2 20,21 12,16 4,21" fill="#F59E0B" stroke="#0B0D0F" stroke-width="2" />
        </svg>
      </div>`,
    });

    const playerMarker = L.marker([playerCoords.lat, playerCoords.lng], {
      icon: playerIcon,
      interactive: false,
    }).addTo(map);

    mapRef.current = map;
    zoneCircleRef.current = circle;
    playerMarkerRef.current = playerMarker;
    lootLayerRef.current = lootGroup;
    opponentsLayerRef.current = opponentsGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      zoneCircleRef.current = null;
      playerMarkerRef.current = null;
      lootLayerRef.current = null;
      opponentsLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle map interactivity & invalidate size when expanding/collapsing
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (expanded) {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.touchZoom.enable();
      map.setZoom(18, { animate: false });
    } else {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.touchZoom.disable();
      map.setZoom(17, { animate: false });
    }

    const timer = window.setTimeout(() => {
      map.invalidateSize();
      map.panTo([playerCoords.lat, playerCoords.lng], { animate: false });
    }, 60);

    return () => window.clearTimeout(timer);
  }, [expanded, playerCoords.lat, playerCoords.lng]);

  // Update player position & heading arrow
  useEffect(() => {
    const map = mapRef.current;
    const marker = playerMarkerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([playerCoords.lat, playerCoords.lng]);
    marker.setIcon(
      L.divIcon({
        className: '',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        html: `<div style="width:20px;height:20px;display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(headingDeg)}deg);">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <polygon points="12,2 20,21 12,16 4,21" fill="#F59E0B" stroke="#0B0D0F" stroke-width="2" />
          </svg>
        </div>`,
      }),
    );

    if (!expanded) {
      map.setView([playerCoords.lat, playerCoords.lng], map.getZoom(), { animate: false });
    }
  }, [playerCoords.lat, playerCoords.lng, headingDeg, expanded]);

  // Update Blue Zone circle
  useEffect(() => {
    const circle = zoneCircleRef.current;
    if (!circle) return;
    circle.setLatLng([zone.center.lat, zone.center.lng]);
    circle.setRadius(Math.max(0, zone.radiusMeters));
  }, [zone.center.lat, zone.center.lng, zone.radiusMeters]);

  // Update uncollected loot markers
  useEffect(() => {
    const group = lootLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const item of loot) {
      if (item.collected) continue;
      L.circleMarker([item.coords.lat, item.coords.lng], {
        radius: expanded ? 6 : 4,
        color: '#0B0D0F',
        weight: 1.5,
        fillColor: RARITY_COLORS[item.rarity],
        fillOpacity: 0.95,
      })
        .bindTooltip(item.name, { direction: 'top', offset: [0, -6] })
        .addTo(group);
    }
  }, [loot, expanded]);

  // Update teammate (glowing Cyan/Blue arrow) & enemy positions (hidden in 2v2 unless 3-second shot ping!)
  useEffect(() => {
    const group = opponentsLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const op of remotePlayers) {
      if (op.uid === selfUid || !op.isAlive) continue;

      const isTeammate = matchMode === '2v2' && selfTeam !== 'none' && op.team === selfTeam;

      if (isTeammate) {
        // Always show teammate's live GPS location as a glowing Cyan/Blue marker with directional arrow
        const ringColor = op.knockedDown ? '#EF4444' : '#22D3EE';
        const arrowFill = op.knockedDown ? '#FCA5A5' : '#38BDF8';
        const teammateIcon = L.divIcon({
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;inset:1px;border-radius:9999px;background:rgba(34,211,238,0.22);border:1.5px solid ${ringColor};box-shadow:0 0 10px ${ringColor};"></div>
            <div style="transform:rotate(${Math.round(op.heading)}deg);display:flex;align-items:center;justify-content:center;">
              <svg width="14" height="14" viewBox="0 0 24 24">
                <polygon points="12,2 20,21 12,16 4,21" fill="${arrowFill}" stroke="#082F49" stroke-width="2" />
              </svg>
            </div>
          </div>`,
        });

        L.marker([op.lat, op.lng], { icon: teammateIcon })
          .bindTooltip(
            op.knockedDown ? `${op.name} (KNOCKED DOWN!)` : `${op.name} (${Math.round(op.hp)} HP)`,
            { direction: 'top', offset: [0, -10] },
          )
          .addTo(group);
        continue;
      }

      // Enemy in 2v2: hidden unless they fired a shot within the last 3 seconds!
      if (matchMode === '2v2') {
        if (!isEnemyPingVisible(op.lastShotAt, nowMs)) {
          continue;
        }
        const pingIcon = L.divIcon({
          className: '',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
          html: `<div style="width:20px;height:20px;border-radius:9999px;background:rgba(239,68,68,0.32);border:2px solid #EF4444;box-shadow:0 0 12px #EF4444;display:flex;align-items:center;justify-content:center;">
            <div style="width:7px;height:7px;border-radius:9999px;background:#FEF2F2;"></div>
          </div>`,
        });
        L.marker([op.lat, op.lng], { icon: pingIcon })
          .bindTooltip(`${op.name} (Fired!)`, { direction: 'top', offset: [0, -8] })
          .addTo(group);
      } else {
        // Classic FFA opponent dot
        L.circleMarker([op.lat, op.lng], {
          radius: expanded ? 7 : 5,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: '#EF4444',
          fillOpacity: 0.95,
        })
          .bindTooltip(`${op.name} (${Math.round(op.hp)} HP)`, { direction: 'top', offset: [0, -6] })
          .addTo(group);
      }
    }
  }, [remotePlayers, selfUid, matchMode, selfTeam, expanded, nowMs]);

  const activeLootCount = loot.filter((l) => !l.collected).length;

  return (
    <div
      data-testid="tactical-map-wrapper"
      data-expanded={expanded ? 'true' : 'false'}
      className={
        expanded
          ? 'pointer-events-auto fixed inset-0 z-50 bg-[#0B0D0F]/95 flex flex-col p-4'
          : 'pointer-events-auto fixed top-2 right-2 z-30 w-24 h-24 sm:w-36 sm:h-36'
      }
    >
      {expanded && (
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/15">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white uppercase">
              {matchMode === '2v2' ? '2v2 Tactical GPS Map' : 'Tactical GPS Map'}
            </h2>
            <p className="font-mono-num text-xs text-slate-300">
              Safe Zone {Math.round(zone.radiusMeters)}m · {activeLootCount} Loot Drops ·{' '}
              {playerCoords.lat.toFixed(5)}, {playerCoords.lng.toFixed(5)}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Close full-screen tactical map"
            className="min-w-[44px] min-h-[44px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded border border-white/15 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close Map</span>
          </button>
        </div>
      )}

      <div
        className={`relative overflow-hidden border ${
          expanded
            ? 'flex-1 rounded-md border-sky-400/40'
            : 'w-full h-full rounded-md border-white/30 shadow-lg'
        }`}
      >
        <div ref={containerRef} className="w-full h-full" />

        {!expanded && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Expand tactical mini-map"
            className="absolute inset-0 z-[500] bg-transparent hover:bg-white/5 cursor-pointer flex items-end justify-between p-1.5"
          >
            <span className="px-1 py-0.5 bg-black/75 rounded text-[9px] font-mono-num text-sky-300 leading-none">
              {Math.round(zone.radiusMeters)}m
            </span>
            <span className="p-1 bg-black/75 rounded text-white/90">
              <Maximize2 className="w-3 h-3" />
            </span>
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-300 font-medium">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
            You
          </span>
          {matchMode === '2v2' && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-cyan-400" />
              Teammate (Always Visible)
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-400" />
            Safe Blue Zone ({Math.round(zone.radiusMeters)}m)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-violet-400" />
            Uncollected AR Loot ({activeLootCount})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500" />
            {matchMode === '2v2' ? 'Enemy Gunshot Ping (3s)' : 'Opponents'}
          </span>
        </div>
      )}
    </div>
  );
};
