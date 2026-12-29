/**
 * Compact, data-driven blueprint dataset for the world's 50 largest metropolitan areas
 * (plus select iconic airport hub overrides such as Dubai, Singapore, Hong Kong, and San Francisco).
 * Pure TypeScript with zero Three.js dependencies so both the 3D renderer and node:test suites
 * share the exact same single source of truth.
 */

export type CityLayoutType =
  | 'grid_manhattan'
  | 'coastal_bay'
  | 'river_bisected'
  | 'radial_european'
  | 'sprawling_basin'
  | 'dense_highrise_delta'
  | 'desert_oasis_river';

export type CityPaletteId =
  | 'glass_blue'
  | 'limestone_terracotta'
  | 'modernist_concrete'
  | 'red_brick_historic'
  | 'neon_night_core'
  | 'desert_gold_glass'
  | 'tropical_white_glass';

export type WaterfrontKind = 'river' | 'bay' | 'strait' | 'dual_river' | 'coast' | 'none';

export type LandmarkKind =
  | 'eiffel_tower'
  | 'arc_triomphe'
  | 'one_wtc'
  | 'empire_state'
  | 'chrysler'
  | 'statue_of_liberty'
  | 'shanghai_tower'
  | 'oriental_pearl'
  | 'jin_mao'
  | 'tokyo_skytree'
  | 'tokyo_tower'
  | 'london_shard'
  | 'london_gherkin'
  | 'big_ben'
  | 'burj_khalifa'
  | 'christ_redeemer'
  | 'sugarloaf'
  | 'giza_pyramids'
  | 'petronas_twins'
  | 'taipei_101'
  | 'galata_tower'
  | 'bosphorus_bridge'
  | 'willis_tower'
  | 'john_hancock'
  | 'marina_bay_sands'
  | 'canton_tower'
  | 'lotte_world_tower'
  | 'n_seoul_tower'
  | 'cctv_hq'
  | 'citic_zun'
  | 'ping_an'
  | 'abeno_harukas'
  | 'osaka_castle'
  | 'india_gate'
  | 'qutub_minar'
  | 'mahanakhon'
  | 'landmark_81'
  | 'monas'
  | 'ostankino_tower'
  | 'moscow_spire'
  | 'obelisk_ba'
  | 'azadi_tower'
  | 'milad_tower'
  | 'us_bank_tower'
  | 'transamerica_pyramid'
  | 'bank_of_china_hk'
  | 'stepped_supertall'
  | 'twin_glass_spires'
  | 'hyperboloid_tower'
  | 'domed_citadel'
  | 'cable_bridge'
  | 'memorial_obelisk'
  | 'pagoda_tower'
  | 'azrieli_center'
  | 'bauhaus_skyline'
  | 'dome_of_the_rock'
  | 'old_city_walls'
  | 'shrine_of_the_book'
  | 'bahai_gardens'
  | 'port_cranes'
  | 'resort_hotels'
  | 'water_tower_civic'
  | 'tower_bridge'
  | 'colosseum'
  | 'st_peters'
  | 'sagrada_familia'
  | 'acropolis_parthenon'
  | 'brandenburg_gate'
  | 'fernsehturm'
  | 'matterhorn_peak'
  | 'charles_bridge'
  | 'eu_church_spire';

export interface WaterfrontSpec {
  kind: WaterfrontKind;
  /** Orientation angle of river/coastline axis in degrees (0 = aligned along Z) */
  angleDeg: number;
  /** Width of water body in meters */
  widthM: number;
  /** Lateral meander amplitude in meters */
  curveAmpM: number;
  /** Meander spatial frequency (rad/m) */
  curveFreq: number;
  /** Lateral offset from city center in meters */
  offsetM: number;
}

export interface CityLandmarkSpec {
  id: string;
  name: string;
  kind: LandmarkKind;
  /** Relative offset from city center in meters */
  relX: number;
  relZ: number;
  /** Real-world inspired height in meters (scaled gracefully inside 3D builder) */
  heightM: number;
  rotationDeg?: number;
}

export interface CityBlueprint {
  city: string;
  country: string;
  /** Primary airport ICAO in our 100-airport network */
  nearestIcao: string;
  /** Optional secondary airport ICAOs serving this metro area */
  secondaryIcaos?: string[];
  /** When false, keep the blueprint in CITIES_50 without binding it to an unrelated hub ICAO */
  bindToAirport?: boolean;
  centerLatLon: [number, number];
  /** Offset of city core relative to active runway center (km) */
  offsetFromRunwayKm: { x: number; z: number };
  layoutType: CityLayoutType;
  waterfront: WaterfrontSpec;
  /** Relative building density 0.45 .. 1.0 */
  skylineDensity: number;
  /** Tallest skyline tower height in meters (excluding hero spire peaks) */
  maxBuildingHeightM: number;
  architecturalPalette: CityPaletteId;
  /** Optional central green-belt/park patch offset and size (meters) */
  park?: { relX: number; relZ: number; widthM: number; lengthM: number };
  landmarks: CityLandmarkSpec[];
}

/**
 * The world's 50 largest metropolitan/urban areas with signature skyline blueprints.
 */
export const CITIES_50: CityBlueprint[] = [
  // 1. Tokyo
  {
    city: 'Tokyo',
    country: 'Japan',
    nearestIcao: 'RJTT',
    secondaryIcaos: ['RJAA'],
    centerLatLon: [35.6762, 139.6503],
    offsetFromRunwayKm: { x: 1.75, z: -1.45 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'river', angleDeg: 18, widthM: 170, curveAmpM: 160, curveFreq: 0.0014, offsetM: -260 },
    skylineDensity: 1.0,
    maxBuildingHeightM: 250,
    architecturalPalette: 'neon_night_core',
    park: { relX: -80, relZ: 120, widthM: 260, lengthM: 260 },
    landmarks: [
      { id: 'skytree', name: 'Tokyo Skytree', kind: 'tokyo_skytree', relX: -120, relZ: -380, heightM: 634 },
      { id: 'tokyo_tower', name: 'Tokyo Tower', kind: 'tokyo_tower', relX: 160, relZ: 210, heightM: 333 },
    ],
  },
  // 2. Delhi
  {
    city: 'Delhi',
    country: 'India',
    nearestIcao: 'VIDP',
    centerLatLon: [28.6139, 77.209],
    offsetFromRunwayKm: { x: 1.9, z: -1.2 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'river', angleDeg: 8, widthM: 140, curveAmpM: 140, curveFreq: 0.0012, offsetM: 520 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 165,
    architecturalPalette: 'limestone_terracotta',
    park: { relX: -40, relZ: 0, widthM: 320, lengthM: 180 },
    landmarks: [
      { id: 'india_gate', name: 'India Gate', kind: 'india_gate', relX: -100, relZ: 40, heightM: 42 },
      { id: 'qutub_minar', name: 'Qutub Minar', kind: 'qutub_minar', relX: 280, relZ: 240, heightM: 73 },
    ],
  },
  // 3. Shanghai
  {
    city: 'Shanghai',
    country: 'China',
    nearestIcao: 'ZSPD',
    secondaryIcaos: ['ZSSS'],
    centerLatLon: [31.2304, 121.4737],
    offsetFromRunwayKm: { x: 1.85, z: -1.4 },
    layoutType: 'dense_highrise_delta',
    waterfront: { kind: 'river', angleDeg: -14, widthM: 220, curveAmpM: 240, curveFreq: 0.0013, offsetM: -180 },
    skylineDensity: 0.98,
    maxBuildingHeightM: 380,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'shanghai_tower', name: 'Shanghai Tower', kind: 'shanghai_tower', relX: 60, relZ: -80, heightM: 632 },
      { id: 'oriental_pearl', name: 'Oriental Pearl Tower', kind: 'oriental_pearl', relX: -150, relZ: -200, heightM: 468 },
      { id: 'jin_mao', name: 'Jin Mao Tower', kind: 'jin_mao', relX: 210, relZ: -120, heightM: 421 },
    ],
  },
  // 4. Jakarta
  {
    city: 'Jakarta',
    country: 'Indonesia',
    nearestIcao: 'WIII',
    centerLatLon: [-6.2088, 106.8456],
    offsetFromRunwayKm: { x: 1.9, z: -1.25 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 90, widthM: 260, curveAmpM: 120, curveFreq: 0.001, offsetM: -720 },
    skylineDensity: 0.85,
    maxBuildingHeightM: 280,
    architecturalPalette: 'tropical_white_glass',
    park: { relX: -20, relZ: -20, widthM: 280, lengthM: 280 },
    landmarks: [
      { id: 'monas', name: 'National Monument (Monas)', kind: 'monas', relX: -20, relZ: -20, heightM: 132 },
      { id: 'autograph', name: 'Thamrin Nine Tower', kind: 'stepped_supertall', relX: 220, relZ: 140, heightM: 382 },
    ],
  },
  // 5. Dhaka
  {
    city: 'Dhaka',
    country: 'Bangladesh',
    nearestIcao: 'VIDP',
    bindToAirport: false,
    centerLatLon: [23.8103, 90.4125],
    offsetFromRunwayKm: { x: 2.0, z: -1.2 },
    layoutType: 'dense_highrise_delta',
    waterfront: { kind: 'river', angleDeg: 25, widthM: 180, curveAmpM: 190, curveFreq: 0.0015, offsetM: -200 },
    skylineDensity: 0.82,
    maxBuildingHeightM: 170,
    architecturalPalette: 'modernist_concrete',
    landmarks: [
      { id: 'jatiya_sangsad', name: 'National Parliament', kind: 'domed_citadel', relX: 40, relZ: 0, heightM: 95 },
      { id: 'city_centre', name: 'City Centre Dhaka', kind: 'stepped_supertall', relX: 220, relZ: -140, heightM: 171 },
    ],
  },
  // 6. Guangzhou
  {
    city: 'Guangzhou',
    country: 'China',
    nearestIcao: 'ZGGG',
    centerLatLon: [23.1291, 113.2644],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'dense_highrise_delta',
    waterfront: { kind: 'river', angleDeg: 78, widthM: 210, curveAmpM: 160, curveFreq: 0.0013, offsetM: 100 },
    skylineDensity: 0.94,
    maxBuildingHeightM: 360,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'canton_tower', name: 'Canton Tower', kind: 'canton_tower', relX: 0, relZ: 240, heightM: 600 },
      { id: 'ctf_finance', name: 'CTF Finance Centre', kind: 'stepped_supertall', relX: 160, relZ: -120, heightM: 530 },
    ],
  },
  // 7. Cairo
  {
    city: 'Cairo',
    country: 'Egypt',
    nearestIcao: 'HECA',
    centerLatLon: [30.0444, 31.2357],
    offsetFromRunwayKm: { x: 1.9, z: -1.25 },
    layoutType: 'desert_oasis_river',
    waterfront: { kind: 'dual_river', angleDeg: 6, widthM: 165, curveAmpM: 140, curveFreq: 0.0012, offsetM: -120 },
    skylineDensity: 0.84,
    maxBuildingHeightM: 165,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'giza_pyramids', name: 'Pyramids of Giza', kind: 'giza_pyramids', relX: -620, relZ: 340, heightM: 146 },
      { id: 'cairo_tower', name: 'Cairo Tower', kind: 'hyperboloid_tower', relX: -120, relZ: -60, heightM: 187 },
    ],
  },
  // 8. Manila
  {
    city: 'Manila',
    country: 'Philippines',
    nearestIcao: 'RPLL',
    centerLatLon: [14.5995, 120.9842],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 0, widthM: 320, curveAmpM: 160, curveFreq: 0.001, offsetM: -480 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 250,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'rizal_monument', name: 'Rizal Monument', kind: 'memorial_obelisk', relX: -190, relZ: -60, heightM: 60 },
      { id: 'gt_tower', name: 'Makati Skyline Spire', kind: 'stepped_supertall', relX: 160, relZ: -120, heightM: 260 },
    ],
  },
  // 9. Kolkata
  {
    city: 'Kolkata',
    country: 'India',
    nearestIcao: 'VIDP',
    bindToAirport: false,
    centerLatLon: [22.5726, 88.3639],
    offsetFromRunwayKm: { x: 1.9, z: -1.2 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 10, widthM: 200, curveAmpM: 150, curveFreq: 0.0013, offsetM: -260 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 190,
    architecturalPalette: 'limestone_terracotta',
    park: { relX: 0, relZ: 120, widthM: 300, lengthM: 220 },
    landmarks: [
      { id: 'victoria_memorial', name: 'Victoria Memorial', kind: 'domed_citadel', relX: 30, relZ: 120, heightM: 56 },
      { id: 'howrah_bridge', name: 'Howrah Bridge', kind: 'cable_bridge', relX: -260, relZ: -180, heightM: 82, rotationDeg: 90 },
    ],
  },
  // 10. Seoul
  {
    city: 'Seoul',
    country: 'South Korea',
    nearestIcao: 'RKSI',
    centerLatLon: [37.5665, 126.978],
    offsetFromRunwayKm: { x: 1.85, z: -1.4 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 82, widthM: 240, curveAmpM: 150, curveFreq: 0.0012, offsetM: 40 },
    skylineDensity: 0.96,
    maxBuildingHeightM: 310,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'lotte_world', name: 'Lotte World Tower', kind: 'lotte_world_tower', relX: 200, relZ: -180, heightM: 555 },
      { id: 'n_seoul_tower', name: 'N Seoul Tower', kind: 'n_seoul_tower', relX: -180, relZ: -260, heightM: 237 },
    ],
  },
  // 11. Karachi
  {
    city: 'Karachi',
    country: 'Pakistan',
    nearestIcao: 'OMDB',
    bindToAirport: false,
    centerLatLon: [24.8607, 67.0011],
    offsetFromRunwayKm: { x: 1.9, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 18, widthM: 280, curveAmpM: 130, curveFreq: 0.001, offsetM: -520 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 240,
    architecturalPalette: 'desert_gold_glass',
    landmarks: [
      { id: 'bahria_icon', name: 'Bahria Icon Tower', kind: 'stepped_supertall', relX: -120, relZ: -80, heightM: 273 },
      { id: 'mazar_e_quaid', name: 'Mazar-e-Quaid', kind: 'domed_citadel', relX: 160, relZ: 120, heightM: 65 },
    ],
  },
  // 12. Mumbai
  {
    city: 'Mumbai',
    country: 'India',
    nearestIcao: 'VABB',
    centerLatLon: [19.076, 72.8777],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 6, widthM: 320, curveAmpM: 190, curveFreq: 0.0012, offsetM: -420 },
    skylineDensity: 0.92,
    maxBuildingHeightM: 285,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'bandra_sea_link', name: 'Bandra–Worli Sea Link', kind: 'cable_bridge', relX: -340, relZ: -140, heightM: 126, rotationDeg: 12 },
      { id: 'world_one', name: 'World One Tower', kind: 'stepped_supertall', relX: 120, relZ: -120, heightM: 280 },
    ],
  },
  // 13. São Paulo
  {
    city: 'São Paulo',
    country: 'Brazil',
    nearestIcao: 'SBGR',
    centerLatLon: [-23.5505, -46.6333],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'river', angleDeg: 34, widthM: 90, curveAmpM: 120, curveFreq: 0.0015, offsetM: -220 },
    skylineDensity: 0.96,
    maxBuildingHeightM: 210,
    architecturalPalette: 'modernist_concrete',
    park: { relX: 140, relZ: 280, widthM: 260, lengthM: 220 },
    landmarks: [
      { id: 'estaiada_bridge', name: 'Octávio Frias Bridge', kind: 'cable_bridge', relX: -200, relZ: 60, heightM: 138, rotationDeg: 34 },
      { id: 'mirante_vale', name: 'Paulista Avenue Tower', kind: 'stepped_supertall', relX: 60, relZ: -140, heightM: 185 },
    ],
  },
  // 14. Bangkok
  {
    city: 'Bangkok',
    country: 'Thailand',
    nearestIcao: 'VTBS',
    centerLatLon: [13.7563, 100.5018],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: -10, widthM: 190, curveAmpM: 220, curveFreq: 0.0016, offsetM: -180 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 290,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'mahanakhon', name: 'King Power Mahanakhon', kind: 'mahanakhon', relX: 120, relZ: -60, heightM: 314 },
      { id: 'wat_arun', name: 'Wat Arun Spire', kind: 'pagoda_tower', relX: -260, relZ: 120, heightM: 86 },
    ],
  },
  // 15. Mexico City
  {
    city: 'Mexico City',
    country: 'Mexico',
    nearestIcao: 'MMMX',
    centerLatLon: [19.4326, -99.1332],
    offsetFromRunwayKm: { x: 1.9, z: -1.25 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 246,
    architecturalPalette: 'modernist_concrete',
    park: { relX: -220, relZ: 40, widthM: 320, lengthM: 260 },
    landmarks: [
      { id: 'torre_reforma', name: 'Torre Reforma', kind: 'stepped_supertall', relX: -60, relZ: -80, heightM: 246 },
      { id: 'angel_indep', name: 'Angel of Independence', kind: 'memorial_obelisk', relX: 120, relZ: -20, heightM: 52 },
    ],
  },
  // 16. Beijing
  {
    city: 'Beijing',
    country: 'China',
    nearestIcao: 'ZBAA',
    secondaryIcaos: ['ZBAD'],
    centerLatLon: [39.9042, 116.4074],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'grid_manhattan',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.92,
    maxBuildingHeightM: 340,
    architecturalPalette: 'glass_blue',
    park: { relX: -300, relZ: 0, widthM: 360, lengthM: 320 },
    landmarks: [
      { id: 'citic_zun', name: 'China Zun (CITIC Tower)', kind: 'citic_zun', relX: 180, relZ: -120, heightM: 528 },
      { id: 'cctv_hq', name: 'CCTV Headquarters', kind: 'cctv_hq', relX: 20, relZ: -60, heightM: 234 },
    ],
  },
  // 17. Lahore
  {
    city: 'Lahore',
    country: 'Pakistan',
    nearestIcao: 'VIDP',
    bindToAirport: false,
    centerLatLon: [31.5204, 74.3587],
    offsetFromRunwayKm: { x: 1.95, z: -1.2 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 40, widthM: 120, curveAmpM: 130, curveFreq: 0.0014, offsetM: -380 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 140,
    architecturalPalette: 'red_brick_historic',
    landmarks: [
      { id: 'minar_e_pakistan', name: 'Minar-e-Pakistan', kind: 'memorial_obelisk', relX: -80, relZ: -60, heightM: 70 },
      { id: 'badshahi', name: 'Badshahi Mosque', kind: 'domed_citadel', relX: 140, relZ: 80, heightM: 60 },
    ],
  },
  // 18. Istanbul
  {
    city: 'Istanbul',
    country: 'Turkey',
    nearestIcao: 'LTFM',
    centerLatLon: [41.0082, 28.9784],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'strait', angleDeg: 14, widthM: 310, curveAmpM: 180, curveFreq: 0.0012, offsetM: -80 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 220,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'galata_tower', name: 'Galata Tower', kind: 'galata_tower', relX: -300, relZ: 140, heightM: 67 },
      { id: 'bosphorus_bridge', name: 'Bosphorus Bridge', kind: 'bosphorus_bridge', relX: -80, relZ: -120, heightM: 165, rotationDeg: 90 },
      { id: 'camlica_tower', name: 'Çamlıca Tower', kind: 'hyperboloid_tower', relX: 290, relZ: -100, heightM: 369 },
    ],
  },
  // 19. Moscow
  {
    city: 'Moscow',
    country: 'Russia',
    nearestIcao: 'EFHK',
    bindToAirport: false,
    centerLatLon: [55.7558, 37.6173],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 62, widthM: 150, curveAmpM: 230, curveFreq: 0.0015, offsetM: 40 },
    skylineDensity: 0.86,
    maxBuildingHeightM: 340,
    architecturalPalette: 'red_brick_historic',
    landmarks: [
      { id: 'ostankino', name: 'Ostankino Tower', kind: 'ostankino_tower', relX: -220, relZ: -260, heightM: 540 },
      { id: 'moscow_city', name: 'Federation Tower', kind: 'moscow_spire', relX: 160, relZ: 60, heightM: 374 },
    ],
  },
  // 20. Ho Chi Minh City
  {
    city: 'Ho Chi Minh City',
    country: 'Vietnam',
    nearestIcao: 'VVTS',
    centerLatLon: [10.8231, 106.6297],
    offsetFromRunwayKm: { x: 1.85, z: -1.25 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: -22, widthM: 185, curveAmpM: 210, curveFreq: 0.0016, offsetM: 40 },
    skylineDensity: 0.86,
    maxBuildingHeightM: 262,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'landmark_81', name: 'Landmark 81', kind: 'landmark_81', relX: -80, relZ: -120, heightM: 461 },
      { id: 'bitexco', name: 'Bitexco Financial Tower', kind: 'stepped_supertall', relX: -260, relZ: 120, heightM: 262 },
    ],
  },
  // 21. Buenos Aires
  {
    city: 'Buenos Aires',
    country: 'Argentina',
    nearestIcao: 'SAEZ',
    centerLatLon: [-34.6037, -58.3816],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 10, widthM: 320, curveAmpM: 120, curveFreq: 0.001, offsetM: 560 },
    skylineDensity: 0.84,
    maxBuildingHeightM: 235,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'obelisk_ba', name: 'Obelisco de Buenos Aires', kind: 'obelisk_ba', relX: -40, relZ: 20, heightM: 68 },
      { id: 'alvear_tower', name: 'Alvear Tower', kind: 'stepped_supertall', relX: 220, relZ: -80, heightM: 235 },
    ],
  },
  // 22. Shenzhen
  {
    city: 'Shenzhen',
    country: 'China',
    nearestIcao: 'ZGSZ',
    centerLatLon: [22.5431, 114.0579],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 85, widthM: 300, curveAmpM: 160, curveFreq: 0.001, offsetM: 560 },
    skylineDensity: 0.98,
    maxBuildingHeightM: 380,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'ping_an', name: 'Ping An Finance Centre', kind: 'ping_an', relX: 40, relZ: -100, heightM: 599 },
      { id: 'kk100', name: 'KK100 Tower', kind: 'stepped_supertall', relX: 260, relZ: 60, heightM: 442 },
    ],
  },
  // 23. New York City
  {
    city: 'New York City',
    country: 'USA',
    nearestIcao: 'KJFK',
    secondaryIcaos: ['KEWR'],
    centerLatLon: [40.7128, -74.006],
    offsetFromRunwayKm: { x: 1.55, z: -1.65 },
    layoutType: 'grid_manhattan',
    waterfront: { kind: 'dual_river', angleDeg: 10, widthM: 230, curveAmpM: 90, curveFreq: 0.001, offsetM: 0 },
    skylineDensity: 1.0,
    maxBuildingHeightM: 380,
    architecturalPalette: 'glass_blue',
    park: { relX: 0, relZ: -380, widthM: 185, lengthM: 420 },
    landmarks: [
      { id: 'one_wtc', name: 'One World Trade Center', kind: 'one_wtc', relX: -120, relZ: 310, heightM: 541 },
      { id: 'empire_state', name: 'Empire State Building', kind: 'empire_state', relX: 35, relZ: -60, heightM: 443 },
      { id: 'chrysler', name: 'Chrysler Building', kind: 'chrysler', relX: 165, relZ: -115, heightM: 319 },
      { id: 'liberty', name: 'Statue of Liberty', kind: 'statue_of_liberty', relX: -395, relZ: 560, heightM: 93 },
    ],
  },
  // 24. Bengaluru
  {
    city: 'Bengaluru',
    country: 'India',
    nearestIcao: 'VOBL',
    centerLatLon: [12.9716, 77.5946],
    offsetFromRunwayKm: { x: 1.9, z: -1.3 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 180,
    architecturalPalette: 'tropical_white_glass',
    park: { relX: 0, relZ: 20, widthM: 260, lengthM: 240 },
    landmarks: [
      { id: 'vidhana_soudha', name: 'Vidhana Soudha', kind: 'domed_citadel', relX: -40, relZ: 20, heightM: 52 },
      { id: 'wtc_blr', name: 'WTC Bengaluru', kind: 'stepped_supertall', relX: 200, relZ: -140, heightM: 168 },
    ],
  },
  // 25. Lagos
  {
    city: 'Lagos',
    country: 'Nigeria',
    nearestIcao: 'GMMN',
    bindToAirport: false,
    centerLatLon: [6.5244, 3.3792],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 80, widthM: 290, curveAmpM: 160, curveFreq: 0.0012, offsetM: 120 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 175,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'necom_house', name: 'NECOM House', kind: 'stepped_supertall', relX: -80, relZ: -120, heightM: 160 },
      { id: 'lekki_link', name: 'Lekki–Ikoyi Link Bridge', kind: 'cable_bridge', relX: 160, relZ: 120, heightM: 92, rotationDeg: 80 },
    ],
  },
  // 26. Osaka
  {
    city: 'Osaka',
    country: 'Japan',
    nearestIcao: 'RJBB',
    centerLatLon: [34.6937, 135.5023],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'river', angleDeg: 74, widthM: 160, curveAmpM: 130, curveFreq: 0.0015, offsetM: -80 },
    skylineDensity: 0.94,
    maxBuildingHeightM: 300,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'abeno_harukas', name: 'Abeno Harukas', kind: 'abeno_harukas', relX: 140, relZ: 180, heightM: 300 },
      { id: 'osaka_castle', name: 'Osaka Castle', kind: 'osaka_castle', relX: -140, relZ: -140, heightM: 58 },
    ],
  },
  // 27. Los Angeles
  {
    city: 'Los Angeles',
    country: 'USA',
    nearestIcao: 'KLAX',
    centerLatLon: [34.0522, -118.2437],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'coast', angleDeg: -8, widthM: 300, curveAmpM: 140, curveFreq: 0.0009, offsetM: -680 },
    skylineDensity: 0.84,
    maxBuildingHeightM: 310,
    architecturalPalette: 'desert_gold_glass',
    landmarks: [
      { id: 'us_bank_tower', name: 'U.S. Bank Tower', kind: 'us_bank_tower', relX: 40, relZ: -60, heightM: 310 },
      { id: 'wilshire_grand', name: 'Wilshire Grand Center', kind: 'stepped_supertall', relX: -110, relZ: -10, heightM: 335 },
    ],
  },
  // 28. Luanda
  {
    city: 'Luanda',
    country: 'Angola',
    nearestIcao: 'FAOR',
    bindToAirport: false,
    centerLatLon: [-8.839, 13.2894],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 18, widthM: 280, curveAmpM: 150, curveFreq: 0.001, offsetM: -460 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 165,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'imon_tower', name: 'IMOB Business Tower', kind: 'twin_glass_spires', relX: -60, relZ: -80, heightM: 145 },
      { id: 'agostinho_neto', name: 'Agostinho Neto Memorial', kind: 'memorial_obelisk', relX: 200, relZ: 140, heightM: 120 },
    ],
  },
  // 29. Chennai
  {
    city: 'Chennai',
    country: 'India',
    nearestIcao: 'VOBL',
    bindToAirport: false,
    centerLatLon: [13.0827, 80.2707],
    offsetFromRunwayKm: { x: 1.9, z: -1.25 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 6, widthM: 280, curveAmpM: 120, curveFreq: 0.001, offsetM: 520 },
    skylineDensity: 0.76,
    maxBuildingHeightM: 170,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'kapaleeshwarar', name: 'Marina Spire Tower', kind: 'pagoda_tower', relX: 160, relZ: 60, heightM: 88 },
      { id: 'lic_chennai', name: 'Chennai Tower', kind: 'stepped_supertall', relX: -60, relZ: -120, heightM: 155 },
    ],
  },
  // 30. Kinshasa
  {
    city: 'Kinshasa',
    country: 'DR Congo',
    nearestIcao: 'HAAB',
    bindToAirport: false,
    centerLatLon: [-4.4419, 15.2663],
    offsetFromRunwayKm: { x: 1.85, z: -1.25 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 68, widthM: 280, curveAmpM: 180, curveFreq: 0.001, offsetM: -360 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 165,
    architecturalPalette: 'modernist_concrete',
    landmarks: [
      { id: 'limete_tower', name: 'Tour de l’Échangeur', kind: 'hyperboloid_tower', relX: 60, relZ: 80, heightM: 210 },
      { id: 'rtnc_tower', name: 'Congo River Tower', kind: 'stepped_supertall', relX: -120, relZ: -140, heightM: 150 },
    ],
  },
  // 31. Bogotá
  {
    city: 'Bogotá',
    country: 'Colombia',
    nearestIcao: 'SKBO',
    centerLatLon: [4.711, -74.0721],
    offsetFromRunwayKm: { x: 1.9, z: -1.25 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.82,
    maxBuildingHeightM: 216,
    architecturalPalette: 'red_brick_historic',
    landmarks: [
      { id: 'bd_bacata', name: 'BD Bacatá', kind: 'twin_glass_spires', relX: 20, relZ: -40, heightM: 216 },
      { id: 'colpatria', name: 'Torre Colpatria', kind: 'stepped_supertall', relX: 160, relZ: -120, heightM: 196 },
    ],
  },
  // 32. Lima
  {
    city: 'Lima',
    country: 'Peru',
    nearestIcao: 'SPJC',
    centerLatLon: [-12.0464, -77.0428],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: -14, widthM: 320, curveAmpM: 130, curveFreq: 0.001, offsetM: -460 },
    skylineDensity: 0.8,
    maxBuildingHeightM: 170,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'banco_nacion', name: 'Torre Banco de la Nación', kind: 'stepped_supertall', relX: 140, relZ: -80, heightM: 140 },
      { id: 'lima_basilica', name: 'Lima Cathedral', kind: 'domed_citadel', relX: -120, relZ: 120, heightM: 58 },
    ],
  },
  // 33. London
  {
    city: 'London',
    country: 'UK',
    nearestIcao: 'EGLL',
    secondaryIcaos: ['EGKK'],
    centerLatLon: [51.5074, -0.1278],
    offsetFromRunwayKm: { x: 1.85, z: -1.4 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 84, widthM: 185, curveAmpM: 230, curveFreq: 0.0016, offsetM: 40 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 270,
    architecturalPalette: 'red_brick_historic',
    park: { relX: -320, relZ: -120, widthM: 280, lengthM: 220 },
    landmarks: [
      { id: 'london_shard', name: 'The Shard', kind: 'london_shard', relX: 80, relZ: 210, heightM: 310 },
      { id: 'london_gherkin', name: '30 St Mary Axe (Gherkin)', kind: 'london_gherkin', relX: 190, relZ: -150, heightM: 180 },
      { id: 'big_ben', name: 'Elizabeth Tower (Big Ben)', kind: 'big_ben', relX: -240, relZ: 90, heightM: 96 },
    ],
  },
  // 34. Rio de Janeiro
  {
    city: 'Rio de Janeiro',
    country: 'Brazil',
    nearestIcao: 'SBGL',
    centerLatLon: [-22.9068, -43.1729],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 32, widthM: 340, curveAmpM: 220, curveFreq: 0.0013, offsetM: 380 },
    skylineDensity: 0.8,
    maxBuildingHeightM: 165,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'christ_redeemer', name: 'Christ the Redeemer', kind: 'christ_redeemer', relX: -240, relZ: -160, heightM: 190 },
      { id: 'sugarloaf', name: 'Sugarloaf Mountain', kind: 'sugarloaf', relX: 320, relZ: 240, heightM: 185 },
    ],
  },
  // 35. Paris
  {
    city: 'Paris',
    country: 'France',
    nearestIcao: 'LFPG',
    centerLatLon: [48.8566, 2.3522],
    offsetFromRunwayKm: { x: 1.85, z: -1.4 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 78, widthM: 145, curveAmpM: 210, curveFreq: 0.0015, offsetM: 20 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 145,
    architecturalPalette: 'limestone_terracotta',
    park: { relX: -140, relZ: 120, widthM: 180, lengthM: 300 },
    landmarks: [
      { id: 'eiffel_tower', name: 'Eiffel Tower', kind: 'eiffel_tower', relX: -160, relZ: 110, heightM: 330 },
      { id: 'arc_triomphe', name: 'Arc de Triomphe', kind: 'arc_triomphe', relX: -260, relZ: -160, heightM: 50 },
      { id: 'tour_montparnasse', name: 'Tour Montparnasse', kind: 'stepped_supertall', relX: 180, relZ: 220, heightM: 210 },
    ],
  },
  // 36. Hyderabad
  {
    city: 'Hyderabad',
    country: 'India',
    nearestIcao: 'VOBL',
    bindToAirport: false,
    centerLatLon: [17.385, 78.4867],
    offsetFromRunwayKm: { x: 1.9, z: -1.2 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'river', angleDeg: 85, widthM: 110, curveAmpM: 110, curveFreq: 0.0014, offsetM: 120 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 195,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'charminar', name: 'Charminar', kind: 'domed_citadel', relX: -100, relZ: 120, heightM: 56 },
      { id: 'sas_crown', name: 'HITEC City Spire', kind: 'stepped_supertall', relX: 180, relZ: -100, heightM: 215 },
    ],
  },
  // 37. Tehran
  {
    city: 'Tehran',
    country: 'Iran',
    nearestIcao: 'OERK',
    bindToAirport: false,
    centerLatLon: [35.6892, 51.389],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.8,
    maxBuildingHeightM: 190,
    architecturalPalette: 'modernist_concrete',
    landmarks: [
      { id: 'milad_tower', name: 'Milad Tower', kind: 'milad_tower', relX: -120, relZ: -120, heightM: 435 },
      { id: 'azadi_tower', name: 'Azadi Tower', kind: 'azadi_tower', relX: 180, relZ: 120, heightM: 45 },
    ],
  },
  // 38. Taipei
  {
    city: 'Taipei',
    country: 'Taiwan',
    nearestIcao: 'RCTP',
    centerLatLon: [25.033, 121.5654],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'river', angleDeg: 28, widthM: 165, curveAmpM: 140, curveFreq: 0.0014, offsetM: -260 },
    skylineDensity: 0.92,
    maxBuildingHeightM: 270,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'taipei_101', name: 'Taipei 101', kind: 'taipei_101', relX: 80, relZ: -40, heightM: 508 },
      { id: 'nanshan_plaza', name: 'Nan Shan Plaza', kind: 'stepped_supertall', relX: 210, relZ: 40, heightM: 272 },
    ],
  },
  // 39. Bandung
  {
    city: 'Bandung',
    country: 'Indonesia',
    nearestIcao: 'WIII',
    bindToAirport: false,
    centerLatLon: [-6.9175, 107.6191],
    offsetFromRunwayKm: { x: 1.9, z: -1.2 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 140,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'gedung_sate', name: 'Gedung Sate', kind: 'pagoda_tower', relX: 0, relZ: 0, heightM: 68 },
      { id: 'pasupati', name: 'Pasupati Cable Bridge', kind: 'cable_bridge', relX: 140, relZ: -140, heightM: 64, rotationDeg: 88 },
    ],
  },
  // 40. Kuala Lumpur
  {
    city: 'Kuala Lumpur',
    country: 'Malaysia',
    nearestIcao: 'WMKK',
    centerLatLon: [3.139, 101.6869],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'dense_highrise_delta',
    waterfront: { kind: 'river', angleDeg: -18, widthM: 105, curveAmpM: 130, curveFreq: 0.0014, offsetM: -220 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 320,
    architecturalPalette: 'tropical_white_glass',
    park: { relX: 80, relZ: 80, widthM: 220, lengthM: 220 },
    landmarks: [
      { id: 'petronas', name: 'Petronas Twin Towers', kind: 'petronas_twins', relX: 60, relZ: -100, heightM: 452 },
      { id: 'kl_tower', name: 'Menara KL', kind: 'hyperboloid_tower', relX: -180, relZ: -40, heightM: 421 },
    ],
  },
  // 41. Dar es Salaam
  {
    city: 'Dar es Salaam',
    country: 'Tanzania',
    nearestIcao: 'HAAB',
    bindToAirport: false,
    centerLatLon: [-6.7924, 39.2083],
    offsetFromRunwayKm: { x: 1.85, z: -1.25 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 10, widthM: 290, curveAmpM: 140, curveFreq: 0.001, offsetM: 460 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 155,
    architecturalPalette: 'tropical_white_glass',
    landmarks: [
      { id: 'pspf_twins', name: 'PSPF Twin Towers', kind: 'twin_glass_spires', relX: 40, relZ: -60, heightM: 153 },
      { id: 'kigamboni', name: 'Kigamboni Bridge', kind: 'cable_bridge', relX: 280, relZ: 120, heightM: 76, rotationDeg: 12 },
    ],
  },
  // 42. Suzhou
  {
    city: 'Suzhou',
    country: 'China',
    nearestIcao: 'ZSPD',
    bindToAirport: false,
    centerLatLon: [31.2989, 120.5853],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 4, widthM: 170, curveAmpM: 130, curveFreq: 0.0012, offsetM: 80 },
    skylineDensity: 0.86,
    maxBuildingHeightM: 310,
    architecturalPalette: 'glass_blue',
    landmarks: [
      { id: 'gate_orient', name: 'Gate to the East', kind: 'twin_glass_spires', relX: 0, relZ: -80, heightM: 302 },
      { id: 'tiger_hill', name: 'Tiger Hill Pagoda', kind: 'pagoda_tower', relX: -240, relZ: 120, heightM: 64 },
    ],
  },
  // 43. Ahmedabad
  {
    city: 'Ahmedabad',
    country: 'India',
    nearestIcao: 'VABB',
    bindToAirport: false,
    centerLatLon: [23.0225, 72.5714],
    offsetFromRunwayKm: { x: 1.9, z: -1.2 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 12, widthM: 150, curveAmpM: 110, curveFreq: 0.0014, offsetM: -60 },
    skylineDensity: 0.76,
    maxBuildingHeightM: 165,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'gift_one', name: 'GIFT One Tower', kind: 'twin_glass_spires', relX: 160, relZ: -100, heightM: 122 },
      { id: 'atal_bridge', name: 'Sabarmati Promenade', kind: 'cable_bridge', relX: -60, relZ: 80, heightM: 52, rotationDeg: 90 },
    ],
  },
  // 44. Hangzhou
  {
    city: 'Hangzhou',
    country: 'China',
    nearestIcao: 'ZSPD',
    bindToAirport: false,
    centerLatLon: [30.2741, 120.1551],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 72, widthM: 250, curveAmpM: 160, curveFreq: 0.0012, offsetM: 240 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 290,
    architecturalPalette: 'glass_blue',
    landmarks: [
      { id: 'leifeng_pagoda', name: 'Leifeng Pagoda', kind: 'pagoda_tower', relX: -220, relZ: 80, heightM: 71 },
      { id: 'hangzhou_gate', name: 'Hangzhou Century Gate', kind: 'twin_glass_spires', relX: 120, relZ: -100, heightM: 310 },
    ],
  },
  // 45. Alexandria
  {
    city: 'Alexandria',
    country: 'Egypt',
    nearestIcao: 'HECA',
    bindToAirport: false,
    centerLatLon: [31.2001, 29.9187],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 82, widthM: 320, curveAmpM: 140, curveFreq: 0.001, offsetM: -420 },
    skylineDensity: 0.8,
    maxBuildingHeightM: 155,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'qaitbay', name: 'Citadel of Qaitbay', kind: 'domed_citadel', relX: -220, relZ: -200, heightM: 48 },
      { id: 'stanley_bridge', name: 'Stanley Corniche Bridge', kind: 'cable_bridge', relX: 120, relZ: -200, heightM: 58, rotationDeg: 82 },
    ],
  },
  // 46. Tianjin
  {
    city: 'Tianjin',
    country: 'China',
    nearestIcao: 'ZBAA',
    bindToAirport: false,
    centerLatLon: [39.3434, 117.3616],
    offsetFromRunwayKm: { x: 1.9, z: -1.35 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: -26, widthM: 160, curveAmpM: 180, curveFreq: 0.0014, offsetM: -80 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 330,
    architecturalPalette: 'glass_blue',
    landmarks: [
      { id: 'tianjin_ctf', name: 'Tianjin CTF Finance', kind: 'shanghai_tower', relX: 140, relZ: -80, heightM: 530 },
      { id: 'tianjin_radio', name: 'Tianjin Radio Tower', kind: 'hyperboloid_tower', relX: -180, relZ: 100, heightM: 415 },
    ],
  },
  // 47. Wuhan
  {
    city: 'Wuhan',
    country: 'China',
    nearestIcao: 'ZGGG',
    bindToAirport: false,
    centerLatLon: [30.5928, 114.3055],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'dual_river', angleDeg: 18, widthM: 220, curveAmpM: 150, curveFreq: 0.0011, offsetM: -60 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 320,
    architecturalPalette: 'glass_blue',
    landmarks: [
      { id: 'greenland_center', name: 'Wuhan Greenland Center', kind: 'stepped_supertall', relX: 180, relZ: -120, heightM: 476 },
      { id: 'yellow_crane', name: 'Yellow Crane Tower', kind: 'pagoda_tower', relX: -200, relZ: 80, heightM: 56 },
    ],
  },
  // 48. Chicago
  {
    city: 'Chicago',
    country: 'USA',
    nearestIcao: 'KORD',
    centerLatLon: [41.8781, -87.6298],
    offsetFromRunwayKm: { x: 1.85, z: -1.4 },
    layoutType: 'grid_manhattan',
    waterfront: { kind: 'coast', angleDeg: 0, widthM: 320, curveAmpM: 80, curveFreq: 0.0009, offsetM: 520 },
    skylineDensity: 0.98,
    maxBuildingHeightM: 340,
    architecturalPalette: 'glass_blue',
    park: { relX: 310, relZ: 40, widthM: 160, lengthM: 420 },
    landmarks: [
      { id: 'willis_tower', name: 'Willis Tower', kind: 'willis_tower', relX: -40, relZ: 120, heightM: 527 },
      { id: 'john_hancock', name: '875 North Michigan (Hancock)', kind: 'john_hancock', relX: 110, relZ: -210, heightM: 457 },
    ],
  },
  // 49. Chongqing
  {
    city: 'Chongqing',
    country: 'China',
    nearestIcao: 'ZUTF',
    bindToAirport: false,
    centerLatLon: [29.4316, 106.9123],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'dense_highrise_delta',
    waterfront: { kind: 'dual_river', angleDeg: 28, widthM: 210, curveAmpM: 200, curveFreq: 0.0014, offsetM: -60 },
    skylineDensity: 0.96,
    maxBuildingHeightM: 310,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'raffles_cq', name: 'Raffles City Chongqing', kind: 'marina_bay_sands', relX: 20, relZ: -80, heightM: 354 },
      { id: 'cq_wfc', name: 'Chongqing WFC', kind: 'stepped_supertall', relX: 210, relZ: 110, heightM: 339 },
    ],
  },
  // 50. Chengdu
  {
    city: 'Chengdu',
    country: 'China',
    nearestIcao: 'ZUTF',
    centerLatLon: [30.5728, 104.0668],
    offsetFromRunwayKm: { x: 1.85, z: -1.3 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: -14, widthM: 120, curveAmpM: 140, curveFreq: 0.0015, offsetM: 140 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 260,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'west_pearl', name: 'West Pearl Tower', kind: 'hyperboloid_tower', relX: 160, relZ: -120, heightM: 339 },
      { id: 'chengdu_twin', name: 'Tianfu Twin Towers', kind: 'twin_glass_spires', relX: -80, relZ: 80, heightM: 220 },
    ],
  },
];

/**
 * Bonus iconic hub blueprints so major non-top-50 airport hubs (Dubai, Singapore,
 * Hong Kong, San Francisco) also showcase signature monuments like Burj Khalifa & Marina Bay Sands.
 */
export const EXTRA_HUB_BLUEPRINTS: CityBlueprint[] = [
  {
    city: 'Dubai',
    country: 'UAE',
    nearestIcao: 'OMDB',
    secondaryIcaos: ['OMDW'],
    centerLatLon: [25.1972, 55.2744],
    offsetFromRunwayKm: { x: 1.65, z: -1.15 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 18, widthM: 360, curveAmpM: 160, curveFreq: 0.0009, offsetM: -680 },
    skylineDensity: 0.94,
    maxBuildingHeightM: 360,
    architecturalPalette: 'desert_gold_glass',
    landmarks: [
      { id: 'burj_khalifa', name: 'Burj Khalifa', kind: 'burj_khalifa', relX: 40, relZ: -40, heightM: 828 },
      { id: 'burj_spire_pair', name: 'Emirates Towers', kind: 'twin_glass_spires', relX: -190, relZ: -200, heightM: 355 },
    ],
  },
  {
    city: 'Singapore',
    country: 'Singapore',
    nearestIcao: 'WSSS',
    centerLatLon: [1.2834, 103.8607],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 12, widthM: 320, curveAmpM: 160, curveFreq: 0.0012, offsetM: -360 },
    skylineDensity: 0.96,
    maxBuildingHeightM: 280,
    architecturalPalette: 'neon_night_core',
    park: { relX: -80, relZ: 140, widthM: 240, lengthM: 240 },
    landmarks: [
      { id: 'marina_bay_sands', name: 'Marina Bay Sands', kind: 'marina_bay_sands', relX: -120, relZ: -80, heightM: 207 },
      { id: 'guoco_tower', name: 'Guoco Tower', kind: 'stepped_supertall', relX: 180, relZ: 60, heightM: 290 },
    ],
  },
  {
    city: 'Hong Kong',
    country: 'China',
    nearestIcao: 'VHHH',
    centerLatLon: [22.2793, 114.1628],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'strait', angleDeg: 78, widthM: 320, curveAmpM: 140, curveFreq: 0.0011, offsetM: -80 },
    skylineDensity: 1.0,
    maxBuildingHeightM: 380,
    architecturalPalette: 'neon_night_core',
    landmarks: [
      { id: 'bank_of_china', name: 'Bank of China Tower', kind: 'bank_of_china_hk', relX: -40, relZ: 140, heightM: 367 },
      { id: 'icc_hk', name: 'ICC Tower', kind: 'stepped_supertall', relX: 120, relZ: -260, heightM: 484 },
    ],
  },
  {
    city: 'San Francisco',
    country: 'USA',
    nearestIcao: 'KSFO',
    centerLatLon: [37.7749, -122.4194],
    offsetFromRunwayKm: { x: 1.85, z: -1.35 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'bay', angleDeg: 4, widthM: 320, curveAmpM: 140, curveFreq: 0.001, offsetM: 480 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 326,
    architecturalPalette: 'glass_blue',
    landmarks: [
      { id: 'transamerica', name: 'Transamerica Pyramid', kind: 'transamerica_pyramid', relX: -60, relZ: -90, heightM: 260 },
      { id: 'salesforce_tower', name: 'Salesforce Tower', kind: 'stepped_supertall', relX: 120, relZ: 40, heightM: 326 },
    ],
  },
];

// Build fast lookup prioritizing primary ICAO mappings first so e.g. VIDP resolves to Delhi,
// ZSPD resolves to Shanghai, ZBAA resolves to Beijing, HECA resolves to Cairo, etc.
const CITY_BY_ICAO = new Map<string, CityBlueprint>();
for (const bp of EXTRA_HUB_BLUEPRINTS) {
  if (!CITY_BY_ICAO.has(bp.nearestIcao)) CITY_BY_ICAO.set(bp.nearestIcao, bp);
  for (const sec of bp.secondaryIcaos ?? []) {
    if (!CITY_BY_ICAO.has(sec)) CITY_BY_ICAO.set(sec, bp);
  }
}
for (const bp of CITIES_50) {
  if (bp.bindToAirport === false) continue;
  if (!CITY_BY_ICAO.has(bp.nearestIcao)) CITY_BY_ICAO.set(bp.nearestIcao, bp);
  for (const sec of bp.secondaryIcaos ?? []) {
    if (!CITY_BY_ICAO.has(sec)) CITY_BY_ICAO.set(sec, bp);
  }
}

export function getCityBlueprintForAirport(icao: string): CityBlueprint | null {
  return CITY_BY_ICAO.get(icao) ?? null;
}
