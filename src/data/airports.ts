import type { AirportRecord } from '../sim/airportsMath';
import { EUROPE_REGIONAL_AIRPORTS } from './europeCities';
import { ISRAEL_REGIONAL_AIRPORTS } from './israelCities';

/**
 * Curated embedded dataset of the world's top 100 major international airports.
 * Used for dynamic single-airport procedural staging, regional biome generation,
 * runway layouts, and the 2D equirectangular great-circle route planner.
 */
export const AIRPORTS: AirportRecord[] = [
  // --- North America (26) ---
  { icao: 'KSEA', iata: 'SEA', name: 'Seattle–Tacoma Intl', city: 'Seattle', country: 'USA', region: 'North America', lat: 47.449, lon: -122.3093, elevationFt: 433, runwayCount: 3, primaryRunwayHeading: 340, runwayLengthM: 3627, biome: 'coastal' },
  { icao: 'KATL', iata: 'ATL', name: 'Hartsfield–Jackson Atlanta Intl', city: 'Atlanta', country: 'USA', region: 'North America', lat: 33.6367, lon: -84.4281, elevationFt: 1026, runwayCount: 3, primaryRunwayHeading: 270, runwayLengthM: 3776, biome: 'urban' },
  { icao: 'KDFW', iata: 'DFW', name: 'Dallas/Fort Worth Intl', city: 'Dallas', country: 'USA', region: 'North America', lat: 32.8968, lon: -97.038, elevationFt: 607, runwayCount: 3, primaryRunwayHeading: 180, runwayLengthM: 4085, biome: 'urban' },
  { icao: 'KDEN', iata: 'DEN', name: 'Denver Intl', city: 'Denver', country: 'USA', region: 'North America', lat: 39.8561, lon: -104.6737, elevationFt: 5431, runwayCount: 3, primaryRunwayHeading: 340, runwayLengthM: 4877, biome: 'alpine' },
  { icao: 'KORD', iata: 'ORD', name: "O'Hare Intl", city: 'Chicago', country: 'USA', region: 'North America', lat: 41.9742, lon: -87.9073, elevationFt: 672, runwayCount: 3, primaryRunwayHeading: 280, runwayLengthM: 3962, biome: 'urban' },
  { icao: 'KLAX', iata: 'LAX', name: 'Los Angeles Intl', city: 'Los Angeles', country: 'USA', region: 'North America', lat: 33.9416, lon: -118.4085, elevationFt: 125, runwayCount: 2, primaryRunwayHeading: 250, runwayLengthM: 3685, biome: 'coastal' },
  { icao: 'KJFK', iata: 'JFK', name: 'John F. Kennedy Intl', city: 'New York', country: 'USA', region: 'North America', lat: 40.6413, lon: -73.7781, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 4423, biome: 'coastal' },
  { icao: 'KMCO', iata: 'MCO', name: 'Orlando Intl', city: 'Orlando', country: 'USA', region: 'North America', lat: 28.4312, lon: -81.3081, elevationFt: 96, runwayCount: 2, primaryRunwayHeading: 360, runwayLengthM: 3659, biome: 'tropical' },
  { icao: 'KMIA', iata: 'MIA', name: 'Miami Intl', city: 'Miami', country: 'USA', region: 'North America', lat: 25.7959, lon: -80.287, elevationFt: 8, runwayCount: 2, primaryRunwayHeading: 90, runwayLengthM: 3962, biome: 'tropical' },
  { icao: 'KLAS', iata: 'LAS', name: 'Harry Reid Intl', city: 'Las Vegas', country: 'USA', region: 'North America', lat: 36.084, lon: -115.1537, elevationFt: 2181, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 4424, biome: 'desert' },
  { icao: 'KSFO', iata: 'SFO', name: 'San Francisco Intl', city: 'San Francisco', country: 'USA', region: 'North America', lat: 37.6213, lon: -122.379, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 280, runwayLengthM: 3618, biome: 'coastal' },
  { icao: 'KCLT', iata: 'CLT', name: 'Charlotte Douglas Intl', city: 'Charlotte', country: 'USA', region: 'North America', lat: 35.214, lon: -80.9431, elevationFt: 748, runwayCount: 2, primaryRunwayHeading: 360, runwayLengthM: 3048, biome: 'temperate' },
  { icao: 'KPHX', iata: 'PHX', name: 'Phoenix Sky Harbor Intl', city: 'Phoenix', country: 'USA', region: 'North America', lat: 33.4342, lon: -112.0116, elevationFt: 1135, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 3502, biome: 'desert' },
  { icao: 'KEWR', iata: 'EWR', name: 'Newark Liberty Intl', city: 'Newark', country: 'USA', region: 'North America', lat: 40.6895, lon: -74.1745, elevationFt: 18, runwayCount: 2, primaryRunwayHeading: 220, runwayLengthM: 3353, biome: 'urban' },
  { icao: 'KIAH', iata: 'IAH', name: 'George Bush Intercontinental', city: 'Houston', country: 'USA', region: 'North America', lat: 29.9902, lon: -95.3368, elevationFt: 97, runwayCount: 3, primaryRunwayHeading: 270, runwayLengthM: 3658, biome: 'urban' },
  { icao: 'KBOS', iata: 'BOS', name: 'Boston Logan Intl', city: 'Boston', country: 'USA', region: 'North America', lat: 42.3656, lon: -71.0096, elevationFt: 20, runwayCount: 2, primaryRunwayHeading: 330, runwayLengthM: 3073, biome: 'coastal' },
  { icao: 'KMSP', iata: 'MSP', name: 'Minneapolis–Saint Paul Intl', city: 'Minneapolis', country: 'USA', region: 'North America', lat: 44.8848, lon: -93.2223, elevationFt: 841, runwayCount: 2, primaryRunwayHeading: 300, runwayLengthM: 3355, biome: 'temperate' },
  { icao: 'KFLL', iata: 'FLL', name: 'Fort Lauderdale–Hollywood Intl', city: 'Fort Lauderdale', country: 'USA', region: 'North America', lat: 26.0726, lon: -80.1527, elevationFt: 9, runwayCount: 2, primaryRunwayHeading: 100, runwayLengthM: 2743, biome: 'tropical' },
  { icao: 'KDTW', iata: 'DTW', name: 'Detroit Metropolitan', city: 'Detroit', country: 'USA', region: 'North America', lat: 42.2162, lon: -83.3554, elevationFt: 645, runwayCount: 2, primaryRunwayHeading: 220, runwayLengthM: 3658, biome: 'temperate' },
  { icao: 'KPHL', iata: 'PHL', name: 'Philadelphia Intl', city: 'Philadelphia', country: 'USA', region: 'North America', lat: 39.8744, lon: -75.2424, elevationFt: 36, runwayCount: 2, primaryRunwayHeading: 270, runwayLengthM: 3658, biome: 'urban' },
  { icao: 'KSLC', iata: 'SLC', name: 'Salt Lake City Intl', city: 'Salt Lake City', country: 'USA', region: 'North America', lat: 40.7899, lon: -111.9791, elevationFt: 4227, runwayCount: 2, primaryRunwayHeading: 340, runwayLengthM: 3658, biome: 'alpine' },
  { icao: 'PHNL', iata: 'HNL', name: 'Daniel K. Inouye Intl', city: 'Honolulu', country: 'USA', region: 'North America', lat: 21.3187, lon: -157.9225, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 80, runwayLengthM: 3752, biome: 'island' },
  { icao: 'CYYZ', iata: 'YYZ', name: 'Toronto Pearson Intl', city: 'Toronto', country: 'Canada', region: 'North America', lat: 43.6777, lon: -79.6248, elevationFt: 569, runwayCount: 3, primaryRunwayHeading: 230, runwayLengthM: 3389, biome: 'temperate' },
  { icao: 'CYVR', iata: 'YVR', name: 'Vancouver Intl', city: 'Vancouver', country: 'Canada', region: 'North America', lat: 49.1967, lon: -123.1815, elevationFt: 14, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 3505, biome: 'coastal' },
  { icao: 'CYUL', iata: 'YUL', name: 'Montréal–Trudeau Intl', city: 'Montreal', country: 'Canada', region: 'North America', lat: 45.4706, lon: -73.7408, elevationFt: 118, runwayCount: 2, primaryRunwayHeading: 240, runwayLengthM: 3353, biome: 'temperate' },
  { icao: 'KSAN', iata: 'SAN', name: 'San Diego Intl', city: 'San Diego', country: 'USA', region: 'North America', lat: 32.7338, lon: -117.1933, elevationFt: 17, runwayCount: 1, primaryRunwayHeading: 270, runwayLengthM: 2865, biome: 'coastal' },

  // --- Europe (24) ---
  { icao: 'EGLL', iata: 'LHR', name: 'London Heathrow', city: 'London', country: 'UK', region: 'Europe', lat: 51.47, lon: -0.4543, elevationFt: 83, runwayCount: 2, primaryRunwayHeading: 270, runwayLengthM: 3902, biome: 'temperate' },
  { icao: 'LFPG', iata: 'CDG', name: 'Paris Charles de Gaulle', city: 'Paris', country: 'France', region: 'Europe', lat: 49.0097, lon: 2.5479, elevationFt: 392, runwayCount: 3, primaryRunwayHeading: 260, runwayLengthM: 4200, biome: 'urban' },
  { icao: 'EHAM', iata: 'AMS', name: 'Amsterdam Schiphol', city: 'Amsterdam', country: 'Netherlands', region: 'Europe', lat: 52.3105, lon: 4.7683, elevationFt: -11, runwayCount: 3, primaryRunwayHeading: 180, runwayLengthM: 3800, biome: 'temperate' },
  { icao: 'LEMD', iata: 'MAD', name: 'Adolfo Suárez Madrid–Barajas', city: 'Madrid', country: 'Spain', region: 'Europe', lat: 40.4983, lon: -3.5676, elevationFt: 2000, runwayCount: 3, primaryRunwayHeading: 320, runwayLengthM: 4179, biome: 'urban' },
  { icao: 'EDDF', iata: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', country: 'Germany', region: 'Europe', lat: 50.0379, lon: 8.5622, elevationFt: 364, runwayCount: 3, primaryRunwayHeading: 250, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'LEBL', iata: 'BCN', name: 'Barcelona–El Prat', city: 'Barcelona', country: 'Spain', region: 'Europe', lat: 41.2974, lon: 2.0833, elevationFt: 12, runwayCount: 2, primaryRunwayHeading: 250, runwayLengthM: 3352, biome: 'coastal' },
  { icao: 'LTFM', iata: 'IST', name: 'Istanbul Airport', city: 'Istanbul', country: 'Turkey', region: 'Europe', lat: 41.2753, lon: 28.7519, elevationFt: 325, runwayCount: 3, primaryRunwayHeading: 350, runwayLengthM: 4100, biome: 'coastal' },
  { icao: 'LIRF', iata: 'FCO', name: 'Rome Fiumicino', city: 'Rome', country: 'Italy', region: 'Europe', lat: 41.8003, lon: 12.2389, elevationFt: 15, runwayCount: 2, primaryRunwayHeading: 340, runwayLengthM: 3900, biome: 'coastal' },
  { icao: 'EDDM', iata: 'MUC', name: 'Munich Airport', city: 'Munich', country: 'Germany', region: 'Europe', lat: 48.3537, lon: 11.775, elevationFt: 1487, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 4000, biome: 'alpine' },
  { icao: 'EGKK', iata: 'LGW', name: 'London Gatwick', city: 'London', country: 'UK', region: 'Europe', lat: 51.1537, lon: -0.1821, elevationFt: 202, runwayCount: 1, primaryRunwayHeading: 260, runwayLengthM: 3316, biome: 'temperate' },
  { icao: 'LSZH', iata: 'ZRH', name: 'Zurich Airport', city: 'Zurich', country: 'Switzerland', region: 'Europe', lat: 47.4647, lon: 8.5492, elevationFt: 1416, runwayCount: 2, primaryRunwayHeading: 160, runwayLengthM: 3700, biome: 'alpine' },
  { icao: 'EIDW', iata: 'DUB', name: 'Dublin Airport', city: 'Dublin', country: 'Ireland', region: 'Europe', lat: 53.4264, lon: -6.2499, elevationFt: 242, runwayCount: 2, primaryRunwayHeading: 280, runwayLengthM: 3110, biome: 'temperate' },
  { icao: 'LOWW', iata: 'VIE', name: 'Vienna Intl', city: 'Vienna', country: 'Austria', region: 'Europe', lat: 48.1103, lon: 16.5697, elevationFt: 600, runwayCount: 2, primaryRunwayHeading: 290, runwayLengthM: 3600, biome: 'temperate' },
  { icao: 'EKCH', iata: 'CPH', name: 'Copenhagen Airport', city: 'Copenhagen', country: 'Denmark', region: 'Europe', lat: 55.618, lon: 12.656, elevationFt: 17, runwayCount: 2, primaryRunwayHeading: 220, runwayLengthM: 3600, biome: 'coastal' },
  { icao: 'LPPT', iata: 'LIS', name: 'Humberto Delgado Airport', city: 'Lisbon', country: 'Portugal', region: 'Europe', lat: 38.7756, lon: -9.1354, elevationFt: 374, runwayCount: 1, primaryRunwayHeading: 210, runwayLengthM: 3805, biome: 'coastal' },
  { icao: 'ENGM', iata: 'OSL', name: 'Oslo Gardermoen', city: 'Oslo', country: 'Norway', region: 'Europe', lat: 60.1939, lon: 11.1004, elevationFt: 681, runwayCount: 2, primaryRunwayHeading: 190, runwayLengthM: 3600, biome: 'alpine' },
  { icao: 'ESSA', iata: 'ARN', name: 'Stockholm Arlanda', city: 'Stockholm', country: 'Sweden', region: 'Europe', lat: 59.6519, lon: 17.9186, elevationFt: 137, runwayCount: 2, primaryRunwayHeading: 190, runwayLengthM: 3301, biome: 'temperate' },
  { icao: 'LEPA', iata: 'PMI', name: 'Palma de Mallorca', city: 'Palma', country: 'Spain', region: 'Europe', lat: 39.5517, lon: 2.7388, elevationFt: 27, runwayCount: 2, primaryRunwayHeading: 240, runwayLengthM: 3270, biome: 'island' },
  { icao: 'LGAV', iata: 'ATH', name: 'Athens Intl', city: 'Athens', country: 'Greece', region: 'Europe', lat: 37.9364, lon: 23.9445, elevationFt: 308, runwayCount: 2, primaryRunwayHeading: 210, runwayLengthM: 4000, biome: 'coastal' },
  { icao: 'LIMC', iata: 'MXP', name: 'Milan Malpensa', city: 'Milan', country: 'Italy', region: 'Europe', lat: 45.6306, lon: 8.7281, elevationFt: 768, runwayCount: 2, primaryRunwayHeading: 350, runwayLengthM: 3920, biome: 'alpine' },
  { icao: 'EGCC', iata: 'MAN', name: 'Manchester Airport', city: 'Manchester', country: 'UK', region: 'Europe', lat: 53.3537, lon: -2.275, elevationFt: 257, runwayCount: 2, primaryRunwayHeading: 230, runwayLengthM: 3048, biome: 'temperate' },
  { icao: 'EBBR', iata: 'BRU', name: 'Brussels Airport', city: 'Brussels', country: 'Belgium', region: 'Europe', lat: 50.9014, lon: 4.4844, elevationFt: 184, runwayCount: 2, primaryRunwayHeading: 250, runwayLengthM: 3638, biome: 'temperate' },
  { icao: 'EFHK', iata: 'HEL', name: 'Helsinki–Vantaa', city: 'Helsinki', country: 'Finland', region: 'Europe', lat: 60.3172, lon: 24.9633, elevationFt: 179, runwayCount: 2, primaryRunwayHeading: 220, runwayLengthM: 3440, biome: 'temperate' },
  { icao: 'LSGG', iata: 'GVA', name: 'Geneva Airport', city: 'Geneva', country: 'Switzerland', region: 'Europe', lat: 46.2381, lon: 6.1089, elevationFt: 1411, runwayCount: 1, primaryRunwayHeading: 220, runwayLengthM: 3900, biome: 'alpine' },

  // --- Asia-Pacific (24) ---
  { icao: 'RJTT', iata: 'HND', name: 'Tokyo Haneda', city: 'Tokyo', country: 'Japan', region: 'Asia-Pacific', lat: 35.5494, lon: 139.7798, elevationFt: 21, runwayCount: 3, primaryRunwayHeading: 340, runwayLengthM: 3360, biome: 'coastal' },
  { icao: 'ZSPD', iata: 'PVG', name: 'Shanghai Pudong Intl', city: 'Shanghai', country: 'China', region: 'Asia-Pacific', lat: 31.1443, lon: 121.8083, elevationFt: 13, runwayCount: 3, primaryRunwayHeading: 340, runwayLengthM: 4000, biome: 'coastal' },
  { icao: 'ZGGG', iata: 'CAN', name: 'Guangzhou Baiyun Intl', city: 'Guangzhou', country: 'China', region: 'Asia-Pacific', lat: 23.3924, lon: 113.2988, elevationFt: 50, runwayCount: 3, primaryRunwayHeading: 20, runwayLengthM: 3800, biome: 'tropical' },
  { icao: 'VIDP', iata: 'DEL', name: 'Indira Gandhi Intl', city: 'New Delhi', country: 'India', region: 'Asia-Pacific', lat: 28.5562, lon: 77.1, elevationFt: 777, runwayCount: 3, primaryRunwayHeading: 280, runwayLengthM: 4430, biome: 'urban' },
  { icao: 'RKSI', iata: 'ICN', name: 'Incheon Intl', city: 'Seoul', country: 'South Korea', region: 'Asia-Pacific', lat: 37.4602, lon: 126.4407, elevationFt: 23, runwayCount: 3, primaryRunwayHeading: 330, runwayLengthM: 4000, biome: 'island' },
  { icao: 'ZBAA', iata: 'PEK', name: 'Beijing Capital Intl', city: 'Beijing', country: 'China', region: 'Asia-Pacific', lat: 40.0799, lon: 116.6031, elevationFt: 116, runwayCount: 3, primaryRunwayHeading: 360, runwayLengthM: 3800, biome: 'urban' },
  { icao: 'WSSS', iata: 'SIN', name: 'Singapore Changi', city: 'Singapore', country: 'Singapore', region: 'Asia-Pacific', lat: 1.3644, lon: 103.9915, elevationFt: 22, runwayCount: 2, primaryRunwayHeading: 20, runwayLengthM: 4000, biome: 'tropical' },
  { icao: 'ZGSZ', iata: 'SZX', name: 'Shenzhen Bao’an Intl', city: 'Shenzhen', country: 'China', region: 'Asia-Pacific', lat: 22.6393, lon: 113.8107, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 330, runwayLengthM: 3800, biome: 'coastal' },
  { icao: 'WMKK', iata: 'KUL', name: 'Kuala Lumpur Intl', city: 'Kuala Lumpur', country: 'Malaysia', region: 'Asia-Pacific', lat: 2.7456, lon: 101.7099, elevationFt: 69, runwayCount: 3, primaryRunwayHeading: 320, runwayLengthM: 4124, biome: 'tropical' },
  { icao: 'VTBS', iata: 'BKK', name: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', region: 'Asia-Pacific', lat: 13.69, lon: 100.7501, elevationFt: 5, runwayCount: 2, primaryRunwayHeading: 190, runwayLengthM: 4000, biome: 'tropical' },
  { icao: 'VHHH', iata: 'HKG', name: 'Hong Kong Intl', city: 'Hong Kong', country: 'China', region: 'Asia-Pacific', lat: 22.308, lon: 113.9185, elevationFt: 28, runwayCount: 3, primaryRunwayHeading: 70, runwayLengthM: 3800, biome: 'island' },
  { icao: 'VABB', iata: 'BOM', name: 'Chhatrapati Shivaji Maharaj Intl', city: 'Mumbai', country: 'India', region: 'Asia-Pacific', lat: 19.0896, lon: 72.8656, elevationFt: 39, runwayCount: 2, primaryRunwayHeading: 270, runwayLengthM: 3445, biome: 'coastal' },
  { icao: 'ZBAD', iata: 'PKX', name: 'Beijing Daxing Intl', city: 'Beijing', country: 'China', region: 'Asia-Pacific', lat: 39.5098, lon: 116.4105, elevationFt: 98, runwayCount: 3, primaryRunwayHeading: 350, runwayLengthM: 3800, biome: 'urban' },
  { icao: 'ZUTF', iata: 'TFU', name: 'Chengdu Tianfu Intl', city: 'Chengdu', country: 'China', region: 'Asia-Pacific', lat: 30.3125, lon: 104.4413, elevationFt: 1473, runwayCount: 3, primaryRunwayHeading: 10, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'RJAA', iata: 'NRT', name: 'Tokyo Narita Intl', city: 'Tokyo', country: 'Japan', region: 'Asia-Pacific', lat: 35.772, lon: 140.3929, elevationFt: 141, runwayCount: 2, primaryRunwayHeading: 340, runwayLengthM: 4000, biome: 'temperate' },
  { icao: 'RCTP', iata: 'TPE', name: 'Taiwan Taoyuan Intl', city: 'Taipei', country: 'Taiwan', region: 'Asia-Pacific', lat: 25.0777, lon: 121.2328, elevationFt: 106, runwayCount: 2, primaryRunwayHeading: 50, runwayLengthM: 3800, biome: 'island' },
  { icao: 'RPLL', iata: 'MNL', name: 'Ninoy Aquino Intl', city: 'Manila', country: 'Philippines', region: 'Asia-Pacific', lat: 14.5086, lon: 121.0198, elevationFt: 75, runwayCount: 2, primaryRunwayHeading: 240, runwayLengthM: 3737, biome: 'tropical' },
  { icao: 'WIII', iata: 'CGK', name: 'Soekarno–Hatta Intl', city: 'Jakarta', country: 'Indonesia', region: 'Asia-Pacific', lat: -6.1256, lon: 106.6559, elevationFt: 34, runwayCount: 3, primaryRunwayHeading: 250, runwayLengthM: 3660, biome: 'tropical' },
  { icao: 'VOBL', iata: 'BLR', name: 'Kempegowda Intl', city: 'Bengaluru', country: 'India', region: 'Asia-Pacific', lat: 13.1986, lon: 77.7066, elevationFt: 3000, runwayCount: 2, primaryRunwayHeading: 90, runwayLengthM: 4000, biome: 'urban' },
  { icao: 'ZSSS', iata: 'SHA', name: 'Shanghai Hongqiao Intl', city: 'Shanghai', country: 'China', region: 'Asia-Pacific', lat: 31.1979, lon: 121.3363, elevationFt: 10, runwayCount: 2, primaryRunwayHeading: 360, runwayLengthM: 3400, biome: 'urban' },
  { icao: 'RJBB', iata: 'KIX', name: 'Kansai Intl', city: 'Osaka', country: 'Japan', region: 'Asia-Pacific', lat: 34.432, lon: 135.2304, elevationFt: 26, runwayCount: 2, primaryRunwayHeading: 240, runwayLengthM: 4000, biome: 'island' },
  { icao: 'VVTS', iata: 'SGN', name: 'Tan Son Nhat Intl', city: 'Ho Chi Minh City', country: 'Vietnam', region: 'Asia-Pacific', lat: 10.8188, lon: 106.6519, elevationFt: 33, runwayCount: 2, primaryRunwayHeading: 250, runwayLengthM: 3800, biome: 'tropical' },
  { icao: 'ZPPP', iata: 'KMG', name: 'Kunming Changshui Intl', city: 'Kunming', country: 'China', region: 'Asia-Pacific', lat: 25.1019, lon: 102.9292, elevationFt: 6903, runwayCount: 2, primaryRunwayHeading: 30, runwayLengthM: 4500, biome: 'alpine' },
  { icao: 'WADD', iata: 'DPS', name: 'I Gusti Ngurah Rai Intl', city: 'Bali', country: 'Indonesia', region: 'Asia-Pacific', lat: -8.7482, lon: 115.1672, elevationFt: 14, runwayCount: 1, primaryRunwayHeading: 270, runwayLengthM: 3000, biome: 'island' },

  // --- Middle East (8) ---
  { icao: 'OMDB', iata: 'DXB', name: 'Dubai Intl', city: 'Dubai', country: 'UAE', region: 'Middle East', lat: 25.2528, lon: 55.3644, elevationFt: 62, runwayCount: 2, primaryRunwayHeading: 120, runwayLengthM: 4000, biome: 'desert' },
  { icao: 'OTHH', iata: 'DOH', name: 'Hamad Intl', city: 'Doha', country: 'Qatar', region: 'Middle East', lat: 25.2731, lon: 51.6081, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 340, runwayLengthM: 4850, biome: 'desert' },
  { icao: 'OMAA', iata: 'AUH', name: 'Zayed Intl', city: 'Abu Dhabi', country: 'UAE', region: 'Middle East', lat: 24.433, lon: 54.6511, elevationFt: 88, runwayCount: 2, primaryRunwayHeading: 310, runwayLengthM: 4100, biome: 'desert' },
  { icao: 'OEJN', iata: 'JED', name: 'King Abdulaziz Intl', city: 'Jeddah', country: 'Saudi Arabia', region: 'Middle East', lat: 21.6796, lon: 39.1565, elevationFt: 48, runwayCount: 3, primaryRunwayHeading: 340, runwayLengthM: 4000, biome: 'desert' },
  { icao: 'OERK', iata: 'RUH', name: 'King Khalid Intl', city: 'Riyadh', country: 'Saudi Arabia', region: 'Middle East', lat: 24.9576, lon: 46.6988, elevationFt: 2049, runwayCount: 2, primaryRunwayHeading: 330, runwayLengthM: 4205, biome: 'desert' },
  { icao: 'LLBG', iata: 'TLV', name: 'Ben Gurion Intl', city: 'Tel Aviv', country: 'Israel', region: 'Middle East', lat: 32.0055, lon: 34.8854, elevationFt: 135, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 4062, biome: 'coastal' },
  { icao: 'OMDW', iata: 'DWC', name: 'Al Maktoum Intl', city: 'Dubai', country: 'UAE', region: 'Middle East', lat: 24.8964, lon: 55.1614, elevationFt: 170, runwayCount: 2, primaryRunwayHeading: 120, runwayLengthM: 4500, biome: 'desert' },
  { icao: 'OOMS', iata: 'MCT', name: 'Muscat Intl', city: 'Muscat', country: 'Oman', region: 'Middle East', lat: 23.5933, lon: 58.2844, elevationFt: 48, runwayCount: 2, primaryRunwayHeading: 260, runwayLengthM: 4000, biome: 'desert' },

  // --- Latin America (8) ---
  { icao: 'SBGR', iata: 'GRU', name: 'São Paulo–Guarulhos Intl', city: 'São Paulo', country: 'Brazil', region: 'Latin America', lat: -23.4356, lon: -46.4731, elevationFt: 2461, runwayCount: 2, primaryRunwayHeading: 90, runwayLengthM: 3700, biome: 'urban' },
  { icao: 'MMMX', iata: 'MEX', name: 'Benito Juárez Intl', city: 'Mexico City', country: 'Mexico', region: 'Latin America', lat: 19.4363, lon: -99.0721, elevationFt: 7316, runwayCount: 2, primaryRunwayHeading: 50, runwayLengthM: 3985, biome: 'alpine' },
  { icao: 'MMUN', iata: 'CUN', name: 'Cancún Intl', city: 'Cancún', country: 'Mexico', region: 'Latin America', lat: 21.0365, lon: -86.8771, elevationFt: 20, runwayCount: 2, primaryRunwayHeading: 120, runwayLengthM: 3500, biome: 'tropical' },
  { icao: 'SKBO', iata: 'BOG', name: 'El Dorado Intl', city: 'Bogotá', country: 'Colombia', region: 'Latin America', lat: 4.7016, lon: -74.1469, elevationFt: 8361, runwayCount: 2, primaryRunwayHeading: 130, runwayLengthM: 3800, biome: 'alpine' },
  { icao: 'SPJC', iata: 'LIM', name: 'Jorge Chávez Intl', city: 'Lima', country: 'Peru', region: 'Latin America', lat: -12.0219, lon: -77.1143, elevationFt: 113, runwayCount: 2, primaryRunwayHeading: 150, runwayLengthM: 3507, biome: 'coastal' },
  { icao: 'SCEL', iata: 'SCL', name: 'Arturo Merino Benítez Intl', city: 'Santiago', country: 'Chile', region: 'Latin America', lat: -33.393, lon: -70.7858, elevationFt: 1555, runwayCount: 2, primaryRunwayHeading: 170, runwayLengthM: 3800, biome: 'alpine' },
  { icao: 'SBGL', iata: 'GIG', name: 'Rio de Janeiro–Galeão Intl', city: 'Rio de Janeiro', country: 'Brazil', region: 'Latin America', lat: -22.809, lon: -43.2506, elevationFt: 28, runwayCount: 2, primaryRunwayHeading: 100, runwayLengthM: 4000, biome: 'tropical' },
  { icao: 'SAEZ', iata: 'EZE', name: 'Ministro Pistarini Intl', city: 'Buenos Aires', country: 'Argentina', region: 'Latin America', lat: -34.8222, lon: -58.5358, elevationFt: 67, runwayCount: 2, primaryRunwayHeading: 110, runwayLengthM: 3300, biome: 'temperate' },

  // --- Africa (5) ---
  { icao: 'HECA', iata: 'CAI', name: 'Cairo Intl', city: 'Cairo', country: 'Egypt', region: 'Africa', lat: 30.1219, lon: 31.4056, elevationFt: 382, runwayCount: 3, primaryRunwayHeading: 50, runwayLengthM: 4000, biome: 'desert' },
  { icao: 'FAOR', iata: 'JNB', name: 'O. R. Tambo Intl', city: 'Johannesburg', country: 'South Africa', region: 'Africa', lat: -26.1392, lon: 28.246, elevationFt: 5558, runwayCount: 2, primaryRunwayHeading: 30, runwayLengthM: 4418, biome: 'alpine' },
  { icao: 'FACT', iata: 'CPT', name: 'Cape Town Intl', city: 'Cape Town', country: 'South Africa', region: 'Africa', lat: -33.9715, lon: 18.6021, elevationFt: 151, runwayCount: 2, primaryRunwayHeading: 190, runwayLengthM: 3201, biome: 'coastal' },
  { icao: 'HAAB', iata: 'ADD', name: 'Addis Ababa Bole Intl', city: 'Addis Ababa', country: 'Ethiopia', region: 'Africa', lat: 8.9779, lon: 38.7993, elevationFt: 7625, runwayCount: 2, primaryRunwayHeading: 70, runwayLengthM: 3800, biome: 'alpine' },
  { icao: 'GMMN', iata: 'CMN', name: 'Mohammed V Intl', city: 'Casablanca', country: 'Morocco', region: 'Africa', lat: 33.3675, lon: -7.5899, elevationFt: 656, runwayCount: 2, primaryRunwayHeading: 350, runwayLengthM: 3720, biome: 'desert' },

  // --- Oceania (5) ---
  { icao: 'YSSY', iata: 'SYD', name: 'Sydney Kingsford Smith', city: 'Sydney', country: 'Australia', region: 'Oceania', lat: -33.9399, lon: 151.1753, elevationFt: 21, runwayCount: 3, primaryRunwayHeading: 160, runwayLengthM: 3962, biome: 'coastal' },
  { icao: 'YMML', iata: 'MEL', name: 'Melbourne Airport', city: 'Melbourne', country: 'Australia', region: 'Oceania', lat: -37.6733, lon: 144.8433, elevationFt: 434, runwayCount: 2, primaryRunwayHeading: 340, runwayLengthM: 3657, biome: 'temperate' },
  { icao: 'YBBN', iata: 'BNE', name: 'Brisbane Airport', city: 'Brisbane', country: 'Australia', region: 'Oceania', lat: -27.3842, lon: 153.1175, elevationFt: 13, runwayCount: 2, primaryRunwayHeading: 190, runwayLengthM: 3600, biome: 'tropical' },
  { icao: 'NZAA', iata: 'AKL', name: 'Auckland Airport', city: 'Auckland', country: 'New Zealand', region: 'Oceania', lat: -37.0082, lon: 174.785, elevationFt: 23, runwayCount: 1, primaryRunwayHeading: 230, runwayLengthM: 3635, biome: 'island' },
  { icao: 'YPPH', iata: 'PER', name: 'Perth Airport', city: 'Perth', country: 'Australia', region: 'Oceania', lat: -31.9403, lon: 115.967, elevationFt: 67, runwayCount: 2, primaryRunwayHeading: 210, runwayLengthM: 3444, biome: 'coastal' },
];

export const DEFAULT_AIRPORT_ICAO = 'KSEA';

/** Global 100 hubs plus regional Israeli and European airfields */
export const ALL_AIRPORTS: AirportRecord[] = [
  ...AIRPORTS,
  ...ISRAEL_REGIONAL_AIRPORTS,
  ...EUROPE_REGIONAL_AIRPORTS,
];

export function getAirportByIcao(icao: string): AirportRecord {
  return ALL_AIRPORTS.find((a) => a.icao === icao) ?? AIRPORTS[0];
}
