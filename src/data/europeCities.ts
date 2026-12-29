/**
 * Embedded Core Dataset for Europe covering all 44 sovereign European countries
 * plus microstates (Andorra, Liechtenstein, Luxembourg, Monaco, San Marino, Vatican City),
 * ~150 major & regional cities/towns, iconic scenic regional airports, and hero landmarks.
 * Zero Three.js or DOM dependencies.
 */

import type { AirportRecord } from '../sim/airportsMath';
import type { CityBlueprint, CityPaletteId } from './cities50';
import type {
  EuropeCountryMeta,
  EuropeSubRegion,
  RegionalCityRecord,
} from './regionalCitiesTypes';

export const EUROPE_COUNTRIES: EuropeCountryMeta[] = [
  // Western & Atlantic Europe
  { code: 'UK', name: 'United Kingdom', region: 'western_atlantic', capital: 'London', palette: 'red_brick_historic' },
  { code: 'IE', name: 'Ireland', region: 'western_atlantic', capital: 'Dublin', palette: 'red_brick_historic' },
  { code: 'FR', name: 'France', region: 'western_atlantic', capital: 'Paris', palette: 'limestone_terracotta' },
  { code: 'NL', name: 'Netherlands', region: 'western_atlantic', capital: 'Amsterdam', palette: 'red_brick_historic' },
  { code: 'BE', name: 'Belgium', region: 'western_atlantic', capital: 'Brussels', palette: 'red_brick_historic' },
  { code: 'LU', name: 'Luxembourg', region: 'western_atlantic', capital: 'Luxembourg City', palette: 'limestone_terracotta' },
  // Mediterranean & Southern Europe
  { code: 'ES', name: 'Spain', region: 'mediterranean', capital: 'Madrid', palette: 'limestone_terracotta' },
  { code: 'PT', name: 'Portugal', region: 'mediterranean', capital: 'Lisbon', palette: 'limestone_terracotta' },
  { code: 'AD', name: 'Andorra', region: 'mediterranean', capital: 'Andorra la Vella', palette: 'limestone_terracotta' },
  { code: 'MC', name: 'Monaco', region: 'mediterranean', capital: 'Monaco', palette: 'limestone_terracotta' },
  { code: 'IT', name: 'Italy', region: 'mediterranean', capital: 'Rome', palette: 'limestone_terracotta' },
  { code: 'VA', name: 'Vatican City', region: 'mediterranean', capital: 'Vatican City', palette: 'limestone_terracotta' },
  { code: 'SM', name: 'San Marino', region: 'mediterranean', capital: 'San Marino', palette: 'limestone_terracotta' },
  { code: 'MT', name: 'Malta', region: 'mediterranean', capital: 'Valletta', palette: 'limestone_terracotta' },
  { code: 'GR', name: 'Greece', region: 'mediterranean', capital: 'Athens', palette: 'limestone_terracotta' },
  { code: 'CY', name: 'Cyprus', region: 'mediterranean', capital: 'Nicosia', palette: 'limestone_terracotta' },
  { code: 'HR', name: 'Croatia', region: 'mediterranean', capital: 'Zagreb', palette: 'limestone_terracotta' },
  { code: 'AL', name: 'Albania', region: 'mediterranean', capital: 'Tirana', palette: 'limestone_terracotta' },
  { code: 'ME', name: 'Montenegro', region: 'mediterranean', capital: 'Podgorica', palette: 'limestone_terracotta' },
  // Alpine & Central Europe
  { code: 'CH', name: 'Switzerland', region: 'alpine_central', capital: 'Bern', palette: 'red_brick_historic' },
  { code: 'LI', name: 'Liechtenstein', region: 'alpine_central', capital: 'Vaduz', palette: 'red_brick_historic' },
  { code: 'AT', name: 'Austria', region: 'alpine_central', capital: 'Vienna', palette: 'limestone_terracotta' },
  { code: 'DE', name: 'Germany', region: 'alpine_central', capital: 'Berlin', palette: 'modernist_concrete' },
  { code: 'SI', name: 'Slovenia', region: 'alpine_central', capital: 'Ljubljana', palette: 'red_brick_historic' },
  // Northern & Nordic Europe
  { code: 'NO', name: 'Norway', region: 'northern_nordic', capital: 'Oslo', palette: 'modernist_concrete' },
  { code: 'SE', name: 'Sweden', region: 'northern_nordic', capital: 'Stockholm', palette: 'red_brick_historic' },
  { code: 'FI', name: 'Finland', region: 'northern_nordic', capital: 'Helsinki', palette: 'modernist_concrete' },
  { code: 'DK', name: 'Denmark', region: 'northern_nordic', capital: 'Copenhagen', palette: 'red_brick_historic' },
  { code: 'IS', name: 'Iceland', region: 'northern_nordic', capital: 'Reykjavik', palette: 'modernist_concrete' },
  // Eastern & Balkan Europe
  { code: 'PL', name: 'Poland', region: 'eastern_balkan', capital: 'Warsaw', palette: 'red_brick_historic' },
  { code: 'CZ', name: 'Czechia', region: 'eastern_balkan', capital: 'Prague', palette: 'limestone_terracotta' },
  { code: 'SK', name: 'Slovakia', region: 'eastern_balkan', capital: 'Bratislava', palette: 'modernist_concrete' },
  { code: 'HU', name: 'Hungary', region: 'eastern_balkan', capital: 'Budapest', palette: 'limestone_terracotta' },
  { code: 'RO', name: 'Romania', region: 'eastern_balkan', capital: 'Bucharest', palette: 'modernist_concrete' },
  { code: 'BG', name: 'Bulgaria', region: 'eastern_balkan', capital: 'Sofia', palette: 'modernist_concrete' },
  { code: 'RS', name: 'Serbia', region: 'eastern_balkan', capital: 'Belgrade', palette: 'modernist_concrete' },
  { code: 'BA', name: 'Bosnia & Herzegovina', region: 'eastern_balkan', capital: 'Sarajevo', palette: 'limestone_terracotta' },
  { code: 'MK', name: 'North Macedonia', region: 'eastern_balkan', capital: 'Skopje', palette: 'modernist_concrete' },
  { code: 'MD', name: 'Moldova', region: 'eastern_balkan', capital: 'Chișinău', palette: 'modernist_concrete' },
  { code: 'UA', name: 'Ukraine', region: 'eastern_balkan', capital: 'Kyiv', palette: 'modernist_concrete' },
  { code: 'BY', name: 'Belarus', region: 'eastern_balkan', capital: 'Minsk', palette: 'modernist_concrete' },
  { code: 'EE', name: 'Estonia', region: 'eastern_balkan', capital: 'Tallinn', palette: 'red_brick_historic' },
  { code: 'LV', name: 'Latvia', region: 'eastern_balkan', capital: 'Riga', palette: 'red_brick_historic' },
  { code: 'LT', name: 'Lithuania', region: 'eastern_balkan', capital: 'Vilnius', palette: 'red_brick_historic' },
  { code: 'RU', name: 'Russia (European)', region: 'eastern_balkan', capital: 'Moscow', palette: 'modernist_concrete' },
  { code: 'XK', name: 'Kosovo', region: 'eastern_balkan', capital: 'Pristina', palette: 'modernist_concrete' },
  { code: 'TR', name: 'Turkey (European)', region: 'mediterranean', capital: 'Istanbul', palette: 'limestone_terracotta' },
];

const COUNTRY_BY_CODE = new Map<string, EuropeCountryMeta>(
  EUROPE_COUNTRIES.map((c) => [c.code, c]),
);

export function getEuropeCountryMeta(code: string): EuropeCountryMeta | undefined {
  return COUNTRY_BY_CODE.get(code.toUpperCase());
}

export function getEuropeRegionPalette(region: EuropeSubRegion): CityPaletteId {
  switch (region) {
    case 'western_atlantic': return 'red_brick_historic';
    case 'mediterranean': return 'limestone_terracotta';
    case 'alpine_central': return 'red_brick_historic';
    case 'northern_nordic': return 'modernist_concrete';
    case 'eastern_balkan': return 'modernist_concrete';
  }
}

/** Iconic & regional European airports appended into ALL_AIRPORTS (AIRPORTS remains exactly 100) */
export const EUROPE_REGIONAL_AIRPORTS: AirportRecord[] = [
  { icao: 'LOWI', iata: 'INN', name: 'Innsbruck Airport', city: 'Innsbruck', country: 'Austria', region: 'Europe', lat: 47.2602, lon: 11.344, elevationFt: 1906, runwayCount: 1, primaryRunwayHeading: 260, runwayLengthM: 2000, biome: 'alpine' },
  { icao: 'LPMA', iata: 'FNC', name: 'Madeira Cristiano Ronaldo Airport', city: 'Funchal', country: 'Portugal', region: 'Europe', lat: 32.6979, lon: -16.7745, elevationFt: 192, runwayCount: 1, primaryRunwayHeading: 50, runwayLengthM: 2781, biome: 'island' },
  { icao: 'BIKF', iata: 'KEF', name: 'Keflavík Intl', city: 'Reykjavik', country: 'Iceland', region: 'Europe', lat: 63.985, lon: -22.6056, elevationFt: 171, runwayCount: 2, primaryRunwayHeading: 100, runwayLengthM: 3065, biome: 'coastal' },
  { icao: 'LFMN', iata: 'NCE', name: 'Nice Côte d’Azur', city: 'Nice', country: 'France', region: 'Europe', lat: 43.6584, lon: 7.2159, elevationFt: 12, runwayCount: 2, primaryRunwayHeading: 40, runwayLengthM: 2960, biome: 'coastal' },
  { icao: 'EDDB', iata: 'BER', name: 'Berlin Brandenburg', city: 'Berlin', country: 'Germany', region: 'Europe', lat: 52.3667, lon: 13.5033, elevationFt: 157, runwayCount: 2, primaryRunwayHeading: 250, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'EDDH', iata: 'HAM', name: 'Hamburg Airport', city: 'Hamburg', country: 'Germany', region: 'Europe', lat: 53.6304, lon: 9.9882, elevationFt: 53, runwayCount: 2, primaryRunwayHeading: 230, runwayLengthM: 3666, biome: 'coastal' },
  { icao: 'LKPR', iata: 'PRG', name: 'Václav Havel Airport Prague', city: 'Prague', country: 'Czechia', region: 'Europe', lat: 50.1008, lon: 14.26, elevationFt: 1247, runwayCount: 2, primaryRunwayHeading: 240, runwayLengthM: 3715, biome: 'temperate' },
  { icao: 'EPWA', iata: 'WAW', name: 'Warsaw Chopin Airport', city: 'Warsaw', country: 'Poland', region: 'Europe', lat: 52.1657, lon: 20.9671, elevationFt: 362, runwayCount: 2, primaryRunwayHeading: 330, runwayLengthM: 3690, biome: 'temperate' },
  { icao: 'LHBP', iata: 'BUD', name: 'Budapest Ferenc Liszt Intl', city: 'Budapest', country: 'Hungary', region: 'Europe', lat: 47.4369, lon: 19.2556, elevationFt: 495, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 3707, biome: 'temperate' },
  { icao: 'LROP', iata: 'OTP', name: 'Bucharest Henri Coandă Intl', city: 'Bucharest', country: 'Romania', region: 'Europe', lat: 44.5711, lon: 26.085, elevationFt: 314, runwayCount: 2, primaryRunwayHeading: 80, runwayLengthM: 3500, biome: 'temperate' },
  { icao: 'LBSF', iata: 'SOF', name: 'Sofia Airport', city: 'Sofia', country: 'Bulgaria', region: 'Europe', lat: 42.6952, lon: 23.4062, elevationFt: 1742, runwayCount: 1, primaryRunwayHeading: 90, runwayLengthM: 3600, biome: 'alpine' },
  { icao: 'LYBE', iata: 'BEG', name: 'Belgrade Nikola Tesla', city: 'Belgrade', country: 'Serbia', region: 'Europe', lat: 44.8184, lon: 20.3091, elevationFt: 335, runwayCount: 1, primaryRunwayHeading: 120, runwayLengthM: 3400, biome: 'temperate' },
  { icao: 'LDZA', iata: 'ZAG', name: 'Zagreb Franjo Tuđman', city: 'Zagreb', country: 'Croatia', region: 'Europe', lat: 45.7429, lon: 16.0688, elevationFt: 353, runwayCount: 1, primaryRunwayHeading: 50, runwayLengthM: 3252, biome: 'temperate' },
  { icao: 'LJLJ', iata: 'LJU', name: 'Ljubljana Jože Pučnik', city: 'Ljubljana', country: 'Slovenia', region: 'Europe', lat: 46.2237, lon: 14.4576, elevationFt: 1273, runwayCount: 1, primaryRunwayHeading: 300, runwayLengthM: 3300, biome: 'alpine' },
  { icao: 'LZIB', iata: 'BTS', name: 'Bratislava Airport', city: 'Bratislava', country: 'Slovakia', region: 'Europe', lat: 48.1702, lon: 17.2127, elevationFt: 436, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 3190, biome: 'temperate' },
  { icao: 'EETN', iata: 'TLL', name: 'Tallinn Airport', city: 'Tallinn', country: 'Estonia', region: 'Europe', lat: 59.4133, lon: 24.8328, elevationFt: 131, runwayCount: 1, primaryRunwayHeading: 80, runwayLengthM: 3480, biome: 'coastal' },
  { icao: 'EVRA', iata: 'RIX', name: 'Riga Intl', city: 'Riga', country: 'Latvia', region: 'Europe', lat: 56.9236, lon: 23.9711, elevationFt: 36, runwayCount: 1, primaryRunwayHeading: 180, runwayLengthM: 3200, biome: 'coastal' },
  { icao: 'EYVI', iata: 'VNO', name: 'Vilnius Intl', city: 'Vilnius', country: 'Lithuania', region: 'Europe', lat: 54.6341, lon: 25.2858, elevationFt: 646, runwayCount: 1, primaryRunwayHeading: 10, runwayLengthM: 2515, biome: 'temperate' },
  { icao: 'LMML', iata: 'MLA', name: 'Malta Intl', city: 'Valletta', country: 'Malta', region: 'Europe', lat: 35.8575, lon: 14.4775, elevationFt: 300, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 3544, biome: 'island' },
  { icao: 'LCLK', iata: 'LCA', name: 'Larnaca Intl', city: 'Nicosia', country: 'Cyprus', region: 'Europe', lat: 34.8751, lon: 33.6249, elevationFt: 8, runwayCount: 1, primaryRunwayHeading: 220, runwayLengthM: 2994, biome: 'island' },
  { icao: 'EGPH', iata: 'EDI', name: 'Edinburgh Airport', city: 'Edinburgh', country: 'UK', region: 'Europe', lat: 55.95, lon: -3.3725, elevationFt: 135, runwayCount: 1, primaryRunwayHeading: 240, runwayLengthM: 2556, biome: 'coastal' },
  { icao: 'LIPZ', iata: 'VCE', name: 'Venice Marco Polo', city: 'Venice', country: 'Italy', region: 'Europe', lat: 45.5053, lon: 12.3519, elevationFt: 7, runwayCount: 1, primaryRunwayHeading: 40, runwayLengthM: 3300, biome: 'coastal' },
  { icao: 'LIRN', iata: 'NAP', name: 'Naples Intl', city: 'Naples', country: 'Italy', region: 'Europe', lat: 40.886, lon: 14.2908, elevationFt: 294, runwayCount: 1, primaryRunwayHeading: 240, runwayLengthM: 2628, biome: 'coastal' },
  { icao: 'LPPR', iata: 'OPO', name: 'Porto Francisco Sá Carneiro', city: 'Porto', country: 'Portugal', region: 'Europe', lat: 41.2481, lon: -8.6814, elevationFt: 228, runwayCount: 1, primaryRunwayHeading: 170, runwayLengthM: 3480, biome: 'coastal' },
  { icao: 'LEZL', iata: 'SVQ', name: 'Seville Airport', city: 'Seville', country: 'Spain', region: 'Europe', lat: 37.418, lon: -5.8931, elevationFt: 112, runwayCount: 1, primaryRunwayHeading: 90, runwayLengthM: 3360, biome: 'temperate' },
  { icao: 'LFLL', iata: 'LYS', name: 'Lyon–Saint-Exupéry', city: 'Lyon', country: 'France', region: 'Europe', lat: 45.7256, lon: 5.0811, elevationFt: 821, runwayCount: 2, primaryRunwayHeading: 350, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'LFML', iata: 'MRS', name: 'Marseille Provence', city: 'Marseille', country: 'France', region: 'Europe', lat: 43.4393, lon: 5.2214, elevationFt: 70, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 3500, biome: 'coastal' },
  { icao: 'ENBR', iata: 'BGO', name: 'Bergen Airport Flesland', city: 'Bergen', country: 'Norway', region: 'Europe', lat: 60.2934, lon: 5.2181, elevationFt: 165, runwayCount: 1, primaryRunwayHeading: 170, runwayLengthM: 2990, biome: 'alpine' },
  { icao: 'LGSR', iata: 'JTR', name: 'Santorini (Thira) Intl', city: 'Santorini', country: 'Greece', region: 'Europe', lat: 36.3992, lon: 25.4793, elevationFt: 127, runwayCount: 1, primaryRunwayHeading: 160, runwayLengthM: 2125, biome: 'island' },
  { icao: 'UUEE', iata: 'SVO', name: 'Moscow Sheremetyevo', city: 'Moscow', country: 'Russia', region: 'Europe', lat: 55.9726, lon: 37.4146, elevationFt: 622, runwayCount: 3, primaryRunwayHeading: 240, runwayLengthM: 3700, biome: 'temperate' },
  { icao: 'UKBB', iata: 'KBP', name: 'Kyiv Boryspil Intl', city: 'Kyiv', country: 'Ukraine', region: 'Europe', lat: 50.345, lon: 30.8947, elevationFt: 427, runwayCount: 2, primaryRunwayHeading: 360, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'LDDU', iata: 'DBV', name: 'Dubrovnik Airport', city: 'Dubrovnik', country: 'Croatia', region: 'Europe', lat: 42.5614, lon: 18.2682, elevationFt: 527, runwayCount: 1, primaryRunwayHeading: 120, runwayLengthM: 3300, biome: 'coastal' },
];

type EuSeed = [
  name: string,
  code: string,
  lat: number,
  lon: number,
  pop: number,
  elevFt: number,
  icao: string,
  highlight?: string,
];

const EU_SEEDS: EuSeed[] = [
  // United Kingdom (10)
  ['London', 'UK', 51.5074, -0.1278, 8982000, 36, 'EGLL', 'Big Ben, The Shard & Tower Bridge'],
  ['Manchester', 'UK', 53.4808, -2.2426, 553230, 125, 'EGCC', 'Industrial canal & brick skyline'],
  ['Birmingham', 'UK', 52.4862, -1.8904, 1144900, 459, 'EGCC', 'Heart of England hub'],
  ['Edinburgh', 'UK', 55.9533, -3.1883, 524930, 154, 'EGPH', 'Castle Rock & Firth of Forth'],
  ['Glasgow', 'UK', 55.8642, -4.2518, 635640, 131, 'EGPH', 'River Clyde maritime port'],
  ['Liverpool', 'UK', 53.4084, -2.9916, 498042, 72, 'EGCC', 'Mersey Estuary docks'],
  ['Bristol', 'UK', 51.4545, -2.5879, 467099, 62, 'EGLL', 'Avon Gorge suspension bridge'],
  ['Belfast', 'UK', 54.5973, -5.9301, 345418, 20, 'EIDW', 'Belfast Lough shipyard'],
  ['Cardiff', 'UK', 51.4816, -3.1791, 362310, 36, 'EGLL', 'Cardiff Bay waterfront'],
  ['Dover', 'UK', 51.1279, 1.3134, 34000, 26, 'EGKK', 'White Cliffs of Dover'],

  // Ireland (3)
  ['Dublin', 'IE', 53.3498, -6.2603, 592713, 66, 'EIDW', 'River Liffey Georgian quays'],
  ['Cork', 'IE', 51.8985, -8.4756, 222526, 30, 'EIDW', 'Deep Atlantic harbor'],
  ['Galway', 'IE', 53.2707, -9.0568, 83456, 23, 'EIDW', 'Wild Atlantic Way bay'],

  // France (12)
  ['Paris', 'FR', 48.8566, 2.3522, 2161000, 115, 'LFPG', 'Eiffel Tower & Arc de Triomphe'],
  ['Lyon', 'FR', 45.764, 4.8357, 522250, 571, 'LFLL', 'Rhône & Saône confluence'],
  ['Marseille', 'FR', 43.2965, 5.3698, 873076, 39, 'LFML', 'Mediterranean Old Port'],
  ['Nice', 'FR', 43.7102, 7.262, 342669, 33, 'LFMN', 'Promenade des Anglais'],
  ['Toulouse', 'FR', 43.6047, 1.4442, 498003, 479, 'LFML', 'Pink terracotta aerospace hub'],
  ['Bordeaux', 'FR', 44.8378, -0.5792, 260958, 20, 'LFPG', 'Garonne vineyard riverfront'],
  ['Strasbourg', 'FR', 48.5734, 7.7521, 290576, 466, 'EDDF', 'Rhine Gothic cathedral city'],
  ['Nantes', 'FR', 47.2184, -1.5536, 320732, 66, 'LFPG', 'Loire Atlantic estuary'],
  ['Lille', 'FR', 50.6292, 3.0573, 236234, 69, 'EBBR', 'Flemish red-brick crossroads'],
  ['Montpellier', 'FR', 43.6108, 3.8767, 299096, 89, 'LFML', 'Languedoc coastal plain'],
  ['Chamonix', 'FR', 45.9237, 6.8694, 8644, 3396, 'LSGG', 'Mont Blanc alpine valley'],
  ['Etretat', 'FR', 49.7069, 0.206, 1215, 33, 'LFPG', 'Normandy chalk cliff arches'],

  // Benelux (7)
  ['Amsterdam', 'NL', 52.3676, 4.9041, 872680, -7, 'EHAM', 'Concentric canal ring'],
  ['Rotterdam', 'NL', 51.9244, 4.4777, 651446, 0, 'EHAM', 'Europe’s largest seaport'],
  ['The Hague', 'NL', 52.0705, 4.3007, 548320, 3, 'EHAM', 'North Sea coastal seat'],
  ['Utrecht', 'NL', 52.0907, 5.1214, 361924, 16, 'EHAM', 'Medieval Dom Tower'],
  ['Brussels', 'BE', 50.8503, 4.3517, 1218255, 66, 'EBBR', 'Grand Place & EU Quarter'],
  ['Antwerp', 'BE', 51.2194, 4.4025, 530630, 23, 'EBBR', 'Scheldt port & Gothic spire'],
  ['Luxembourg City', 'LU', 49.6116, 6.1319, 128494, 997, 'EBBR', 'Cliffside fortress viaducts'],

  // Germany (12)
  ['Berlin', 'DE', 52.52, 13.405, 3669491, 112, 'EDDB', 'Brandenburg Gate & Fernsehturm'],
  ['Munich', 'DE', 48.1351, 11.582, 1488202, 1706, 'EDDM', 'Bavarian Alpine gateway'],
  ['Frankfurt', 'DE', 50.1109, 8.6821, 764104, 367, 'EDDF', 'Main River financial towers'],
  ['Hamburg', 'DE', 53.5511, 9.9937, 1852478, 20, 'EDDH', 'Elbe estuary brick warehouses'],
  ['Cologne', 'DE', 50.9375, 6.9603, 1083498, 174, 'EDDF', 'Rhine Cathedral spires'],
  ['Stuttgart', 'DE', 48.7758, 9.1829, 630305, 804, 'EDDF', 'Neckar valley hills'],
  ['Dusseldorf', 'DE', 51.2277, 6.7735, 620523, 125, 'EDDF', 'Rhine riverside towers'],
  ['Leipzig', 'DE', 51.3397, 12.3731, 597493, 371, 'EDDB', 'Saxony plain historic center'],
  ['Dresden', 'DE', 51.0504, 13.7373, 556227, 371, 'LKPR', 'Baroque Elbe skyline'],
  ['Nuremberg', 'DE', 49.4521, 11.0767, 515543, 1014, 'EDDM', 'Franconian red-tile old town'],
  ['Bremen', 'DE', 53.0793, 8.8017, 566573, 39, 'EDDH', 'Weser Hanseatic port'],
  ['Garmisch-Partenkirchen', 'DE', 47.4917, 11.0955, 27194, 2323, 'LOWI', 'Zugspitze Alpine base'],

  // Switzerland & Liechtenstein (6)
  ['Zurich', 'CH', 47.3769, 8.5417, 421878, 1339, 'LSZH', 'Lake Zurich & Limmat old town'],
  ['Geneva', 'CH', 46.2044, 6.1432, 203856, 1230, 'LSGG', 'Lake Geneva & Jet d’Eau'],
  ['Bern', 'CH', 46.948, 7.4474, 134794, 1772, 'LSZH', 'Aare bend sandstone capital'],
  ['Basel', 'CH', 47.5596, 7.5886, 173863, 853, 'LSZH', 'Rhine tri-border city'],
  ['Zermatt', 'CH', 46.0207, 7.7491, 5800, 5276, 'LSGG', 'Matterhorn Peak silhouette'],
  ['Vaduz', 'LI', 47.141, 9.5209, 5771, 1493, 'LSZH', 'Rhine valley alpine microstate'],

  // Austria & Slovenia (6)
  ['Vienna', 'AT', 48.2082, 16.3738, 1920949, 561, 'LOWW', 'Imperial Danube Ringstraße'],
  ['Graz', 'AT', 47.0707, 15.4395, 291134, 1158, 'LOWW', 'Red-roofed Styrian basin'],
  ['Salzburg', 'AT', 47.8095, 13.055, 155416, 1391, 'LOWI', 'Hohensalzburg cliff fortress'],
  ['Innsbruck', 'AT', 47.2692, 11.4041, 131989, 1883, 'LOWI', 'Nordkette valley approach'],
  ['Hallstatt', 'AT', 47.5622, 13.6493, 780, 1677, 'LOWI', 'Emerald lakefront chalet village'],
  ['Ljubljana', 'SI', 46.0569, 14.5058, 295504, 968, 'LJLJ', 'Julian Alps castle river town'],
  ['Bled', 'SI', 46.3683, 14.1146, 8189, 1654, 'LJLJ', 'Glacial lake island spire'],

  // Spain & Andorra (10)
  ['Madrid', 'ES', 40.4168, -3.7038, 3223334, 2188, 'LEMD', 'Iberian high plateau capital'],
  ['Barcelona', 'ES', 41.3874, 2.1686, 1620343, 39, 'LEBL', 'Sagrada Família spires'],
  ['Valencia', 'ES', 39.4699, -0.3763, 791413, 49, 'LEBL', 'Mediterranean citrus coast'],
  ['Seville', 'ES', 37.3891, -5.9845, 684234, 23, 'LEZL', 'Guadalquivir ochre historic core'],
  ['Bilbao', 'ES', 43.263, -2.935, 346405, 62, 'LEMD', 'Cantabrian coastal valley'],
  ['Malaga', 'ES', 36.7213, -4.4214, 578460, 36, 'LEZL', 'Costa del Sol harbor'],
  ['Zaragoza', 'ES', 41.6488, -0.8891, 675301, 653, 'LEMD', 'Ebro basin basilica'],
  ['Palma', 'ES', 39.5696, 2.6502, 419366, 43, 'LEPA', 'Balearic island bay'],
  ['Granada', 'ES', 37.1773, -3.5986, 232462, 2421, 'LEZL', 'Sierra Nevada foothills'],
  ['Andorra la Vella', 'AD', 42.5063, 1.5218, 22873, 3356, 'LEBL', 'High Pyrenees microstate'],

  // Portugal & Monaco (5)
  ['Lisbon', 'PT', 38.7223, -9.1393, 544851, 7, 'LPPT', 'Tagus estuary terracotta hills'],
  ['Porto', 'PT', 41.1579, -8.6291, 231962, 341, 'LPPR', 'Douro granite gorge bridges'],
  ['Faro', 'PT', 37.0194, -7.9322, 67650, 33, 'LPPT', 'Algarve barrier lagoons'],
  ['Funchal', 'PT', 32.6669, -16.9241, 105795, 164, 'LPMA', 'Madeira volcanic cliff bay'],
  ['Monaco', 'MC', 43.7384, 7.4246, 39150, 125, 'LFMN', 'Riviera harbor cliffside'],

  // Italy, Vatican City, San Marino & Malta (13)
  ['Rome', 'IT', 41.9028, 12.4964, 2872800, 69, 'LIRF', 'Colosseum & St. Peter’s Dome'],
  ['Milan', 'IT', 45.4642, 9.19, 1396059, 400, 'LIMC', 'Lombardy Alps plain'],
  ['Naples', 'IT', 40.8518, 14.2681, 967069, 56, 'LIRN', 'Mount Vesuvius bay'],
  ['Venice', 'IT', 45.4408, 12.3155, 258685, 3, 'LIPZ', 'Adriatic lagoon canal city'],
  ['Florence', 'IT', 43.7696, 11.2558, 382258, 164, 'LIRF', 'Tuscan Duomo terracotta bowl'],
  ['Turin', 'IT', 45.0703, 7.6869, 870952, 784, 'LIMC', 'Western Alps Piedmont edge'],
  ['Bologna', 'IT', 44.4949, 11.3426, 394463, 177, 'LIPZ', 'Emilian ochre porticoes'],
  ['Palermo', 'IT', 38.1157, 13.3615, 657960, 46, 'LIRN', 'Sicily coastal amphitheater'],
  ['Catania', 'IT', 37.5079, 15.083, 311584, 23, 'LIRN', 'Mount Etna volcanic coast'],
  ['Genoa', 'IT', 44.4056, 8.9463, 580097, 66, 'LIMC', 'Ligurian cliffside port'],
  ['Vatican City', 'VA', 41.9029, 12.4534, 825, 115, 'LIRF', 'St. Peter’s Basilica enclave'],
  ['San Marino', 'SM', 43.9424, 12.4578, 4040, 2215, 'LIPZ', 'Mount Titano ridge fortress'],
  ['Valletta', 'MT', 35.8989, 14.5146, 6444, 184, 'LMML', 'Golden limestone Grand Harbour'],

  // Greece & Cyprus (6)
  ['Athens', 'GR', 37.9838, 23.7275, 664046, 230, 'LGAV', 'Acropolis ridge & Parthenon'],
  ['Thessaloniki', 'GR', 40.6401, 22.9444, 325182, 10, 'LGAV', 'Thermaic Gulf White Tower'],
  ['Heraklion', 'GR', 35.3387, 25.1442, 173993, 66, 'LGSR', 'Crete Minoan coastal port'],
  ['Santorini', 'GR', 36.4166, 25.4324, 15550, 820, 'LGSR', 'Aegean volcanic caldera cliffs'],
  ['Nicosia', 'CY', 35.1856, 33.3823, 276410, 722, 'LCLK', 'Walled Mediterranean capital'],
  ['Limassol', 'CY', 34.6786, 33.0413, 183658, 16, 'LCLK', 'Southern Cyprus coastal bay'],

  // Nordic Europe (12)
  ['Oslo', 'NO', 59.9139, 10.7522, 697010, 75, 'ENGM', 'Oslofjord wooded hills'],
  ['Bergen', 'NO', 60.3913, 5.3221, 285911, 66, 'ENBR', 'Seven-mountain fjord port'],
  ['Tromso', 'NO', 69.6492, 18.9553, 77544, 20, 'ENBR', 'Arctic fjord gateway'],
  ['Reine', 'NO', 67.9324, 13.0887, 314, 16, 'ENBR', 'Lofoten granite peak village'],
  ['Stockholm', 'SE', 59.3293, 18.0686, 975551, 92, 'ESSA', '14-island Baltic archipelago'],
  ['Gothenburg', 'SE', 57.7089, 11.9746, 587549, 39, 'EKCH', 'Kattegat coastal canals'],
  ['Malmo', 'SE', 55.605, 13.0038, 351749, 39, 'EKCH', 'Øresund bridge crossing'],
  ['Helsinki', 'FI', 60.1699, 24.9384, 658864, 56, 'EFHK', 'Gulf of Finland pine islands'],
  ['Tampere', 'FI', 61.4978, 23.761, 244223, 312, 'EFHK', 'Finnish lake district isthmus'],
  ['Copenhagen', 'DK', 55.6761, 12.5683, 644431, 46, 'EKCH', 'Harbor spires & Nyhavn'],
  ['Aarhus', 'DK', 56.1629, 10.2039, 285273, 13, 'EKCH', 'Jutland bay brick city'],
  ['Reykjavik', 'IS', 64.1466, -21.9426, 135688, 46, 'BIKF', 'Basalt North Atlantic capital'],

  // Eastern & Balkan Europe (25)
  ['Warsaw', 'PL', 52.2297, 21.0122, 1793579, 361, 'EPWA', 'Vistula river plain capital'],
  ['Krakow', 'PL', 50.0647, 19.945, 779966, 719, 'EPWA', 'Wawel Castle medieval square'],
  ['Gdansk', 'PL', 54.352, 18.6466, 470805, 23, 'EPWA', 'Baltic Hanseatic crane port'],
  ['Wroclaw', 'PL', 51.1079, 17.0385, 641928, 387, 'LKPR', 'Oder river island bridges'],
  ['Prague', 'CZ', 50.0755, 14.4378, 1335084, 771, 'LKPR', 'Charles Bridge & Castle spires'],
  ['Brno', 'CZ', 49.1951, 16.6068, 382405, 778, 'LOWW', 'Moravian hill citadel'],
  ['Bratislava', 'SK', 48.1486, 17.1077, 475503, 459, 'LZIB', 'Danube castle overlook'],
  ['Budapest', 'HU', 47.4979, 19.0402, 1752286, 335, 'LHBP', 'Danube Parliament & Buda hills'],
  ['Bucharest', 'RO', 44.4268, 26.1025, 1836000, 279, 'LROP', 'Wallachian plain boulevards'],
  ['Cluj-Napoca', 'RO', 46.7712, 23.6236, 324576, 1115, 'LROP', 'Transylvanian Carpathian basin'],
  ['Sofia', 'BG', 42.6977, 23.3219, 1242568, 1804, 'LBSF', 'Vitosha mountain backdrop'],
  ['Belgrade', 'RS', 44.7866, 20.4489, 1397939, 384, 'LYBE', 'Danube & Sava fortress ridge'],
  ['Zagreb', 'HR', 45.815, 15.9819, 767131, 400, 'LDZA', 'Medvednica red-roof capital'],
  ['Split', 'HR', 43.5081, 16.4402, 160577, 13, 'LDDU', 'Dalmatian turquoise harbor'],
  ['Dubrovnik', 'HR', 42.6507, 18.0944, 41562, 13, 'LDDU', 'Adriatic walled stone headland'],
  ['Sarajevo', 'BA', 43.8563, 18.4131, 275524, 1700, 'LDDU', 'Dinaric alpine valley'],
  ['Podgorica', 'ME', 42.4304, 19.2594, 185937, 144, 'LDDU', 'Moraca river karst basin'],
  ['Tirana', 'AL', 41.3275, 19.8187, 557422, 361, 'LDDU', 'Dajti mountain plain'],
  ['Skopje', 'MK', 41.9973, 21.428, 526502, 804, 'LBSF', 'Vardar river mountain basin'],
  ['Pristina', 'XK', 42.6629, 21.1655, 211129, 2139, 'LYBE', 'High Kosovo plateau'],
  ['Chișinău', 'MD', 47.0105, 28.8638, 639000, 279, 'LROP', 'Seven-hill Bessarabian city'],
  ['Kyiv', 'UA', 50.4501, 30.5234, 2962180, 587, 'UKBB', 'Dnipro golden-domed hills'],
  ['Lviv', 'UA', 49.8397, 24.0297, 717486, 971, 'EPWA', 'Historic Habsburg center'],
  ['Minsk', 'BY', 53.9045, 27.5615, 2009786, 728, 'EYVI', 'Broad Svislach avenues'],
  ['Tallinn', 'EE', 59.437, 24.7536, 438341, 30, 'EETN', 'Baltic medieval spire old town'],
  ['Riga', 'LV', 56.9496, 24.1052, 614618, 20, 'EVRA', 'Daugava Art Nouveau port'],
  ['Vilnius', 'LT', 54.6872, 25.2797, 592389, 367, 'EYVI', 'Baroque Neris valley'],
  ['Moscow', 'RU', 55.7558, 37.6173, 12655050, 512, 'UUEE', 'Kremlin & Moskva River rings'],
  ['Saint Petersburg', 'RU', 59.9311, 30.3609, 5384342, 10, 'EFHK', 'Neva delta imperial canals'],
  ['Istanbul', 'TR', 41.0082, 28.9784, 15840900, 131, 'LTFM', 'Bosphorus strait skyline'],
];

export const EUROPE_CITIES_CORE: RegionalCityRecord[] = EU_SEEDS.map(
  ([name, code, lat, lon, population, elevationFt, nearestIcao, highlight]) => {
    const meta = COUNTRY_BY_CODE.get(code)!;
    return {
      id: `EU-${code}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      country: 'EU',
      state: code,
      microRegion: meta.region,
      regionLabel: meta.name,
      lat,
      lon,
      population,
      elevationFt,
      nearestIcao,
      architecturalPalette: meta.palette,
      isSmallTown: population < 25000,
      highlight,
    };
  },
);

/** Hero architectural & landmark blueprints for iconic European cities */
const EUROPE_HERO_BLUEPRINTS: Record<string, CityBlueprint> = {
  Paris: {
    city: 'Paris',
    country: 'France',
    nearestIcao: 'LFPG',
    centerLatLon: [48.8566, 2.3522],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 18, widthM: 180, curveAmpM: 120, curveFreq: 0.001, offsetM: 40 },
    skylineDensity: 0.88,
    maxBuildingHeightM: 140,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_eiffel', name: 'Eiffel Tower', kind: 'eiffel_tower', relX: -140, relZ: 90, heightM: 324 },
      { id: 'eu_arc', name: 'Arc de Triomphe', kind: 'arc_triomphe', relX: 160, relZ: -110, heightM: 52 },
    ],
  },
  London: {
    city: 'London',
    country: 'UK',
    nearestIcao: 'EGLL',
    centerLatLon: [51.5074, -0.1278],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 8, widthM: 210, curveAmpM: 180, curveFreq: 0.0009, offsetM: 0 },
    skylineDensity: 0.9,
    maxBuildingHeightM: 290,
    architecturalPalette: 'red_brick_historic',
    landmarks: [
      { id: 'eu_bigben', name: 'Elizabeth Tower (Big Ben)', kind: 'big_ben', relX: -220, relZ: 80, heightM: 96 },
      { id: 'eu_shard', name: 'The Shard', kind: 'london_shard', relX: 160, relZ: -40, heightM: 306 },
      { id: 'eu_tbridge', name: 'Tower Bridge', kind: 'tower_bridge', relX: 340, relZ: 20, heightM: 65 },
    ],
  },
  Rome: {
    city: 'Rome',
    country: 'Italy',
    nearestIcao: 'LIRF',
    centerLatLon: [41.9028, 12.4964],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 14, widthM: 120, curveAmpM: 95, curveFreq: 0.0012, offsetM: -90 },
    skylineDensity: 0.78,
    maxBuildingHeightM: 76,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_colosseum', name: 'Colosseum', kind: 'colosseum', relX: 120, relZ: 40, heightM: 50 },
      { id: 'eu_stpeters', name: 'St. Peter’s Basilica', kind: 'st_peters', relX: -240, relZ: -80, heightM: 136 },
    ],
  },
  'Vatican City': {
    city: 'Vatican City',
    country: 'Vatican City',
    nearestIcao: 'LIRF',
    centerLatLon: [41.9029, 12.4534],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'radial_european',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.6,
    maxBuildingHeightM: 48,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_va_stpeters', name: 'St. Peter’s Basilica', kind: 'st_peters', relX: 0, relZ: 0, heightM: 136 },
    ],
  },
  Barcelona: {
    city: 'Barcelona',
    country: 'Spain',
    nearestIcao: 'LEBL',
    centerLatLon: [41.3874, 2.1686],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'coastal_bay',
    waterfront: { kind: 'coast', angleDeg: 28, widthM: 320, curveAmpM: 70, curveFreq: 0.0008, offsetM: 560 },
    skylineDensity: 0.84,
    maxBuildingHeightM: 118,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_sagrada', name: 'Sagrada Família', kind: 'sagrada_familia', relX: 0, relZ: -40, heightM: 172 },
    ],
  },
  Athens: {
    city: 'Athens',
    country: 'Greece',
    nearestIcao: 'LGAV',
    centerLatLon: [37.9838, 23.7275],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.72,
    maxBuildingHeightM: 64,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_acropolis', name: 'Acropolis & Parthenon', kind: 'acropolis_parthenon', relX: 0, relZ: 0, heightM: 92 },
    ],
  },
  Berlin: {
    city: 'Berlin',
    country: 'Germany',
    nearestIcao: 'EDDB',
    centerLatLon: [52.52, 13.405],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'radial_european',
    waterfront: { kind: 'river', angleDeg: 90, widthM: 90, curveAmpM: 70, curveFreq: 0.001, offsetM: -60 },
    skylineDensity: 0.82,
    maxBuildingHeightM: 135,
    architecturalPalette: 'modernist_concrete',
    landmarks: [
      { id: 'eu_brandenburg', name: 'Brandenburg Gate', kind: 'brandenburg_gate', relX: -140, relZ: 30, heightM: 34 },
      { id: 'eu_fernsehturm', name: 'Berlin TV Tower', kind: 'fernsehturm', relX: 160, relZ: -40, heightM: 320 },
    ],
  },
  Prague: {
    city: 'Prague',
    country: 'Czechia',
    nearestIcao: 'LKPR',
    centerLatLon: [50.0755, 14.4378],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'river_bisected',
    waterfront: { kind: 'river', angleDeg: 10, widthM: 150, curveAmpM: 110, curveFreq: 0.0011, offsetM: 0 },
    skylineDensity: 0.76,
    maxBuildingHeightM: 72,
    architecturalPalette: 'limestone_terracotta',
    landmarks: [
      { id: 'eu_charles', name: 'Charles Bridge & Towers', kind: 'charles_bridge', relX: 0, relZ: 0, heightM: 58 },
    ],
  },
  Zermatt: {
    city: 'Zermatt',
    country: 'Switzerland',
    nearestIcao: 'LSGG',
    centerLatLon: [46.0207, 7.7491],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType: 'sprawling_basin',
    waterfront: { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity: 0.36,
    maxBuildingHeightM: 28,
    architecturalPalette: 'red_brick_historic',
    landmarks: [
      { id: 'eu_matterhorn', name: 'Matterhorn Peak', kind: 'matterhorn_peak', relX: 180, relZ: -260, heightM: 420 },
      { id: 'eu_zermatt_spire', name: 'Village Church Spire', kind: 'eu_church_spire', relX: 0, relZ: 0, heightM: 46 },
    ],
  },
};

export function getEuropeCityBlueprint(name: string): CityBlueprint | undefined {
  return EUROPE_HERO_BLUEPRINTS[name];
}
