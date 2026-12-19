// Text checks only. Country codes and location labels come from the model;
// this is not independent geocoding or proof that an attraction is in a city.
const regions = [
  new Intl.DisplayNames('en', { type: 'region', fallback: 'none' }),
  new Intl.DisplayNames('en', { type: 'region', style: 'short', fallback: 'none' }),
];
const byCountryName = new Map<string, string>();
const recognizedCountryCodes = new Set<string>();
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const nonCountryRegions = new Set(['EU', 'EZ', 'QO', 'UN', 'ZZ']);

function placeKey(name: string): string {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

for (const first of letters) {
  for (const second of letters) {
    const code = first + second;
    if (nonCountryRegions.has(code)) continue;
    for (const display of regions) {
      const name = display.of(code);
      if (!name) continue;
      recognizedCountryCodes.add(code);
      byCountryName.set(placeKey(name), code);
    }
  }
}

// Small, explicit compatibility layer for common renamed cities. Unknown names
// are kept verbatim; country qualifiers narrow ambiguous requests.
const cityAliases = new Map([
  ['bangalore', 'Bengaluru'], ['bombay', 'Mumbai'], ['saigon', 'Ho Chi Minh City'],
  ['kl', 'Kuala Lumpur'], ['genting highland', 'Genting Highlands'],
]);
const regionCountries = new Map<string, readonly string[]>([
  ['bali', ['ID']], ['goa', ['IN']], ['rajasthan', ['IN']], ['phuket', ['TH']],
  ['swiss alps', ['CH']],
  ['southeast asia', ['BN','KH','ID','LA','MY','MM','PH','SG','TH','TL','VN']],
]);
function cityName(input: string) {
  return cityAliases.get(placeKey(input)) || input.trim();
}

export function requestedPlaces(input: string) {
  const normalized = input.trim().replace(/\(([^()]+)\)/g, (value, name: string) =>
    byCountryName.has(placeKey(name)) ? ', ' + name : value);
  const wholeCountry = byCountryName.get(placeKey(normalized));
  // Preserve recognized country names containing conjunctions when part of a list.
  const chunks = normalized.split(/[,;\n]+|\s*(?:\||\s\/\s)\s*/u).flatMap(chunk => {
    if (byCountryName.has(placeKey(chunk))) return [chunk];
    const words = chunk.split(/\s+(?:and|to)\s+|\s*&\s*|\s*→\s*/iu);
    const result: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const pair = words[i] + ' and ' + (words[i + 1] ?? '');
      if (i + 1 < words.length && byCountryName.has(placeKey(pair))) {
        result.push(pair);
        i++;
      } else result.push(words[i]);
    }
    return result;
  });
  const cities = new Map<string, string>();
  const regions = new Map<string, string>();
  const countries = new Set<string>();
  if (wholeCountry) countries.add(wholeCountry);
  else for (const entry of chunks) {
    const key = placeKey(entry);
    if (!key) continue;
    const country = byCountryName.get(key);
    if (country) countries.add(country);
    else if (regionCountries.has(key)) regions.set(key, entry.trim());
    else cities.set(placeKey(cityName(entry)), cityName(entry));
  }
  return { cities, countries, regions };
}

// Providers sometimes append a country to a city label. Strip only a
// recognized, matching qualifier; a contradictory country is still rejected.
export function cityLabelForCountry(label: string, countryCode: string): string | null {
  const parts = label.match(/^(.+?)(?:,\s+([^,]+)|\s+\(([^()]+)\))$/u);
  const qualifier = parts ? byCountryName.get(placeKey(parts[2] ?? parts[3])) : undefined;
  if (qualifier && qualifier !== countryCode.trim().toUpperCase()) return null;
  return cityName(qualifier ? parts![1] : label);
}

type PlaceLabel = { city: string; countryCode: string; region?: string };
type ItineraryDay = PlaceLabel & { stops: PlaceLabel[] };

export function matchesRequestedPlaces(
  scope: ReturnType<typeof requestedPlaces>,
  days: ItineraryDay[],
): boolean {
  const cityCountries = new Map<string, string>();
  const seenCountries = new Set<string>();
  for (const day of days) {
    for (const place of [day, ...day.stops]) {
      const code = place.countryCode.trim().toUpperCase();
      const name = cityLabelForCountry(place.city, code);
      const city = name ? placeKey(name) : '';
      const region = placeKey(place.region || '');
      if (!city || byCountryName.has(city) || !recognizedCountryCodes.has(code)) return false;
      if (scope.countries.size && !scope.countries.has(code)) return false;
      const isNamed = scope.cities.has(city);
      const isRegional = scope.regions.has(region) && Boolean(regionCountries.get(region)?.includes(code));
      if ((scope.cities.size || scope.regions.size) && !isNamed && !isRegional) return false;
      if (cityCountries.has(city) && cityCountries.get(city) !== code) return false;
      cityCountries.set(city, code);
      seenCountries.add(code);
    }
  }
  if (
    (scope.cities.size && days.length >= scope.cities.size &&
      [...scope.cities.keys()].some(name => !cityCountries.has(name))) ||
    (!scope.cities.size && !scope.regions.size && days.length >= scope.countries.size &&
      [...scope.countries].some(code => !seenCountries.has(code)))
  ) return false;
  return true;
}
