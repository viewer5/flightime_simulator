import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightCompletedModal } from './components/FlightCompletedModal';
import { FlightHUD } from './components/FlightHUD';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  DEFAULT_AIRCRAFT_ID,
  getAircraftById,
  type AircraftSpec,
} from './data/aircraftFleet';
import { DEFAULT_AIRPORT_ICAO, getAirportByIcao } from './data/airports';
import { getForestForAirport, type ForestBlueprint } from './data/forests100';
import type { CitySpawnMode, RegionalCityRecord } from './data/regionalCitiesTypes';
import { FlightEngine } from './scene/FlightEngine';
import type { AirportRecord } from './sim/airportsMath';
import { buildOverflightOrigin } from './sim/regionalGeo';
import { swapFlightPlan } from './sim/routeMath';
import type { FlightPlan } from './sim/routeTypes';
import type {
  AtmosphereSettings,
  CameraMode,
  DifficultyMode,
  FlightPreset,
  FuelMode,
  GamePhase,
  TelemetrySnapshot,
  TerrainMode,
} from './sim/types';

const INITIAL_AIRPORT = getAirportByIcao(DEFAULT_AIRPORT_ICAO);
const INITIAL_AIRCRAFT = getAircraftById(DEFAULT_AIRCRAFT_ID);

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  airspeedKts: 0,
  altitudeFt: 26,
  aglFt: 0,
  verticalSpeedFpm: 0,
  headingDeg: INITIAL_AIRPORT.primaryRunwayHeading,
  pitchDeg: 1.1,
  bankDeg: 0,
  throttlePct: 0,
  rpm: 720,
  gLoad: 1,
  aoaDeg: 0,
  gearDown: true,
  gearDeploy: 1,
  flapsIndex: 0,
  brakes: false,
  onGround: true,
  stallWarning: false,
  overSpeed: false,
  terrainWarning: false,
  rotatePrompt: false,
  cameraMode: 'chase',
  difficulty: 'arcade',
  distanceNm: 0,
  flightTimeSec: 0,
  maxAltitudeFt: 26,
  maxSpeedKts: 0,
  lastTouchdownFpm: null,
  crashReason: '',
  fps: 60,
  muted: false,
  posX: 0,
  posZ: 615,
  airportIcao: INITIAL_AIRPORT.icao,
  aircraftId: INITIAL_AIRCRAFT.id,
  retractableGear: INITIAL_AIRCRAFT.retractableGear,
  fbwAssist: INITIAL_AIRCRAFT.fbwAssist,
  vneKts: INITIAL_AIRCRAFT.vneKts,
  stallSpeedKts: INITIAL_AIRCRAFT.stallSpeedKts,
  headingOffsetDeg: INITIAL_AIRPORT.primaryRunwayHeading,
  terrainMode: 'auto',
  terrainSource: 'loading',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlightEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [activeAirport, setActiveAirport] = useState<AirportRecord>(INITIAL_AIRPORT);
  const [activeAircraft, setActiveAircraft] = useState<AircraftSpec>(INITIAL_AIRCRAFT);
  const [activeForestOverride, setActiveForestOverride] = useState<ForestBlueprint | null>(null);
  const [activePlan, setActivePlan] = useState<FlightPlan | null>(null);
  const [debriefDismissed, setDebriefDismissed] = useState(false);
  const [openMapSignal, setOpenMapSignal] = useState(0);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSettings>({
    timeOfDay: 16.55,
    cloudDensity: 0.62,
    fogDensity: 0.20,
    season: 0.33,
    forestDensity: 1.0,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new FlightEngine(
      container,
      {
        onTelemetry: (snap) => setTelemetry(snap),
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onAtmosphereCycle: (tod) =>
          setAtmosphere((prev) => ({ ...prev, timeOfDay: tod })),
      },
      autoStart,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback((preset?: FlightPreset) => {
    engineRef.current?.startFlight(preset);
  }, []);

  const handleAtmosphereChange = useCallback((next: Partial<AtmosphereSettings>) => {
    setAtmosphere((prev) => {
      const merged = { ...prev, ...next };
      engineRef.current?.setAtmosphere(merged);
      return merged;
    });
  }, []);

  const handlePreset = useCallback((preset: FlightPreset) => {
    engineRef.current?.startFlight(preset);
  }, []);

  const handleSelectAirport = useCallback(
    (airport: AirportRecord, preset: FlightPreset, forestOverride?: ForestBlueprint | null) => {
      setActiveAirport(airport);
      setActiveForestOverride(forestOverride ?? null);
      engineRef.current?.setAirport(airport, preset, forestOverride ?? null);
    },
    [],
  );

  const handleFlyToCity = useCallback(
    (city: RegionalCityRecord, mode: CitySpawnMode) => {
      setActiveForestOverride(null);
      if (mode === 'overflight') {
        setActiveAirport(buildOverflightOrigin(city));
      } else if (mode === 'approach') {
        setActiveAirport(getAirportByIcao(city.nearestIcao));
      }
      engineRef.current?.flyToCity(city, mode);
    },
    [],
  );

  const handleSelectAircraft = useCallback((spec: AircraftSpec) => {
    setActiveAircraft(spec);
    engineRef.current?.setAircraft(spec);
  }, []);

  const handleStartFlightPlan = useCallback((plan: FlightPlan) => {
    setActivePlan(plan);
    setDebriefDismissed(false);
    setActiveForestOverride(null);
    if (plan.departureState === 'approach8nm' && plan.destination.nearestIcao) {
      setActiveAirport(getAirportByIcao(plan.destination.nearestIcao));
    } else if (plan.origin.nearestIcao) {
      setActiveAirport(getAirportByIcao(plan.origin.nearestIcao));
    }
    engineRef.current?.startFlightPlan(plan);
  }, []);

  const handleClearRoute = useCallback(() => {
    setActivePlan(null);
    setDebriefDismissed(false);
    engineRef.current?.clearRoute();
  }, []);

  const handleToggleAutopilot = useCallback(() => {
    engineRef.current?.toggleAutopilot();
  }, []);

  const handleToggleRouteGates = useCallback(() => {
    engineRef.current?.toggleRouteGates();
  }, []);

  const handleReturnFlight = useCallback(() => {
    if (!activePlan) return;
    const reversed = swapFlightPlan(activePlan, activeAircraft);
    reversed.departureState = 'runway';
    handleStartFlightPlan(reversed);
  }, [activePlan, activeAircraft, handleStartFlightPlan]);

  const handlePlanNewRoute = useCallback(() => {
    setDebriefDismissed(true);
    setOpenMapSignal((n) => n + 1);
  }, []);

  const handleCameraCycle = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleCameraSelect = useCallback((mode: CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleDifficultyChange = useCallback((mode: DifficultyMode) => {
    engineRef.current?.setDifficulty(mode);
  }, []);

  const handleTerrainModeChange = useCallback((mode: TerrainMode) => {
    engineRef.current?.setTerrainMode(mode);
  }, []);

  const handleToggleGear = useCallback(() => {
    engineRef.current?.toggleGear();
  }, []);

  const handleCycleFlaps = useCallback(() => {
    engineRef.current?.cycleFlaps();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restart();
  }, []);

  const handleTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleSetFuelPercent = useCallback((pct: number) => {
    engineRef.current?.setFuelPercent(pct);
  }, []);

  const handleSetFuelMode = useCallback((mode: FuelMode) => {
    engineRef.current?.setFuelMode(mode);
  }, []);

  const handleToggleCrossfeed = useCallback(() => {
    engineRef.current?.toggleCrossfeed();
  }, []);

  const handleStartRefuel = useCallback(() => {
    engineRef.current?.startRefuel(100);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#08111c]">
      <div ref={mountRef} className="h-full w-full" />

      {phase === 'title' && <TitleOverlay onStart={handleStart} />}

      {phase !== 'title' && (
        <FlightHUD
          telemetry={telemetry}
          atmosphere={atmosphere}
          activeAirport={activeAirport}
          activeAircraft={activeAircraft}
          activeForest={activeForestOverride ?? getForestForAirport(activeAirport.icao)}
          activePlan={activePlan}
          openMapSignal={openMapSignal}
          onAtmosphereChange={handleAtmosphereChange}
          onPreset={handlePreset}
          onSelectAirport={handleSelectAirport}
          onFlyToCity={handleFlyToCity}
          onStartFlightPlan={handleStartFlightPlan}
          onClearRoute={handleClearRoute}
          onToggleAutopilot={handleToggleAutopilot}
          onToggleRouteGates={handleToggleRouteGates}
          onSelectAircraft={handleSelectAircraft}
          onCameraCycle={handleCameraCycle}
          onCameraSelect={handleCameraSelect}
          onDifficultyChange={handleDifficultyChange}
          onTerrainModeChange={handleTerrainModeChange}
          onToggleGear={handleToggleGear}
          onCycleFlaps={handleCycleFlaps}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onSetFuelPercent={handleSetFuelPercent}
          onSetFuelMode={handleSetFuelMode}
          onToggleCrossfeed={handleToggleCrossfeed}
          onStartRefuel={handleStartRefuel}
        />
      )}

      {telemetry.nav?.completed &&
        telemetry.nav.completedSummary &&
        !debriefDismissed &&
        phase === 'playing' && (
          <FlightCompletedModal
            summary={telemetry.nav.completedSummary}
            onReturnFlight={handleReturnFlight}
            onPlanNewRoute={handlePlanNewRoute}
            onDismiss={() => setDebriefDismissed(true)}
          />
        )}

      {(phase === 'paused' || phase === 'gameover') && (
        <PauseModal
          phase={phase}
          telemetry={telemetry}
          onResume={handlePause}
          onRestart={handleRestart}
          onTitle={handleTitle}
        />
      )}
    </main>
  );
}
