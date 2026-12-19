import { setTimeout as sleep } from 'node:timers/promises';

export type PlaceQuery = { name: string; city?: string; country: string };
export type PlaceMatch = {
  lat: number; lng: number; source: string;
  photoStatus: 'ready' | 'no_candidate' | 'ineligible' | 'unavailable';
  image?: { url: string; source: string; artist: string; license: string; licenseUrl: string };
};
type Claims = Record<string, { mainsnak?: { datavalue?: { value?: unknown } }; rank?: string }[]>;
type Page = { title: string; pageprops?: { wikibase_item?: string; disambiguation?: string }; pageimage?: string };
const agent = 'TravelCrew/1.0 (https://www.gettravelcrew.com/)';
const wikidata = 'https://www.wikidata.org/w/api.php';
const wiki = 'https://en.wikipedia.org/w/api.php';
const cache = new Map<string, { result: Promise<PlaceMatch | null>; expires: number }>();
const maxCache = 256;
const pendingLimit = 12;
let pending = 0, nextCall = 0, pauseUntil = 0;

function keyOf(name: string) {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export function placeQuery(input: Record<string, unknown>): PlaceQuery | null {
  const { name, city, country } = input;
  const text = (s: unknown): s is string => typeof s === 'string' && s.length <= 100 &&
    /^[\p{L}\p{M}\p{N} .,'’()&–-]+$/u.test(s) && Boolean(keyOf(s));
  if (!text(name) || typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) ||
      (city !== undefined && city !== '' && !text(city))) return null;
  return { name: name.trim(), country, ...(city ? { city: (city as string).trim() } : {}) };
}

async function read(base: string, fields: Record<string, string>, fetcher: typeof fetch): Promise<any> {
  if (Date.now() < pauseUntil || pending >= pendingLimit) throw Error('Wikimedia temporarily unavailable');
  pending++;
  try {
    const when = Math.max(nextCall, Date.now());
    nextCall = when + 300;
    await sleep(when - Date.now());
    if (Date.now() < pauseUntil) throw Error('Wikimedia temporarily unavailable');
    const params = new URLSearchParams({ ...fields, format: 'json', formatversion: '2', maxlag: '5' });
    const response = await fetcher(base + '?' + params, {
      headers: { 'User-Agent': agent, Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    if (response.status === 429 || response.status === 503) {
      const header = response.headers.get('Retry-After')?.trim();
      const retryMs = header && /^\d+$/.test(header) ? Number(header) * 1000 : header ? Date.parse(header) - Date.now() : 0;
      pauseUntil = Date.now() + Math.max(60000, Number.isFinite(retryMs) ? retryMs : 0);
    }
    if (!response.ok) throw Error('Wikimedia temporarily unavailable');
    const data = await response.json();
    if (data.error?.code === 'maxlag') pauseUntil = Date.now() + 60000;
    if (data.error) throw Error('Wikimedia temporarily unavailable');
    return data;
  } finally { pending--; }
}

function values(claims: Claims | undefined, prop: string) {
  return (claims?.[prop] || []).filter(s => s.rank !== 'deprecated').map(s => s.mainsnak?.datavalue?.value);
}
function ids(claims: Claims | undefined, prop: string): string[] {
  return values(claims, prop).flatMap(x => {
    const id = (x as { id?: string } | undefined)?.id;
    return id && /^Q\d+$/.test(id) ? [id] : [];
  });
}
function coordinate(claims?: Claims) {
  return values(claims, 'P625').flatMap(value => {
    const c = value as { latitude?: number; longitude?: number; globe?: string } | undefined;
    if (!c || c.globe !== 'http://www.wikidata.org/entity/Q2' && c.globe !== 'https://www.wikidata.org/entity/Q2' ||
        typeof c.latitude !== 'number' || Math.abs(c.latitude) > 90 ||
        typeof c.longitude !== 'number' || Math.abs(c.longitude) > 180 ||
        !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return [];
    return [{ lat: c.latitude, lng: c.longitude }];
  })[0];
}
function nearby(a: {lat:number;lng:number}, b: {lat:number;lng:number}) {
  const rad = Math.PI / 180;
  const h = Math.sin((a.lat-b.lat)*rad/2)**2 +
    Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h))) <= 20;
}

export async function resolvePlace(input: PlaceQuery, fetcher: typeof fetch = fetch): Promise<PlaceMatch | null> {
  const titles = [input.name, input.city].filter(Boolean).join('|');
  const result = (await read(wiki, { action: 'query', titles, redirects: '1', prop: 'pageprops|pageimages',
    ppprop: 'wikibase_item|disambiguation', pilicense: 'free', piprop: 'name' }, fetcher)).query;
  const lookup = (text: string): Page | undefined => {
    let title = text;
    for (const entries of [result?.normalized, result?.redirects]) {
      const match = entries?.find((x: { from: string }) => keyOf(x.from) === keyOf(title));
      if (match) title = match.to;
    }
    return result?.pages?.find((p: Page) => keyOf(p.title) === keyOf(title) &&
        p.pageprops?.disambiguation === undefined && /^Q\d+$/.test(p.pageprops?.wikibase_item || ''));
  };
  const target = lookup(input.name), city = input.city ? lookup(input.city) : undefined;
  if (!target || input.city && !city) return null;
  const targetId = target.pageprops!.wikibase_item!, cityId = city?.pageprops?.wikibase_item;
  const entities = async (qids: string[]) =>
    (await read(wikidata, { action: 'wbgetentities', ids: [...new Set(qids)].slice(0, 15).join('|'), props: 'claims' }, fetcher)).entities || {};
  const initial = await entities(cityId ? [targetId, cityId] : [targetId]);
  const claims: Claims | undefined = initial[targetId]?.claims;
  const cityClaims: Claims | undefined = cityId ? initial[cityId]?.claims : undefined;
  const coord = coordinate(claims);
  if (!coord) return null;
  const countries = ids(claims, 'P17'), cityCountries = ids(cityClaims,'P17');
  if (cityId && (!countries.some(id => cityCountries.includes(id)) ||
      !ids(claims,'P131').includes(cityId) && (!coordinate(cityClaims) || !nearby(coord, coordinate(cityClaims)!)))) return null;
  const countryItems = countries.length ? await entities(countries) : {};
  const compatible = values(claims,'P297').includes(input.country) || countries.some(id =>
    (!cityId || cityCountries.includes(id)) && values(countryItems[id]?.claims,'P297').includes(input.country));
  if (!compatible) return null;
  const place: PlaceMatch = {
    ...coord, source: 'https://www.wikidata.org/wiki/' + targetId, photoStatus: 'no_candidate',
  };
  if (!target.pageimage) return place;
  try {
    // Wikipedia's documented shared repository supplies the original Commons metadata
    // for these exact article images. Never accept local/non-free image replacements.
    const page = (await read(wiki, { action: 'query', prop: 'imageinfo', titles: 'File:' + target.pageimage,
      iiprop: 'url|extmetadata|mime', iiurlwidth: '960',
      iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl' }, fetcher)).query?.pages?.[0];
    const photo = page?.imageinfo?.[0];
    if (page?.imagerepository !== 'shared' || !photo) {
      place.photoStatus = 'ineligible';
      return place;
    }
    const metadata = photo.extmetadata;
    const artist = String(metadata?.Attribution?.value || metadata?.Artist?.value || '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
    const license = String(metadata?.LicenseShortName?.value || '').trim();
    const licenseUrl = String(metadata?.LicenseUrl?.value || '').replace(/^http:/,'https:');
    const isCcZero = /^CC\s*0(?: 1\.0)?$/i.test(license) &&
      /^https:\/\/creativecommons\.org\/publicdomain\/zero\//.test(licenseUrl);
    const isAttribution = /^CC BY(?:-SA)? /i.test(license) &&
      /^https:\/\/creativecommons\.org\/licenses\/by(?:-sa)?\//.test(licenseUrl);
    if (typeof photo.thumburl === 'string' &&
        /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//.test(photo.thumburl) &&
        /^image\/(?:jpeg|webp|png)$/.test(photo.mime ?? page.mime) &&
        /^https:\/\/commons\.wikimedia\.org\/wiki\/File(?::|%3A)/i.test(photo.descriptionurl || '') &&
        (isCcZero || isAttribution) && (artist || isCcZero) && artist.length <= 220) {
      const imageUrl = new URL(photo.thumburl);
      new URLSearchParams(imageUrl.search).forEach((_value, param) => {
        if (param.startsWith('utm_')) imageUrl.searchParams.delete(param);
      });
      place.image = { url: imageUrl.href, source: photo.descriptionurl, license, licenseUrl, artist: artist || 'Wikimedia Commons' };
      place.photoStatus = 'ready';
    } else place.photoStatus = 'ineligible';
  } catch {
    // A temporary photo lookup failure must not break valid coordinates.
    place.photoStatus = 'unavailable';
  }
  return place;
}

export function cachedPlace(input: PlaceQuery) {
  const key = JSON.stringify(input);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.result;
  if (cache.size >= maxCache) cache.delete(cache.keys().next().value!);
  const item = { result: Promise.resolve<PlaceMatch|null>(null), expires: Date.now() + 3600000 };
  item.result = resolvePlace(input).then(result => {
    if (!result) item.expires = Date.now() + 600000;
    else if (result.photoStatus === 'unavailable') item.expires = Date.now() + 60000;
    else if (!result.image) item.expires = Date.now() + 600000;
    return result;
  }).catch(() => {
    item.expires = Date.now() + 60000;
    return null;
  });
  cache.set(key, item);
  return item.result;
}
