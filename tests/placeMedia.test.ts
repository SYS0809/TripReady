import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesRequestedPlaces, requestedPlaces } from '../api/_lib/itineraryScope';
import { placeQuery, resolvePlace } from '../api/_lib/placeMedia';

const claim = (value: unknown) => ({ mainsnak: { datavalue: { value } } });
const point = (latitude: number, longitude: number) => claim({ latitude, longitude, globe: 'http://www.wikidata.org/entity/Q2' });
const fixture = (wrong = false, photoLicense = 'CC BY-SA 4.0', imageHost = 'thumb.wikimedia.org', shared = true) => {
  const calls: URL[] = [];
  const fetcher: typeof fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === 'en.wikipedia.org' && url.searchParams.get('prop') !== 'imageinfo') return Response.json({ query: {
      pages: [
        { title: 'Petronas Towers', pageprops: { wikibase_item: 'Q1' }, pageimage: 'Towers.jpg' },
        { title: 'Kuala Lumpur', pageprops: { wikibase_item: 'Q2' } },
      ], redirects: [{ from: 'Petronas Twin Towers', to: 'Petronas Towers' }],
    } });
    if (url.hostname === 'en.wikipedia.org' && url.searchParams.get('prop') === 'imageinfo') return Response.json({ query: { pages: [{ imagerepository: shared ? 'shared' : 'local', mime: 'image/jpeg', imageinfo: [{
      thumburl: 'https://' + imageHost + '/wikipedia/commons/thumb/Towers.jpg?utm_source=test',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Towers.jpg',
      extmetadata: { Artist: { value: '<b>Test photographer</b>' },
        LicenseShortName: { value: photoLicense },
        LicenseUrl: { value: photoLicense === 'CC0' ? 'http://creativecommons.org/publicdomain/zero/1.0/deed.en' : 'https://creativecommons.org/licenses/by-sa/4.0/' } },
    }] }] } });
    if (url.searchParams.get('ids') === 'Q9') return Response.json({ entities: { Q9: { claims: { P297: [claim('MY')] } } } });
    return Response.json({ entities: {
      Q1: { claims: { P625: [point(wrong ? 13.75 : 3.158, wrong ? 100.501 : 101.711)],
        P17: [claim({id: wrong ? 'Q8':'Q9'})], P131: wrong ? [] : [claim({id:'Q2'})] } },
      Q2: { claims: { P625: [point(3.139,101.686)], P17: [claim({id:'Q9'})] } },
    } });
  };
  return { fetcher, calls };
};

test('exact attraction redirect resolves independent coordinates and licensed image credit', async () => {
  const { fetcher, calls } = fixture();
  const place = await resolvePlace({ name:'Petronas Twin Towers', city:'Kuala Lumpur', country:'MY' }, fetcher);
  assert.equal(place?.lat, 3.158);
  assert.equal(place?.source, 'https://www.wikidata.org/wiki/Q1');
  assert.equal(place?.image?.artist, 'Test photographer');
  assert.equal(place?.image?.license, 'CC BY-SA 4.0');
  assert.deepEqual(calls.map(url => url.hostname), ['en.wikipedia.org','www.wikidata.org','www.wikidata.org','en.wikipedia.org']);
});

test('wrong country does not get a pin or stock photo', async () => {
  const { fetcher, calls } = fixture(true);
  assert.equal(await resolvePlace({name:'Petronas Towers', city:'Kuala Lumpur', country:'MY'},fetcher),null);
  assert.ok(calls.every(url => url.searchParams.get('prop') !== 'imageinfo'));
});

test('coordinate result survives a missing or ineligible photo', async () => {
  const { fetcher } = fixture(false,'All rights reserved');
  const result = await resolvePlace({name:'Petronas Towers', city:'Kuala Lumpur', country:'MY'},fetcher);
  assert.ok(result);
  assert.equal(result.image, undefined);
});

test('query rejects arbitrary urls, raw coordinate strings and long inputs', () => {
  assert.equal(placeQuery({name:'https://example.com', country:'MY'}),null);
  assert.equal(placeQuery({name:'A'.repeat(101), country:'MY'}),null);
  assert.equal(placeQuery({name:'Petronas Towers', country:'XXZ'}),null);
  assert.ok(placeQuery({name:'Petronas Towers', city:'Kuala Lumpur', country:'MY'}));
});

const labels = (city:string, countryCode:string, region?:string) =>
  [{city, countryCode, region, stops:[{city, countryCode, region}]}];
test('aliases normalize names while explicit country disambiguates cities', () => {
  assert.equal(matchesRequestedPlaces(requestedPlaces('Bangalore, India'), labels('Bengaluru','IN')),true);
  assert.equal(matchesRequestedPlaces(requestedPlaces('KL, Malaysia'), labels('Kuala Lumpur','MY')),true);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Paris, France'), labels('Paris','US')),false);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Kuala Lumpur and Genting Highlands, Malaysia'), labels('Langkawi','MY')),false);
});

test('regions allow cities using the requested region label and constrained country', () => {
  assert.equal(matchesRequestedPlaces(requestedPlaces('Bali'), labels('Ubud','ID','Bali')),true);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Bali'), labels('Bangkok','TH','Bali')),false);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Goa'), labels('Panaji','IN','Goa')),true);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Goa'), labels('Panaji','IN','Rajasthan')),false);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Swiss Alps'), labels('Zermatt','CH','Swiss Alps')),true);
  assert.equal(matchesRequestedPlaces(requestedPlaces('Southeast Asia'), labels('Singapore City','SG','Southeast Asia')),true);
});

test('Wikimedia thumbnail host and CC0 are accepted without tracking parameters', async () => {
  const { fetcher } = fixture(false,'CC0');
  const result = await resolvePlace({name:'Petronas Towers',city:'Kuala Lumpur',country:'MY'},fetcher);
  assert.equal(result?.photoStatus,'ready');
  assert.equal(result?.image?.url,'https://thumb.wikimedia.org/wikipedia/commons/thumb/Towers.jpg');
  assert.match(result?.image?.licenseUrl || '',/^https:\/\/creativecommons\.org\/publicdomain\/zero\//);
});

test('accepts legacy upload URLs but rejects lookalikes and local files', async () => {
  const query = {name:'Petronas Towers',city:'Kuala Lumpur',country:'MY'};
  assert.equal((await resolvePlace(query, fixture(false,'CC BY-SA 4.0','upload.wikimedia.org').fetcher))?.photoStatus,'ready');
  for (const input of [
    fixture(false,'CC BY-SA 4.0','thumb.wikimedia.org.attacker.example'),
    fixture(false,'CC BY-SA 4.0','thumb.wikimedia.org',false),
  ]) {
    const result = await resolvePlace(query,input.fetcher);
    assert.equal(result?.photoStatus,'ineligible');
    assert.equal(result?.image,undefined);
    assert.equal(result?.lat,3.158);
  }
});
