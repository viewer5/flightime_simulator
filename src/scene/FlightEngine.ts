import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

import {
  DEFAULT_AIRCRAFT_ID,
  getAircraftById,
  type AircraftSpec,
} from '../data/aircraftFleet';
import { ALL_AIRPORTS, DEFAULT_AIRPORT_ICAO, getAirportByIcao } from '../data/airports';
import type { CityBlueprint } from '../data/cities50';
import { getForestForAirport, type ForestBlueprint } from '../data/forests100';
import type { CitySpawnMode, RegionalCityRecord } from '../data/regionalCitiesTypes';
import {
  greatCircleBearingDeg,
  greatCircleDistanceNm,
  type AirportRecord,
} from '../sim/airportsMath';
import {
  MS_TO_KTS,
  buildTelemetrySnapshot,
  createInitialFlightState,
  stepFlightPhysics,
} from '../sim/flightPhysics';
import {
  DEFAULT_FUEL_PCT,
  computeNearestDiversionAirports,
  createFuelTanksFromPct,
  getTankCapacities,
  resolveFuelSpec,
  type FuelMode,
  type FuelTelemetry,
} from '../sim/fuelMath';
import {
  buildOverflightOrigin,
  synthesizeCityBlueprint,
  worldXZToLatLon,
} from '../sim/regionalGeo';
import {
  computeAutopilotInputs,
  computeOptimalDescentCue,
  gradeLanding,
  swapFlightPlan,
} from '../sim/routeMath';
import type { ActiveNavTelemetry, FlightPlan, LandingGrade, RouteWaypoint } from '../sim/routeTypes';
import {
  RUNWAY_ELEVATION,
  SEA_LEVEL,
  getActiveDemGrid,
  getActiveRunwayElevation,
  getActiveTerrainConfig,
  setActiveAirportTerrain,
  setActiveDemGrid,
  terrainHeightAt,
} from '../sim/terrainMath';
import type {
  AtmosphereSettings,
  CameraMode,
  ControlsInput,
  DifficultyMode,
  FlightPreset,
  FlightState,
  GamePhase,
  TelemetrySnapshot,
  TerrainMode,
  TerrainSourceStatus,
} from '../sim/types';
import { fetchTerrariumGrid } from './terrariumLoader';
import { createAircraft, type AircraftRig } from './aircraft';
import { FlightAudio } from './audio';
import { RouteGuidance3D } from './routeGuidance3D';
import {
  createCloudLayer,
  createOceanMesh,
  createSkyDome,
  createTerrainDepthTexture,
  updateAtmosphereState,
  type AtmosphereState,
} from './shaders';
import { createTextureBundle, type TextureBundle } from './textures';
import { createVFXSystem, type VFXSystem } from './vfx';
import { buildWorld, type WorldObjects } from './world';

const TIME_PRESETS = [6.35, 12.6, 17.55, 22.4];
const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'wing', 'orbit'];
const PHYSICS_STEP = 1 / 120;

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onAtmosphereCycle?: (timeOfDay: number) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FlightEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private textures: TextureBundle;
  private aircraft: AircraftRig;
  private world: WorldObjects;
  private skyDome: THREE.Mesh;
  private oceanMesh: THREE.Mesh;
  private depthTex: THREE.DataTexture;
  private clouds: THREE.Group;
  private vfx: VFXSystem;
  private routeGuidance = new RouteGuidance3D();
  private audio = new FlightAudio();

  private activeAirport: AirportRecord;
  private activeAircraft: AircraftSpec;
  private activeForestOverride: ForestBlueprint | null = null;
  private activeCityOverride: CityBlueprint | null = null;
  private activeCityLabel: string | null = null;
  private activeRouteTarget: { name: string; lat: number; lon: number; bearingDeg: number; distKm: number } | null = null;

  private activePlan: FlightPlan | null = null;
  private activeLegIndex = 0;
  private autopilotOn = false;
  private approachAlertActive = false;
  private approachAlertTriggered = false;
  private approachAlertTimer = 0;
  private routeCompleted = false;
  private routeCompletedSummary: ActiveNavTelemetry['completedSummary'] = undefined;
  private lastLandingGrade: LandingGrade | null = null;
  private terrainMode: TerrainMode = 'auto';
  private terrainSource: TerrainSourceStatus = 'loading';
  private demRequestToken = 0;
  private activeRunwayElev = RUNWAY_ELEVATION;
  private fuelMode: FuelMode = 'realistic';
  private preferredFuelPct = DEFAULT_FUEL_PCT;
  private refuelling = false;
  private refuelTargetPct = 100;
  private refuelStartPct = 0;
  private refuelElapsed = 0;
  private refuelDuration = 2.6;
  private cachedDiversionIcaos: string[] = [];
  private lastDiversionCheckMs = 0;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private atmosphere: AtmosphereState = {
    sunDir: new THREE.Vector3(-0.7, 0.2, -0.6).normalize(),
    sunElevation: 0.2,
    sunColor: new THREE.Color(0xffe1b0),
    sunIntensity: 2.5,
    zenithColor: new THREE.Color(0x1b5fa8),
    horizonColor: new THREE.Color(0xf49d62),
    groundBounceColor: new THREE.Color(0x615948),
    fogColor: new THREE.Color(0xf49d62),
    fogDensity: 0.00014,
    hemiSkyColor: new THREE.Color(0x86b8e8),
    hemiIntensity: 0.8,
    cloudTint: new THREE.Color(0xffd2a6),
    cloudShadowTint: new THREE.Color(0x5b6a82),
    starIntensity: 0,
    nightFactor: 0,
    exposure: 1.05,
  };

  private atmosphereSettings: AtmosphereSettings = {
    timeOfDay: 16.55,
    cloudDensity: 0.62,
    fogDensity: 0.20,
    season: 0.33,
    forestDensity: 1.0,
  };

  private state: FlightState;
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private difficulty: DifficultyMode = 'arcade';
  private lastPreset: FlightPreset = 'runway';

  private keys = new Set<string>();
  private orbitYaw = 0.62;
  private orbitPitch = 0.22;
  private orbitDist = 14.5;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private cameraTrauma = 0;

  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private accumulator = 0;
  private elapsedSec = 0;
  private lastHudEmit = 0;
  private smoothFps = 60;

  private _camPosTarget = new THREE.Vector3();
  private _camLookTarget = new THREE.Vector3();
  private _currentLook = new THREE.Vector3();
  private _camUpTarget = new THREE.Vector3(0, 1, 0);
  private _currentUp = new THREE.Vector3(0, 1, 0);
  private _fwd = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _up = new THREE.Vector3();
  private _quat = new THREE.Quaternion();
  private _leftTip = new THREE.Vector3();
  private _rightTip = new THREE.Vector3();
  private _aircraftPos = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autoStart = false) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.activeAirport = getAirportByIcao(DEFAULT_AIRPORT_ICAO);
    this.activeAircraft = getAircraftById(DEFAULT_AIRCRAFT_ID);
    setActiveAirportTerrain(this.activeAirport);
    this.state = createInitialFlightState('runway', this.activeAircraft);
    this.orbitDist = this.activeAircraft.cameraChaseDist * 1.05;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'flight-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xf49d62, 0.00014);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 34000);

    this.hemiLight = new THREE.HemisphereLight(0x86b8e8, 0x615948, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b0, 2.8);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.updateShadowFrustumSize();
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b4e6, 0.45);
    this.rimLight.position.set(120, 60, 140);
    this.scene.add(this.rimLight);

    this.textures = createTextureBundle(this.renderer);
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    this.depthTex = createTerrainDepthTexture();
    this.oceanMesh = createOceanMesh(this.depthTex);
    this.oceanMesh.visible = getActiveTerrainConfig().hasOcean;
    this.scene.add(this.oceanMesh);

    this.clouds = createCloudLayer();
    this.scene.add(this.clouds);

    const initialForest = getForestForAirport(this.activeAirport.icao);
    if (this.clouds.children[0]) {
      this.clouds.children[0].position.y = initialForest?.atmosphereProfile.cloudBaseM ?? 480;
    }

    this.world = buildWorld(
      this.textures,
      this.activeAirport,
      this.atmosphereSettings.season,
      undefined,
      undefined,
      this.atmosphereSettings.forestDensity,
    );
    this.scene.add(this.world.group);

    this.aircraft = createAircraft(this.textures, this.activeAircraft);
    this.scene.add(this.aircraft.root);
    this.scene.add(this.aircraft.contactShadow);

    this.vfx = createVFXSystem(this.textures);
    this.scene.add(this.vfx.group);
    this.scene.add(this.routeGuidance.group);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      // Tighten bloom strictly to bright emissives (sun disc, strobes, runway lights, night windows)
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.35, 1.05);
      this.composer.addPass(this.bloomPass);
      const vignette = new ShaderPass(VignetteShader);
      vignette.uniforms['offset'].value = 0.96;
      vignette.uniforms['darkness'].value = 0.72;
      this.composer.addPass(vignette);
    }

    this.applyAtmosphereUniforms();
    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, 0, this.atmosphere.nightFactor, gY);
    this.snapCameraImmediate();

    if (autoStart) this.setPhase('playing');
    else this.setPhase('title');

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.emitTelemetry(true);
    this.tick();
    void this.loadActiveAirportDem();
  }

  private updateShadowFrustumSize(): void {
    const d = Math.max(62, this.activeAircraft.wingspan * 1.38);
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = Math.max(360, d * 5.2);
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  /** Dynamically swap the active airport (rebuilds instant procedural patch, then streams real-world DEM) */
  public setAirport(
    airport: AirportRecord,
    preset: FlightPreset = 'runway',
    forestOverride: ForestBlueprint | null = null,
    cityOverride: CityBlueprint | null = null,
    cityLabel: string | null = null,
  ): void {
    this.activeAirport = airport;
    this.activeForestOverride = forestOverride;
    this.activeCityOverride = cityOverride;
    this.activeCityLabel = cityLabel;
    this.activeRouteTarget = null;
    setActiveAirportTerrain(airport);
    if (this.terrainMode === 'procedural') {
      setActiveDemGrid(null);
      this.terrainSource = 'procedural';
    }
    this.activeRunwayElev = getActiveRunwayElevation();

    this.rebuildWorldForCurrentTerrain(false);
    this.loadPreset(preset);
    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.setPhase('playing');
    }

    if (this.terrainMode === 'auto') {
      void this.loadActiveAirportDem();
    }
  }

  /** Fly to any Israeli or US city via 3,000 ft overflight, nearest airport approach, or free-fly great-circle route */
  public flyToCity(city: RegionalCityRecord, mode: CitySpawnMode = 'overflight'): void {
    this.audio.unlock();
    if (mode === 'approach') {
      this.setAirport(getAirportByIcao(city.nearestIcao), 'approach', null, null, city.name);
      this.setPhase('playing');
      return;
    }

    if (mode === 'freefly') {
      const cur = worldXZToLatLon(
        this.activeAirport.lat,
        this.activeAirport.lon,
        this.state.position.x,
        this.state.position.z,
      );
      const bearingDeg = greatCircleBearingDeg(cur, city);
      const distKm = greatCircleDistanceNm(cur, city) * 1.852;
      const targetCruise = Math.max(58, this.activeAircraft.cruiseSpeedKts * 0.514444 * 0.9);
      const yawRad = -(bearingDeg - this.activeAirport.primaryRunwayHeading) * (Math.PI / 180);

      // Keep aircraft airborne heading directly along the great-circle bearing toward the city
      const gY = terrainHeightAt(this.state.position.x, this.state.position.z);
      if (this.state.onGround || this.state.position.y < gY + 180) {
        this.state.position.y = Math.max(gY, this.activeRunwayElev) + 914.4;
      }
      this.state.onGround = false;
      this.state.gearDown = false;
      this.state.gearDeploy = 0;
      this.state.flapsIndex = 0;
      this.state.flapsDeploy = 0;
      this.state.throttle = 0.78;
      this.state.airspeedMs = targetCruise;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawRad, 0, 'YXZ'));
      this.state.orientation = { x: q.x, y: q.y, z: q.z, w: q.w };
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      this.state.velocity = {
        x: fwd.x * targetCruise,
        y: 0,
        z: fwd.z * targetCruise,
      };
      this.activeRouteTarget = { name: city.name, lat: city.lat, lon: city.lon, bearingDeg, distKm };
      this.activeCityLabel = city.name;
      this.setPhase('playing');
      this.snapCameraImmediate();
      this.emitTelemetry(true);
      return;
    }

    // Direct 3,000 ft AGL overflight centered cleanly over the city
    const origin = buildOverflightOrigin(city);
    const bp = synthesizeCityBlueprint(city);
    this.setAirport(origin, 'cruise', null, bp, city.name);
    const rwyElev = getActiveRunwayElevation();
    const groundCenter = Math.max(rwyElev, terrainHeightAt(0, 1250));
    const speed = Math.max(58, this.activeAircraft.cruiseSpeedKts * 0.514444 * 0.85);
    this.state.position = { x: 0, y: groundCenter + 914.4, z: 1250 };
    this.state.velocity = { x: 0, y: 0, z: -speed };
    this.state.airspeedMs = speed;
    this.state.aglMeters = 914.4;
    this.state.throttle = 0.76;
    this.state.onGround = false;
    this.state.gearDown = false;
    this.state.gearDeploy = 0;
    this.state.orientation = { x: 0, y: 0, z: 0, w: 1 };
    this.setPhase('playing');
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  /** Activate a multi-leg great-circle flight plan with Departure State support */
  public startFlightPlan(plan: FlightPlan): void {
    this.audio.unlock();
    this.activePlan = plan;
    this.activeLegIndex = 0;
    this.routeCompleted = false;
    this.routeCompletedSummary = undefined;
    this.approachAlertActive = false;
    this.approachAlertTriggered = false;
    this.approachAlertTimer = 0;
    this.lastLandingGrade = null;
    this.routeGuidance.setActive(true);

    const originIcao = plan.origin.kind === 'airport' ? plan.origin.code : plan.origin.nearestIcao;
    const destIcao = plan.destination.kind === 'airport' ? plan.destination.code : plan.destination.nearestIcao;

    if (plan.departureState === 'approach8nm' && destIcao) {
      const destAirport = getAirportByIcao(destIcao);
      this.activeLegIndex = Math.max(0, plan.legs.length - 1);
      this.setAirport(destAirport, 'approach', null, null, plan.destination.name);
      // Place aircraft on exact 8 NM straight-in final at 3° glideslope (~2,550 ft AGL)
      const rwyElev = getActiveRunwayElevation();
      const distM = 8 * 1852;
      const elevGain = distM * Math.tan((3.0 * Math.PI) / 180);
      const speed = Math.max(this.activeAircraft.stallSpeedKts * 0.514444 * 1.38, 48);
      const halfL = getActiveTerrainConfig().runwayHalfL;
      this.state.position = { x: 0, y: rwyElev + elevGain, z: halfL + distM };
      this.state.velocity = { x: 0, y: -speed * Math.sin((3.0 * Math.PI) / 180), z: -speed };
      this.state.airspeedMs = speed;
      this.state.aglMeters = elevGain;
      this.state.throttle = 0.52;
      this.state.gearDown = true;
      this.state.gearDeploy = 1;
      this.state.flapsIndex = 1;
      this.state.flapsDeploy = 0.5;
      this.state.onGround = false;
      this.autopilotOn = false;
      this.activeCityLabel = plan.destination.name;
      this.setPhase('playing');
      this.snapCameraImmediate();
      this.emitTelemetry(true);
      return;
    }

    const startAirport = originIcao ? getAirportByIcao(originIcao) : buildOverflightOrigin({
      id: plan.origin.id,
      name: plan.origin.name,
      country: 'US',
      microRegion: 'midwest',
      regionLabel: plan.origin.name,
      lat: plan.origin.lat,
      lon: plan.origin.lon,
      population: 50000,
      elevationFt: plan.origin.elevationFt ?? 200,
      nearestIcao: 'KSEA',
      architecturalPalette: 'glass_blue',
      isSmallTown: false,
    });

    if (plan.departureState === 'enroute') {
      this.setAirport(startAirport, 'cruise', null, null, plan.origin.name);
      const rwyElev = getActiveRunwayElevation();
      const firstLeg = plan.legs[0];
      const yawRad = firstLeg
        ? -(firstLeg.bearingDeg - startAirport.primaryRunwayHeading) * (Math.PI / 180)
        : 0;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawRad, 0, 'YXZ'));
      const speed = Math.max(60, this.activeAircraft.cruiseSpeedKts * 0.514444 * 0.85);
      const targetY = Math.max(rwyElev + 500, Math.min(plan.cruiseAltitudeFt * 0.3048, rwyElev + 2800));
      this.state.position = { x: 0, y: targetY, z: 0 };
      this.state.orientation = { x: q.x, y: q.y, z: q.z, w: q.w };
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      this.state.velocity = { x: fwd.x * speed, y: 0, z: fwd.z * speed };
      this.state.airspeedMs = speed;
      this.state.aglMeters = Math.max(200, targetY - terrainHeightAt(0, 0));
      this.state.throttle = 0.78;
      this.state.gearDown = false;
      this.state.gearDeploy = 0;
      this.state.onGround = false;
      this.autopilotOn = true;
    } else {
      this.setAirport(startAirport, 'runway', null, null, plan.origin.name);
      this.autopilotOn = false;
    }

    this.setPhase('playing');
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  public clearRoute(): void {
    this.activePlan = null;
    this.activeLegIndex = 0;
    this.autopilotOn = false;
    this.approachAlertActive = false;
    this.approachAlertTriggered = false;
    this.routeCompleted = false;
    this.routeCompletedSummary = undefined;
    this.routeGuidance.setActive(false);
    this.emitTelemetry(true);
  }

  public toggleAutopilot(): void {
    if (!this.activePlan) return;
    this.autopilotOn = !this.autopilotOn;
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public toggleRouteGates(): void {
    this.routeGuidance.setVisible(!this.routeGuidance.isVisible());
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public returnFlight(): void {
    if (!this.activePlan) return;
    const reversed = swapFlightPlan(this.activePlan, this.activeAircraft);
    reversed.departureState = 'runway';
    this.startFlightPlan(reversed);
  }

  public getActiveFlightPlan(): FlightPlan | null {
    return this.activePlan;
  }

  private getCurrentNavSnapshot(liveLL: { lat: number; lon: number }): ActiveNavTelemetry | undefined {
    if (!this.activePlan) return undefined;
    const chain: RouteWaypoint[] = [
      this.activePlan.origin,
      ...this.activePlan.waypoints,
      this.activePlan.destination,
    ];
    const targetIdx = Math.min(chain.length - 1, this.activeLegIndex + 1);
    const nextWp = chain[targetIdx];
    const destWp = this.activePlan.destination;
    const distToNextNm = greatCircleDistanceNm(liveLL, nextWp);
    const distToDestNm = greatCircleDistanceNm(liveLL, destWp);
    const bearingDeg = greatCircleBearingDeg(liveLL, nextWp);
    const gsKts = Math.max(45, this.state.airspeedMs * 1.94384);
    const eteNextSec = (distToNextNm / gsKts) * 3600;
    const curAltFt = this.state.position.y * 3.28084;
    const destElevFt = destWp.elevationFt ?? 100;
    const glide = computeOptimalDescentCue(distToDestNm, curAltFt, destElevFt);

    return {
      active: true,
      routeTitle: this.activePlan.title ?? `${this.activePlan.origin.code} → ${destWp.code}`,
      routeSummary: chain.map((w) => w.code).join(' → '),
      nextLabel: nextWp.name,
      nextCode: nextWp.code,
      nextKind: nextWp.kind,
      nextLat: nextWp.lat,
      nextLon: nextWp.lon,
      legIndex: this.activeLegIndex,
      totalLegs: this.activePlan.legs.length,
      distanceToNextNm: distToNextNm,
      distanceToDestNm: distToDestNm,
      bearingDeg,
      eteNextSec,
      targetCruiseAltFt: this.activePlan.cruiseAltitudeFt,
      showGlideslope: glide.showGlideslope,
      targetGlideAltFt: glide.targetGlideAltFt,
      glideDeltaFt: glide.glideDeltaFt,
      recommendedVsFpm: glide.recommendedVsFpm,
      autopilotOn: this.autopilotOn,
      approachAlert: this.approachAlertActive,
      gatesVisible: this.routeGuidance.isVisible(),
      completed: this.routeCompleted,
      completedSummary: this.routeCompletedSummary,
    };
  }

  /** Switch between real-world AWS Terrarium DEM and local procedural fallback terrain */
  public setTerrainMode(mode: TerrainMode): void {
    if (mode === this.terrainMode) return;
    this.terrainMode = mode;
    void this.loadActiveAirportDem();
  }

  private rebuildWorldForCurrentTerrain(preserveFlightState: boolean): void {
    const oldRunwayElev = this.activeRunwayElev;
    const newRunwayElev = getActiveRunwayElevation();

    this.scene.remove(this.world.group);
    this.world.dispose();
    this.depthTex.dispose();

    const cfg = getActiveTerrainConfig();
    const demGrid = getActiveDemGrid();
    this.depthTex = createTerrainDepthTexture();
    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uDepthMap.value = this.depthTex;
    oceanMat.uniforms.uTropical.value =
      this.activeAirport.biome === 'tropical' || this.activeAirport.biome === 'island' ? 1.0 : 0.0;
    const isSunkenBasin = cfg.regionalTheme === 'il_dead_sea' || cfg.regionalTheme === 'il_galilee';
    this.oceanMesh.visible = !isSunkenBasin && (cfg.hasOcean || Boolean(demGrid?.hasWater));

    const forestBp = this.activeForestOverride ?? getForestForAirport(this.activeAirport.icao);
    const cloudBaseOffset = newRunwayElev - RUNWAY_ELEVATION;
    if (this.clouds.children[0]) {
      this.clouds.children[0].position.y =
        cloudBaseOffset + (forestBp?.atmosphereProfile.cloudBaseM ?? 480);
    }
    if (this.clouds.children[1]) {
      this.clouds.children[1].position.y = cloudBaseOffset + 1080;
    }

    this.world = buildWorld(
      this.textures,
      this.activeAirport,
      this.atmosphereSettings.season,
      this.activeForestOverride ?? undefined,
      this.activeCityOverride,
      this.atmosphereSettings.forestDensity,
    );
    this.scene.add(this.world.group);
    this.activeRunwayElev = newRunwayElev;

    this.applyAtmosphereUniforms();

    if (preserveFlightState) {
      const deltaY = newRunwayElev - oldRunwayElev;
      this.state.position.y += deltaY;
      const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
      const clearance = this.state.gearDeploy > 0.4
        ? this.activeAircraft.gearHeightM * this.state.gearDeploy
        : this.activeAircraft.gearHeightM * 0.42;
      if (this.state.onGround) {
        this.state.position.y = gY + clearance;
        this.state.aglMeters = 0;
      } else {
        this.state.position.y = Math.max(this.state.position.y, gY + clearance + 12);
        this.state.aglMeters = Math.max(0, this.state.position.y - (gY + clearance));
      }
      this.state.maxAltitudeFt = Math.max(
        this.state.maxAltitudeFt,
        this.state.position.y * 3.28084,
      );
      this.aircraft.updateVisuals(this.state, this.elapsedSec, this.atmosphere.nightFactor, gY);
      if (this.phase === 'title' || this.state.onGround) {
        this.snapCameraImmediate();
      }
    }

    this.emitTelemetry(true);
  }

  private async loadActiveAirportDem(): Promise<void> {
    const token = ++this.demRequestToken;
    const airport = this.activeAirport;

    if (this.terrainMode === 'procedural') {
      const needsRebuild = getActiveDemGrid() !== null;
      setActiveDemGrid(null);
      this.terrainSource = 'procedural';
      if (needsRebuild) {
        this.rebuildWorldForCurrentTerrain(true);
      } else {
        this.emitTelemetry(true);
      }
      return;
    }

    this.terrainSource = 'loading';
    this.emitTelemetry(true);

    const res = await fetchTerrariumGrid(airport.lat, airport.lon);
    if (this.disposed || token !== this.demRequestToken) return;

    if (res.status === 'dem' && res.grid) {
      setActiveDemGrid(res.grid);
      this.terrainSource = 'dem';
      this.rebuildWorldForCurrentTerrain(true);
    } else {
      const needsRebuild = getActiveDemGrid() !== null;
      setActiveDemGrid(null);
      this.terrainSource = 'fallback';
      if (needsRebuild) {
        this.rebuildWorldForCurrentTerrain(true);
      } else {
        this.emitTelemetry(true);
      }
    }
  }

  /** Hot-swap the active aircraft airframe, livery, physics & camera calibration */
  public setAircraft(spec: AircraftSpec): void {
    this.activeAircraft = spec;

    this.scene.remove(this.aircraft.root);
    this.scene.remove(this.aircraft.contactShadow);
    this.aircraft.dispose();

    this.aircraft = createAircraft(this.textures, spec);
    this.scene.add(this.aircraft.root);
    this.scene.add(this.aircraft.contactShadow);

    this.orbitDist = spec.cameraChaseDist * 1.06;
    this.updateShadowFrustumSize();

    // Preserve flight phase cleanly by respawning on active preset (runway/approach/cruise)
    this.loadPreset(this.state.onGround ? 'runway' : this.lastPreset);
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.callbacks.onPhaseChange(phase);
    if (phase !== 'playing') this.keys.clear();
  }

  public startFlight(preset?: FlightPreset): void {
    this.audio.unlock();
    if (preset) this.loadPreset(preset);
    this.setPhase('playing');
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  public setFuelPercent(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    this.preferredFuelPct = clamped;
    this.refuelling = false;
    const tanks = createFuelTanksFromPct(this.activeAircraft, clamped);
    const fSpec = resolveFuelSpec(this.activeAircraft);
    this.state.fuelKg = tanks.fuelKg;
    this.state.fuelCapacityKg = tanks.fuelCapacityKg;
    this.state.fuelTankCenterKg = tanks.fuelTankCenterKg;
    this.state.fuelTankLeftKg = tanks.fuelTankLeftKg;
    this.state.fuelTankRightKg = tanks.fuelTankRightKg;
    this.state.grossWeightKg = fSpec.emptyWeightKg + tanks.fuelKg;
    this.state.flameout = this.fuelMode === 'realistic' && tanks.fuelKg <= 0.01;
    this.emitTelemetry(true);
  }

  public setFuelMode(mode: FuelMode): void {
    this.fuelMode = mode;
    this.state.fuelMode = mode;
    if (mode === 'unlimited') {
      this.state.flameout = false;
    } else if (this.state.fuelKg <= 0.01) {
      this.state.flameout = true;
    }
    this.emitTelemetry(true);
  }

  public toggleCrossfeed(): void {
    this.state.crossfeedOn = !this.state.crossfeedOn;
    if (this.state.crossfeedOn) {
      const avg = (this.state.fuelTankLeftKg + this.state.fuelTankRightKg) * 0.5;
      this.state.fuelTankLeftKg = avg;
      this.state.fuelTankRightKg = avg;
    }
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public startRefuel(targetPct = 100): void {
    const gsKts = this.state.airspeedMs * MS_TO_KTS;
    if (!this.state.onGround || gsKts >= 2 || this.refuelling) return;
    const currentPct =
      this.state.fuelCapacityKg > 0
        ? (this.state.fuelKg / this.state.fuelCapacityKg) * 100
        : 0;
    const target = Math.max(currentPct, Math.min(100, targetPct));
    if (target - currentPct < 0.5) return;
    this.refuelling = true;
    this.refuelStartPct = currentPct;
    this.refuelTargetPct = target;
    this.refuelElapsed = 0;
    this.refuelDuration = Math.max(1.4, Math.min(3.8, (target - currentPct) * 0.035));
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  private buildFuelTelemetry(liveLL: { lat: number; lon: number }): FuelTelemetry {
    const fSpec = resolveFuelSpec(this.activeAircraft);
    const caps = getTankCapacities(fSpec.fuelCapacityKg, fSpec.hasCenterTank);
    const fuelKg = Math.max(0, this.state.fuelKg ?? 0);
    const capKg = Math.max(1, this.state.fuelCapacityKg || fSpec.fuelCapacityKg);
    const fuelPct = Math.max(0, Math.min(100, (fuelKg / capKg) * 100));
    const flowKg = Math.max(0, this.state.fuelFlowKgPerHr ?? 0);
    const effectiveBurnForEndurance = flowKg > 5 ? flowKg : fSpec.baseFuelBurnKgPerHr * 0.85;
    const enduranceHours = this.fuelMode === 'unlimited' ? 99.9 : fuelKg / Math.max(1, effectiveBurnForEndurance);
    const lowFuel = this.fuelMode === 'realistic' && fuelPct <= 15;
    const criticalFuel = this.fuelMode === 'realistic' && fuelPct <= 5;
    const now = performance.now();
    if (lowFuel && now - this.lastDiversionCheckMs > 1200) {
      this.lastDiversionCheckMs = now;
      this.cachedDiversionIcaos = computeNearestDiversionAirports(liveLL.lat, liveLL.lon, ALL_AIRPORTS, 3).map(
        (d) => d.icao,
      );
    } else if (!lowFuel && this.cachedDiversionIcaos.length > 0) {
      this.cachedDiversionIcaos = [];
    }
    const gsKts = this.state.airspeedMs * MS_TO_KTS;
    const refuelProgressPct = this.refuelling
      ? Math.min(100, (this.refuelElapsed / Math.max(0.01, this.refuelDuration)) * 100)
      : 0;
    return {
      mode: this.fuelMode,
      fuelKg,
      fuelCapacityKg: capKg,
      fuelPct,
      centerTankPct: caps.centerCapKg > 0 ? Math.min(100, (this.state.fuelTankCenterKg / caps.centerCapKg) * 100) : 0,
      leftTankPct: caps.leftCapKg > 0 ? Math.min(100, (this.state.fuelTankLeftKg / caps.leftCapKg) * 100) : 0,
      rightTankPct: caps.rightCapKg > 0 ? Math.min(100, (this.state.fuelTankRightKg / caps.rightCapKg) * 100) : 0,
      tankImbalanceKg: Math.abs(this.state.fuelTankLeftKg - this.state.fuelTankRightKg),
      crossfeedOn: Boolean(this.state.crossfeedOn),
      fuelFlowKgPerHr: flowKg,
      fuelFlowGalPerHr: flowKg / fSpec.kgPerGal,
      enduranceHours,
      grossWeightKg: fSpec.emptyWeightKg + fuelKg,
      emptyWeightKg: fSpec.emptyWeightKg,
      maxTakeoffWeightKg: fSpec.maxTakeoffWeightKg,
      lowFuel,
      criticalFuel,
      flameout: Boolean(this.state.flameout),
      refuelling: this.refuelling,
      refuelProgressPct,
      canRefuel: this.state.onGround && gsKts < 2 && fuelPct < 99.5 && !this.refuelling,
      diversionIcaos: this.cachedDiversionIcaos,
      hasCenterTank: fSpec.hasCenterTank,
      kgPerGal: fSpec.kgPerGal,
    };
  }

  public loadPreset(preset: FlightPreset): void {
    this.lastPreset = preset;
    this.refuelling = false;
    this.state = createInitialFlightState(preset, this.activeAircraft, {
      initialFuelPct: this.preferredFuelPct,
      fuelMode: this.fuelMode,
    });
    this.vfx.reset();
    this.cameraTrauma = 0;
    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, this.elapsedSec, this.atmosphere.nightFactor, gY);
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.setPhase('paused');
    else if (this.phase === 'paused') this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public returnToTitle(): void {
    this.loadPreset('runway');
    this.setPhase('title');
    this.emitTelemetry(true);
  }

  public restart(): void {
    this.audio.unlock();
    this.loadPreset(this.lastPreset);
    this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public setAtmosphere(next: Partial<AtmosphereSettings>): void {
    this.atmosphereSettings = { ...this.atmosphereSettings, ...next };
    if (next.season !== undefined) {
      this.world.setSeason(this.atmosphereSettings.season);
    }
    if (next.forestDensity !== undefined) {
      this.world.setForestDensity(this.atmosphereSettings.forestDensity);
    }
    this.applyAtmosphereUniforms();
  }

  public cycleTimeOfDay(): void {
    const cur = this.atmosphereSettings.timeOfDay;
    const nextIdx = TIME_PRESETS.findIndex((t) => t > cur + 0.5);
    const next = TIME_PRESETS[nextIdx >= 0 ? nextIdx : 0];
    this.atmosphereSettings.timeOfDay = next;
    this.applyAtmosphereUniforms();
    this.callbacks.onAtmosphereCycle?.(next);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') this.isDraggingOrbit = false;
    this.emitTelemetry(true);
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
  }

  public setDifficulty(mode: DifficultyMode): void {
    this.difficulty = mode;
    this.emitTelemetry(true);
  }

  public toggleGear(): void {
    if (this.state.onGround || !this.activeAircraft.retractableGear) return;
    this.state.gearDown = !this.state.gearDown;
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public cycleFlaps(): void {
    this.state.flapsIndex = (this.state.flapsIndex + 1) % 3;
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitTelemetry(true);
    return muted;
  }

  private applyAtmosphereUniforms(): void {
    const forestBp = this.activeForestOverride ?? getForestForAirport(this.activeAirport.icao);
    updateAtmosphereState(
      this.atmosphere,
      this.atmosphereSettings.timeOfDay,
      this.atmosphereSettings.fogDensity,
      this.activeAirport.biome,
      forestBp?.atmosphereProfile.humidityHaze ?? 0,
    );

    const a = this.atmosphere;
    this.renderer.toneMappingExposure = a.exposure;
    this.fog.color.copy(a.fogColor);
    this.fog.density = a.fogDensity;

    this.sunLight.color.copy(a.sunColor);
    this.sunLight.intensity = a.sunIntensity;
    this.hemiLight.color.copy(a.hemiSkyColor);
    this.hemiLight.groundColor.copy(a.groundBounceColor);
    this.hemiLight.intensity = a.hemiIntensity;
    this.rimLight.intensity = 0.25 + (1 - a.nightFactor) * 0.35;

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uSunDir.value.copy(a.sunDir);
    skyMat.uniforms.uZenithColor.value.copy(a.zenithColor);
    skyMat.uniforms.uHorizonColor.value.copy(a.horizonColor);
    skyMat.uniforms.uSunColor.value.copy(a.sunColor);
    skyMat.uniforms.uStarIntensity.value = a.starIntensity;
    skyMat.uniforms.uNightFactor.value = a.nightFactor;

    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uSunDir.value.copy(a.sunDir);
    oceanMat.uniforms.uSunColor.value.copy(a.sunColor);
    oceanMat.uniforms.uHorizonColor.value.copy(a.horizonColor);
    oceanMat.uniforms.uZenithColor.value.copy(a.zenithColor);
    oceanMat.uniforms.uFogColor.value.copy(a.fogColor);
    oceanMat.uniforms.uFogDensity.value = a.fogDensity;
    oceanMat.uniforms.uNightFactor.value = a.nightFactor;
    if (oceanMat.uniforms.uCloudDensity) {
      oceanMat.uniforms.uCloudDensity.value = this.atmosphereSettings.cloudDensity;
    }

    if (this.bloomPass) {
      this.bloomPass.strength = 0.15 + a.nightFactor * 0.14;
      this.bloomPass.threshold = THREE.MathUtils.lerp(1.06, 0.92, a.nightFactor);
    }

    this.clouds.children.forEach((child) => {
      const m = (child as THREE.Mesh).material as THREE.ShaderMaterial;
      m.uniforms.uDensity.value = this.atmosphereSettings.cloudDensity;
      m.uniforms.uSunDir.value.copy(a.sunDir);
      m.uniforms.uSunColor.value.copy(a.sunColor);
      m.uniforms.uCloudTint.value.copy(a.cloudTint);
      m.uniforms.uCloudShadow.value.copy(a.cloudShadowTint);
      m.uniforms.uFogColor.value.copy(a.fogColor);
    });
  }

  private sampleControls(): ControlsInput {
    const has = (k: string) => this.keys.has(k);
    const pitch = (has('KeyS') || has('ArrowDown') ? 1 : 0) - (has('KeyW') || has('ArrowUp') ? 1 : 0);
    const roll = (has('KeyD') || has('ArrowRight') ? 1 : 0) - (has('KeyA') || has('ArrowLeft') ? 1 : 0);
    const yaw = (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
    const throttleDelta =
      (has('ShiftLeft') || has('ShiftRight') || has('KeyR') ? 1 : 0) -
      (has('ControlLeft') || has('ControlRight') || has('KeyX') ? 1 : 0);
    const brakes = has('KeyB');
    return { pitch, roll, yaw, throttleDelta, brakes };
  }

  private snapCameraImmediate(): void {
    const dist = this.activeAircraft.cameraChaseDist;
    const h = this.activeAircraft.cameraChaseHeight;
    this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this._quat.set(
      this.state.orientation.x,
      this.state.orientation.y,
      this.state.orientation.z,
      this.state.orientation.w,
    );
    this._fwd.set(0, 0, -1).applyQuaternion(this._quat);
    this._up.set(0, 1, 0).applyQuaternion(this._quat);
    this.camera.position
      .copy(this._aircraftPos)
      .addScaledVector(this._fwd, -dist)
      .add(new THREE.Vector3(0, h, 0));
    this._currentLook.copy(this._aircraftPos).addScaledVector(this._fwd, dist * 0.85);
    this._currentUp.set(0, 1, 0);
    this.camera.up.copy(this._currentUp);
    this.camera.lookAt(this._currentLook);
  }

  private updateCamera(dt: number): void {
    const dist = this.activeAircraft.cameraChaseDist;
    const h = this.activeAircraft.cameraChaseHeight;

    this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this._quat.set(
      this.state.orientation.x,
      this.state.orientation.y,
      this.state.orientation.z,
      this.state.orientation.w,
    );
    this._fwd.set(0, 0, -1).applyQuaternion(this._quat);
    this._right.set(1, 0, 0).applyQuaternion(this._quat);
    this._up.set(0, 1, 0).applyQuaternion(this._quat);

    if (this.phase === 'title') {
      const t = this.elapsedSec * 0.14;
      const sway = Math.sin(t) * (dist * 0.1);
      this._camPosTarget.set(
        this._aircraftPos.x + dist * 0.78 + sway,
        this._aircraftPos.y + h * 0.95 + Math.cos(t * 0.8) * 0.45,
        this._aircraftPos.z + dist * 0.82,
      );
      this._camLookTarget.set(
        this._aircraftPos.x - dist * 0.08,
        this._aircraftPos.y + h * 0.3,
        this._aircraftPos.z - dist * 1.15,
      );
      this.camera.position.copy(this._camPosTarget);
      this.camera.up.set(0, 1, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    const speedFovTarget =
      this.cameraMode === 'cockpit'
        ? 64
        : 54 + Math.min(12, Math.max(0, (this.state.airspeedMs - 25) * 0.08));
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, speedFovTarget, 4, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      this.aircraft.cockpitAnchor.getWorldPosition(this._camPosTarget);
      this.camera.position.copy(this._camPosTarget);
      this._camLookTarget.copy(this._camPosTarget).addScaledVector(this._fwd, 80).addScaledVector(this._up, -3.5);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    if (this.cameraMode === 'wing') {
      this.aircraft.wingCamAnchor.getWorldPosition(this._camPosTarget);
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-12 * dt));
      this._camLookTarget.copy(this._aircraftPos).addScaledVector(this._fwd, dist * 1.3);
      this._currentUp.lerp(this._up, 1 - Math.exp(-8 * dt)).normalize();
      this.camera.up.copy(this._currentUp);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    if (this.cameraMode === 'orbit') {
      const cosP = Math.cos(this.orbitPitch);
      this._camPosTarget.set(
        this._aircraftPos.x + Math.sin(this.orbitYaw) * cosP * this.orbitDist,
        this._aircraftPos.y + Math.sin(this.orbitPitch) * this.orbitDist + 1.2,
        this._aircraftPos.z + Math.cos(this.orbitYaw) * cosP * this.orbitDist,
      );
      const minY = Math.max(SEA_LEVEL, terrainHeightAt(this._camPosTarget.x, this._camPosTarget.z)) + 1.5;
      if (this._camPosTarget.y < minY) this._camPosTarget.y = minY;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-10 * dt));
      this._camLookTarget.copy(this._aircraftPos).add(new THREE.Vector3(0, h * 0.14, 0));
      this._currentUp.lerp(new THREE.Vector3(0, 1, 0), 1 - Math.exp(-8 * dt)).normalize();
      this.camera.up.copy(this._currentUp);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    const chaseDist = dist + Math.min(dist * 0.25, this.state.airspeedMs * 0.04);
    this._camPosTarget
      .copy(this._aircraftPos)
      .addScaledVector(this._fwd, -chaseDist)
      .addScaledVector(this._up, h * 0.45);
    this._camPosTarget.y += h * 0.55;

    const groundCamY = Math.max(SEA_LEVEL, terrainHeightAt(this._camPosTarget.x, this._camPosTarget.z)) + 1.8;
    if (this._camPosTarget.y < groundCamY) this._camPosTarget.y = groundCamY;

    this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-7.2 * dt));
    this._camLookTarget.copy(this._aircraftPos).addScaledVector(this._fwd, dist).addScaledVector(this._up, h * 0.22);
    this._currentLook.lerp(this._camLookTarget, 1 - Math.exp(-11 * dt));

    this._camUpTarget.set(0, 1, 0).lerp(this._up, 0.26).normalize();
    this._currentUp.lerp(this._camUpTarget, 1 - Math.exp(-6.5 * dt)).normalize();

    if (this.cameraTrauma > 0.001) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    }

    this.camera.up.copy(this._currentUp);
    this.camera.lookAt(this._currentLook);
  }

  private updateShadowFrustum(): void {
    const dist = Math.max(180, this.activeAircraft.wingspan * 2.6);
    this.sunLight.target.position.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(this.atmosphere.sunDir, dist);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 85) return;
    this.lastHudEmit = now;
    const liveLL = worldXZToLatLon(
      this.activeAirport.lat,
      this.activeAirport.lon,
      this.state.position.x,
      this.state.position.z,
    );
    const nav = this.getCurrentNavSnapshot(liveLL);
    const routeWaypoints = this.activePlan
      ? [this.activePlan.origin, ...this.activePlan.waypoints, this.activePlan.destination]
      : undefined;
    const liveDist = this.activeRouteTarget
      ? greatCircleDistanceNm(liveLL, this.activeRouteTarget) * 1.852
      : null;
    const liveBrg = this.activeRouteTarget
      ? greatCircleBearingDeg(liveLL, this.activeRouteTarget)
      : null;

    this.callbacks.onTelemetry({
      ...buildTelemetrySnapshot(
        this.state,
        this.cameraMode,
        this.difficulty,
        this.smoothFps,
        this.audio.isMuted(),
        {
          airportIcao: this.activeAirport.icao,
          spec: this.activeAircraft,
          headingOffsetDeg: this.activeAirport.primaryRunwayHeading,
        },
      ),
      terrainMode: this.terrainMode,
      terrainSource: this.terrainSource,
      aircraftLat: liveLL.lat,
      aircraftLon: liveLL.lon,
      activeCityName: this.activeCityLabel,
      routeTargetName: this.activeRouteTarget?.name ?? null,
      routeBearingDeg: liveBrg,
      routeDistanceKm: liveDist,
      nav,
      routeWaypoints,
      fuel: this.buildFuelTelemetry(liveLL),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.smoothFps = THREE.MathUtils.lerp(this.smoothFps, 1 / Math.max(0.001, rawDt), 0.12);
    this.elapsedSec += rawDt;

    if (this.phase === 'playing') {
      const input = this.sampleControls();
      const liveLLStep = worldXZToLatLon(
        this.activeAirport.lat,
        this.activeAirport.lon,
        this.state.position.x,
        this.state.position.z,
      );
      const navStep = this.getCurrentNavSnapshot(liveLLStep);

      // Update waypoint sequencing, 5 NM approach alert & AP disengage
      if (this.activePlan && navStep && !this.routeCompleted) {
        const totalLegs = this.activePlan.legs.length;
        if (navStep.distanceToNextNm <= 1.5 && this.activeLegIndex < totalLegs - 1) {
          this.activeLegIndex++;
          this.audio.playServoClick();
        } else if (
          navStep.distanceToDestNm <= 5.0 &&
          this.activePlan.destination.kind === 'airport' &&
          !this.approachAlertTriggered
        ) {
          this.approachAlertTriggered = true;
          this.approachAlertActive = true;
          this.approachAlertTimer = 8.5;
          this.autopilotOn = false;
          this.audio.playApproachChime();
          this.emitTelemetry(true);
        } else if (
          navStep.distanceToDestNm <= 1.5 &&
          this.activePlan.destination.kind !== 'airport'
        ) {
          this.routeCompleted = true;
          this.autopilotOn = false;
          this.routeCompletedSummary = {
            routeFlown: navStep.routeSummary,
            totalTimeSec: this.state.flightTimeSec,
            maxAltitudeFt: Math.round(this.state.maxAltitudeFt),
            touchdownFpm: null,
            landingGrade: null,
            completedBy: 'overflight',
          };
          this.audio.playApproachChime();
          this.emitTelemetry(true);
        }

        if (this.approachAlertActive) {
          this.approachAlertTimer -= rawDt;
          if (this.approachAlertTimer <= 0) this.approachAlertActive = false;
        }
      }

      // Blend Autopilot (LNAV / ALT HOLD) cleanly when active & player isn't actively steering
      let effectiveInput = input;
      if (this.autopilotOn && navStep && !this.state.onGround && !this.state.crashed) {
        const ap = computeAutopilotInputs({
          currentHeadingDeg: this.state.headingDeg,
          desiredBearingDeg: navStep.bearingDeg,
          currentBankDeg: this.state.bankDeg,
          currentAltFt: this.state.position.y * 3.28084,
          targetAltFt: navStep.showGlideslope
            ? Math.min(navStep.targetCruiseAltFt, navStep.targetGlideAltFt)
            : navStep.targetCruiseAltFt,
          currentPitchDeg: this.state.pitchDeg,
          currentVsiFpm: this.state.verticalSpeedMs * 196.85,
        });
        effectiveInput = {
          pitch: input.pitch !== 0 ? input.pitch : ap.pitch,
          roll: input.roll !== 0 ? input.roll : ap.roll,
          yaw: input.yaw,
          throttleDelta: input.throttleDelta,
          brakes: input.brakes,
        };
      }

      this.accumulator += rawDt;
      while (this.accumulator >= PHYSICS_STEP) {
        const events = stepFlightPhysics(
          this.state,
          effectiveInput,
          PHYSICS_STEP,
          this.difficulty,
          this.activeAircraft,
          this.activeAirport.primaryRunwayHeading,
        );
        this.accumulator -= PHYSICS_STEP;
        for (const ev of events) {
          if (ev.type === 'touchdown') {
            this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
            this.vfx.spawnTouchdownSmoke(this._aircraftPos, ev.intensity);
            this.audio.playTouchdown(ev.intensity);
            this.cameraTrauma = Math.min(1, 0.25 + ev.intensity * 0.08);
            const fpm = Math.round(this.state.lastTouchdownFpm ?? ev.intensity * 196.85);
            this.lastLandingGrade = gradeLanding(fpm);
            if (this.activePlan && !this.routeCompleted && navStep && navStep.distanceToDestNm <= 6.0) {
              this.routeCompleted = true;
              this.autopilotOn = false;
              this.routeCompletedSummary = {
                routeFlown: navStep.routeSummary,
                totalTimeSec: this.state.flightTimeSec,
                maxAltitudeFt: Math.round(this.state.maxAltitudeFt),
                touchdownFpm: fpm,
                landingGrade: this.lastLandingGrade,
                completedBy: 'touchdown',
              };
              this.audio.playApproachChime();
              this.emitTelemetry(true);
            }
          } else if (ev.type === 'flameout') {
            this.audio.playFlameout();
            this.emitTelemetry(true);
          } else if (ev.type === 'crash') {
            this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
            this.vfx.spawnTouchdownSmoke(this._aircraftPos, 10);
            this.cameraTrauma = 1;
            this.setPhase('gameover');
            this.emitTelemetry(true);
            break;
          }
        }
      }

      if (this.refuelling) {
        const gsKts = this.state.airspeedMs * MS_TO_KTS;
        if (!this.state.onGround || gsKts >= 2.5) {
          this.refuelling = false;
        } else {
          this.refuelElapsed += rawDt;
          const t = Math.min(1, this.refuelElapsed / Math.max(0.01, this.refuelDuration));
          const pct = this.refuelStartPct + (this.refuelTargetPct - this.refuelStartPct) * t;
          const tanks = createFuelTanksFromPct(this.activeAircraft, pct);
          const fSpec = resolveFuelSpec(this.activeAircraft);
          this.state.fuelKg = tanks.fuelKg;
          this.state.fuelCapacityKg = tanks.fuelCapacityKg;
          this.state.fuelTankCenterKg = tanks.fuelTankCenterKg;
          this.state.fuelTankLeftKg = tanks.fuelTankLeftKg;
          this.state.fuelTankRightKg = tanks.fuelTankRightKg;
          this.state.grossWeightKg = fSpec.emptyWeightKg + tanks.fuelKg;
          this.state.flameout = false;
          if (t >= 1) {
            this.refuelling = false;
            this.preferredFuelPct = this.refuelTargetPct;
            this.audio.playRefuelChime();
            this.emitTelemetry(true);
          }
        }
      }
      if (this.state.stallWarning) {
        this.cameraTrauma = Math.max(this.cameraTrauma, 0.14);
      }
    } else if (this.phase === 'title') {
      this.state.propAngle = (this.state.propAngle + (780 / 60) * Math.PI * 2 * rawDt) % (Math.PI * 200);
    }

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uTime.value = this.elapsedSec;
    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uTime.value = this.elapsedSec;
    this.clouds.children.forEach((child) => {
      ((child as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uTime.value = this.elapsedSec;
    });

    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, this.elapsedSec, this.atmosphere.nightFactor, gY);
    const liveLL = worldXZToLatLon(
      this.activeAirport.lat,
      this.activeAirport.lon,
      this.state.position.x,
      this.state.position.z,
    );
    const activeNav = this.getCurrentNavSnapshot(liveLL);
    if (activeNav) {
      const targetAltM = (activeNav.showGlideslope ? activeNav.targetGlideAltFt : activeNav.targetCruiseAltFt) * 0.3048;
      this.routeGuidance.update(
        this.state.position.x,
        this.state.position.y,
        this.state.position.z,
        Math.max(gY + 80, targetAltM),
        activeNav.bearingDeg,
        this.activeAirport.primaryRunwayHeading,
        activeNav.distanceToDestNm,
      );
    }
    this.world.updateWorld(
      this.elapsedSec,
      this.atmosphere.nightFactor,
      this.state.position.x,
      this.state.position.y,
      this.state.position.z,
      this.atmosphere.sunDir,
      this.atmosphere.sunColor,
      this.atmosphere.horizonColor,
      liveLL.lat,
      liveLL.lon,
      this.atmosphere.zenithColor,
      this.atmosphere.fogDensity,
      this.atmosphereSettings.cloudDensity,
    );
    this.updateShadowFrustum();
    this.updateCamera(rawDt);

    this.skyDome.position.copy(this.camera.position);

    this.aircraft.leftWingtipAnchor.getWorldPosition(this._leftTip);
    this.aircraft.rightWingtipAnchor.getWorldPosition(this._rightTip);
    this.vfx.update(
      rawDt,
      this.state,
      this._leftTip,
      this._rightTip,
      this.camera,
      this.atmosphere.sunDir,
      this.atmosphere.nightFactor,
    );

    this.audio.update(
      this.state.rpm,
      this.state.airspeedMs,
      this.state.stallWarning,
      this.phase === 'playing',
    );

    this.emitTelemetry(false);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') this.startFlight();
      return;
    }

    if (e.repeat) {
      this.keys.add(e.code);
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
      return;
    }
    if (e.code === 'KeyC') { this.cycleCamera(); return; }
    if (e.code === 'KeyG') { this.toggleGear(); return; }
    if (e.code === 'KeyF') { this.cycleFlaps(); return; }
    if (e.code === 'KeyT') { this.cycleTimeOfDay(); return; }
    if (e.code === 'KeyM') { this.toggleMute(); return; }
    if (e.code === 'KeyK') { this.toggleAutopilot(); return; }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDraggingOrbit = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.cameraMode !== 'orbit' && this.phase === 'playing') return;
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingOrbit || this.cameraMode !== 'orbit') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.007;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, -0.05, 1.18);
  };

  private handlePointerUp = (): void => {
    this.isDraggingOrbit = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.cameraMode !== 'orbit') return;
    const minD = Math.max(7.5, this.activeAircraft.wingspan * 0.72);
    const maxD = Math.max(48, this.activeAircraft.wingspan * 3.8);
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.04, minD, maxD);
  };

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);

    this.aircraft.dispose();
    this.world.dispose();
    this.vfx.dispose();
    this.routeGuidance.dispose();
    this.textures.dispose();
    this.depthTex.dispose();
    this.audio.dispose();

    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
