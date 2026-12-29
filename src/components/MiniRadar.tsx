import { useMemo, useState } from 'react';
import { ALL_AIRPORTS } from '../data/airports';
import { greatCircleBearingDeg, greatCircleDistanceNm } from '../sim/airportsMath';
import { regionalCityIndex } from '../sim/citySpatialIndex';
import type { ActiveNavTelemetry, RouteWaypoint } from '../sim/routeTypes';

interface MiniRadarProps {
  lat: number;
  lon: number;
  headingDeg: number;
  routeWaypoints?: RouteWaypoint[];
  nav?: ActiveNavTelemetry;
  diversionIcaos?: string[];
}

const SIZE = 168;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RANGE_NM = 35;
const OUTER_R = 72;
const PX_PER_NM = OUTER_R / RANGE_NM;

function toLocalOffset(
  originLat: number,
  originLon: number,
  targetLat: number,
  targetLon: number,
): [number, number] {
  const distNm = greatCircleDistanceNm({ lat: originLat, lon: originLon }, { lat: targetLat, lon: targetLon });
  const brgRad = (greatCircleBearingDeg({ lat: originLat, lon: originLon }, { lat: targetLat, lon: targetLon }) * Math.PI) / 180;
  // +X East, -Y North (screen coords)
  return [Math.sin(brgRad) * distNm * PX_PER_NM, -Math.cos(brgRad) * distNm * PX_PER_NM];
}

export function MiniRadar({
  lat,
  lon,
  headingDeg,
  routeWaypoints,
  nav,
  diversionIcaos,
}: MiniRadarProps) {
  const [trackUp, setTrackUp] = useState(true);
  const diversionSet = useMemo(() => new Set(diversionIcaos ?? []), [diversionIcaos]);

  const nearbyAirports = useMemo(() => {
    const out: { icao: string; x: number; y: number }[] = [];
    for (let i = 0; i < ALL_AIRPORTS.length; i++) {
      const a = ALL_AIRPORTS[i];
      const d = greatCircleDistanceNm({ lat, lon }, a);
      if (d > RANGE_NM * 1.1) continue;
      const [dx, dy] = toLocalOffset(lat, lon, a.lat, a.lon);
      out.push({ icao: a.icao, x: dx, y: dy });
    }
    return out;
  }, [lat, lon]);

  const nearbyCities = useMemo(() => {
    const list = regionalCityIndex.queryRadiusKm(lat, lon, RANGE_NM * 1.852);
    return list.slice(0, 12).map((c) => {
      const [dx, dy] = toLocalOffset(lat, lon, c.lat, c.lon);
      return { id: c.id, name: c.name, x: dx, y: dy };
    });
  }, [lat, lon]);

  const routePts = useMemo(() => {
    if (!routeWaypoints || routeWaypoints.length < 2) return [];
    return routeWaypoints.map((w, idx) => {
      const [dx, dy] = toLocalOffset(lat, lon, w.lat, w.lon);
      return { wp: w, idx, x: dx, y: dy };
    });
  }, [lat, lon, routeWaypoints]);

  const mapRotation = trackUp ? -headingDeg : 0;
  const planeRotation = trackUp ? 0 : headingDeg;
  const activeTargetIdx = nav ? Math.min((routeWaypoints?.length ?? 1) - 1, nav.legIndex + 1) : -1;

  return (
    <div
      data-testid="mini-radar"
      className="pointer-events-auto hud-panel-light relative flex flex-col items-center rounded-xl p-1.5 border border-slate-700/70"
    >
      <div className="mb-1 flex w-full items-center justify-between px-1">
        <span className="font-mono-hud text-[9px] font-semibold tracking-widest text-cyan-300">
          ND · {RANGE_NM}NM
        </span>
        <button
          type="button"
          tabIndex={-1}
          data-testid="radar-mode-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            setTrackUp((prev) => !prev);
          }}
          className="rounded bg-slate-900/90 px-1.5 py-0.5 font-mono-hud text-[9px] font-bold tracking-wider text-slate-200 border border-slate-700/80 hover:border-cyan-400/70 hover:text-cyan-300 cursor-pointer"
        >
          {trackUp ? 'TRK' : 'HDG'}
        </button>
      </div>

      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="rounded-lg bg-[#050c16]">
        <defs>
          <clipPath id="radar-clip">
            <circle cx={CX} cy={CY} r={OUTER_R + 6} />
          </clipPath>
        </defs>

        {/* Range Rings (10 NM, 25 NM, 35 NM outer) */}
        <circle cx={CX} cy={CY} r={10 * PX_PER_NM} fill="none" stroke="rgba(56,189,248,0.18)" strokeWidth="0.8" strokeDasharray="3 3" />
        <circle cx={CX} cy={CY} r={25 * PX_PER_NM} fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="0.8" strokeDasharray="3 3" />
        <circle cx={CX} cy={CY} r={OUTER_R} fill="none" stroke="rgba(148,163,184,0.32)" strokeWidth="1" />

        {/* Crosshairs */}
        <line x1={CX - OUTER_R} y1={CY} x2={CX + OUTER_R} y2={CY} stroke="rgba(148,163,184,0.12)" strokeWidth="0.7" />
        <line x1={CX} y1={CY - OUTER_R} x2={CX} y2={CY + OUTER_R} stroke="rgba(148,163,184,0.12)" strokeWidth="0.7" />

        {/* Range labels */}
        <text x={CX + 3} y={CY - 10 * PX_PER_NM + 8} fontSize="7.5" fill="rgba(125,211,252,0.55)" fontFamily="IBM Plex Mono, monospace">
          10
        </text>
        <text x={CX + 3} y={CY - 25 * PX_PER_NM + 8} fontSize="7.5" fill="rgba(125,211,252,0.55)" fontFamily="IBM Plex Mono, monospace">
          25
        </text>

        {/* Rotatable Nav Layer */}
        <g clipPath="url(#radar-clip)">
          <g transform={`translate(${CX}, ${CY}) rotate(${mapRotation.toFixed(1)})`}>
            {/* North indicator tick */}
            <text
              x={0}
              y={-OUTER_R + 10}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#fbbf24"
              fontFamily="IBM Plex Mono, monospace"
              transform={`rotate(${-mapRotation.toFixed(1)}, 0, ${-OUTER_R + 7})`}
            >
              N
            </text>

            {/* Nearby Cities */}
            {nearbyCities.map((c) => (
              <circle key={c.id} cx={c.x} cy={c.y} r={1.8} fill="rgba(148,163,184,0.55)" />
            ))}

            {/* Nearby Airports */}
            {nearbyAirports.map((a) => {
              const isDiv = diversionSet.has(a.icao);
              return (
                <g key={a.icao} transform={`translate(${a.x}, ${a.y}) rotate(${-mapRotation.toFixed(1)})`}>
                  {isDiv && (
                    <circle r={6.5} fill="none" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="2 1.5" />
                  )}
                  <rect
                    x={-2.5}
                    y={-2.5}
                    width={5}
                    height={5}
                    fill={isDiv ? '#f59e0b' : 'none'}
                    stroke="#f59e0b"
                    strokeWidth="1"
                  />
                  <text
                    x={isDiv ? 7 : 4}
                    y={2.5}
                    fontSize={isDiv ? '8' : '7.5'}
                    fontWeight={isDiv ? '700' : '400'}
                    fill={isDiv ? '#fde68a' : '#fcd34d'}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {a.icao}
                  </text>
                </g>
              );
            })}

            {/* Active Route Polyline */}
            {routePts.length >= 2 && (
              <polyline
                points={routePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke="#e879f9"
                strokeWidth="1.9"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Route Waypoints */}
            {routePts.map((p) => {
              const isNext = p.idx === activeTargetIdx;
              const isDest = p.idx === routePts.length - 1;
              return (
                <g key={p.wp.id} transform={`translate(${p.x}, ${p.y}) rotate(${-mapRotation.toFixed(1)})`}>
                  <circle
                    r={isNext ? 4.4 : 3.2}
                    fill={isNext ? '#22d3ee' : isDest ? '#f59e0b' : '#e879f9'}
                    stroke="#020617"
                    strokeWidth="1"
                  />
                  <text
                    x={5}
                    y={-3}
                    fontSize="7.5"
                    fontWeight="700"
                    fill={isNext ? '#67e8f9' : '#f5d0fe'}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {p.idx > 0 && p.idx < routePts.length - 1 ? `${p.idx}:${p.wp.code}` : p.wp.code}
                  </text>
                </g>
              );
            })}
          </g>
        </g>

        {/* Centered Aircraft Chevron */}
        <g transform={`translate(${CX}, ${CY}) rotate(${planeRotation.toFixed(1)})`}>
          <polygon points="0,-7.5 5.5,5.5 0,2.5 -5.5,5.5" fill="#fbbf24" stroke="#020617" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
}
