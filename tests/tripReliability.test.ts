import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateTripPlan, generateStylistSuggestions, normalizeAiHttpError } from '../api/_lib/tripAi';

const startDate = '2027-02-01';
const endDate = '2027-02-10';
const body = { destination: 'Nanyuki, Kenya', startDate, endDate, travelers: ['Traveler'] };

function plan(lat = 0, lng = 37) {
  return {
    title: 'Nanyuki', destination: 'Nanyuki', packingItems: [], shoppingItems: [],
    bookings: [], documents: [], expenses: [],
    days: Array.from({ length: 10 }, (_, i) => ({
      dayNumber: i + 1, date: `2027-02-${String(i + 1).padStart(2, '0')}`,
      city: 'Nanyuki', countryCode: 'KE', headline: 'Explore',
      weather: { condition: 'Clear', highC: 20, lowC: 10, rainChancePct: 0, humidityPct: 40, summary: 'Clear' },
      outfit: { title: 'Layers', vibe: 'Casual', top: 'Shirt', bottom: 'Trousers', footwear: 'Shoes',
        outerwear: 'Jacket', accessory: 'Hat', dressCodeRule: 'None' },
      stops: ['Morning', 'Afternoon', 'Evening'].map(timeBlock => ({
        timeBlock, timeLabel: '10:00', title: 'Explore Nanyuki', category: 'Activity',
        locationName: 'Nanyuki', city: 'Nanyuki', countryCode: 'KE', lat, lng, transitNote: 'Walk', estimatedCostUsd: 5,
      })),
    })),
  };
}

function reply(data: ReturnType<typeof plan>) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] });
}

const stubEnv = {
  AI_PROVIDER: 'groq', AI_FALLBACK_PROVIDER: 'cloudflare',
  GROQ_API_KEY: 'test', CLOUDFLARE_API_TOKEN: 'test', CLOUDFLARE_ACCOUNT_ID: 'test',
};
async function withStubbedProviders(replies: Response[], run: (urls: string[]) => Promise<void>) {
  const previousEnv = Object.fromEntries(Object.keys(stubEnv).map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  Object.assign(process.env, stubEnv);
  globalThis.fetch = async (input) => {
    urls.push(String(input));
    const response = replies.shift();
    assert.ok(response, 'unexpected provider request');
    return response;
  };
  try {
    await run(urls);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('keeps zero coordinates and exact dates without assigning a place photo', async () => {
  const fixture = plan(0, 0);
  await withStubbedProviders([reply(fixture)], async urls => {
    const trip = await generateTripPlan(body);
    assert.equal(urls.length, 1);
    assert.equal(trip.destination, body.destination);
    assert.equal(trip.coverImageUrl, '');
    assert.deepEqual(trip.days.map((day: { date: string }) => day.date), fixture.days.map(day => day.date));
    assert.ok(trip.days.every((day: { heroImageUrl: string }) => day.heroImageUrl === ''));
    assert.equal(trip.days[0].stops[0].lat, 0);
    assert.equal(trip.days[0].stops[0].lng, 0);
  });
});

test('tries Cloudflare when the primary returns an impossible location', async () => {
  await withStubbedProviders([reply(plan(91, 37)), reply(plan())], async urls => {
    const trip = await generateTripPlan(body);
    assert.deepEqual(urls.map(url => new URL(url).hostname), ['api.groq.com', 'api.cloudflare.com']);
    assert.equal(trip.days[0].stops[0].lng, 37);
  });
});

test('rejects the itinerary if both providers and the retry return out-of-range coordinates', async () => {
  await withStubbedProviders([reply(plan(91, 37)), reply(plan(0, 181)), reply(plan(0, 181))], async urls => {
    await assert.rejects(generateTripPlan(body), { statusCode: 502 });
    assert.equal(urls.length, 3);
  });
});

test('uses a valid fallback after an allowlisted provider error and a duplicate date', async () => {
  const wrong = plan();
  wrong.days[1].date = startDate;
  await withStubbedProviders([reply(wrong), reply(plan())], async urls => {
    const trip = await generateTripPlan(body);
    assert.equal(urls.length, 2);
    assert.equal(trip.days[1].date, '2027-02-02');
  });
  await withStubbedProviders([
    Response.json({ error: { code: 'json_validate_failed' } }, { status: 400 }), reply(plan()),
  ], async urls => {
    assert.equal((await generateTripPlan(body)).days.length, 10);
    assert.equal(urls.length, 2);
  });
});

const transient = (status: number, wait: string) =>
  Response.json({ error: { code: 'hidden', message: 'private provider detail' } },
    { status, headers: { 'Retry-After': wait } });

test('uses fallback before spending one retry, and stops after that retry', async () => {
  await withStubbedProviders([transient(503, '0'), transient(503, '0'), reply(plan())], async urls => {
    assert.equal((await generateTripPlan(body)).days.length, 10);
    assert.deepEqual(urls.map(url => new URL(url).hostname),
      ['api.groq.com', 'api.cloudflare.com', 'api.cloudflare.com']);
  });
  await withStubbedProviders([transient(503, '0'), transient(503, '0'), transient(503, '0')], async urls => {
    await assert.rejects(generateTripPlan(body), (error: unknown) => {
      assert.equal(normalizeAiHttpError(error, 'itinerary').statusCode, 503);
      return true;
    });
    assert.equal(urls.length, 3);
  });
});

test('does not retry beyond Retry-After budget or on a non-recoverable request', async () => {
  await withStubbedProviders([transient(429, '60'), transient(429, '60')], async urls => {
    await assert.rejects(generateTripPlan(body), (error: unknown) => {
      const result = normalizeAiHttpError(error, 'itinerary');
      assert.equal(result.statusCode, 429);
      assert.match(result.message, /Create starter trip/);
      assert.doesNotMatch(result.message, /private provider detail/);
      return true;
    });
    assert.equal(urls.length, 2);
  });
  await withStubbedProviders([transient(400, '0')], async urls => {
    await assert.rejects(generateTripPlan(body));
    assert.equal(urls.length, 1);
  });
});

test('rejects an impossible calendar date without calling a provider', async () => {
  await withStubbedProviders([], async urls => {
    await assert.rejects(generateTripPlan({
      ...body, startDate: '2027-02-30', endDate: '2027-03-03',
    }), { statusCode: 400 });
    assert.equal(urls.length, 0);
  });
});

test('rejects a day with two Morning slots even when all coordinates are valid', async () => {
  const invalid = plan();
  invalid.days[0].stops[1].timeBlock = 'Morning';
  await withStubbedProviders([reply(invalid), reply(plan())], async urls => {
    const trip = await generateTripPlan(body);
    assert.equal(urls.length, 2);
    assert.equal(trip.days[0].stops[1].timeBlock, 'Afternoon');
  });
});

test('repeated stylist requests return two suggestions; a wrong-day outfit falls back', async () => {
  const outfit = {
    type: 'outfit_swap', title: 'Light layers', rationale: 'It is cool', dayNumber: 2,
    outfitPatch: {
      title: 'Layers', top: 'Shirt', bottom: 'Trousers', footwear: 'Shoes',
      outerwear: 'Jacket', dressCodeRule: 'None',
    },
  };
  const gear = {
    type: 'missing_gear', title: 'Pack a hat', rationale: 'Bright sun', dayNumber: 2,
    gearItem: { name: 'Hat', retailer: 'Uniqlo', priceUsd: 20, productNote: 'Wide brim', category: 'Clothing' },
  };
  const wrap = (day: number) => Response.json({
    choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ items: [{ ...outfit, dayNumber: day }, gear] }),
    } }],
  });
  await withStubbedProviders([wrap(1), wrap(2), wrap(2)], async urls => {
    const request = { destination: body.destination, dayNumber: 2, requestPrompt: 'Suggest layers' };
    assert.equal((await generateStylistSuggestions(request))[0].dayNumber, 2);
    assert.equal((await generateStylistSuggestions(request)).length, 2);
    assert.deepEqual(urls.map(url => new URL(url).hostname),
      ['api.groq.com', 'api.cloudflare.com', 'api.groq.com']);
  });
});

function itineraryFor(labels: Array<[string, string]>) {
  const data = plan();
  data.days = labels.map(([city, countryCode], i) => {
    const day = data.days[i];
    return { ...day, city, countryCode, stops: day.stops.map(stop => ({ ...stop, city, countryCode })) };
  });
  return data;
}
const kl = ['Kuala Lumpur', 'MY'] as [string, string];
const genting = ['Genting Highlands', 'MY'] as [string, string];
const langkawi = ['Langkawi', 'MY'] as [string, string];
const phuket = ['Phuket', 'TH'] as [string, string];
const malaysiaTrip = { ...body, destination: 'Kuala Lumpur and Genting Highlands', endDate: '2027-02-02' };

test('rejects an unrelated day city and requires named cities when enough days were requested', async () => {
  await withStubbedProviders([
    reply(itineraryFor([kl, langkawi])), reply(itineraryFor([kl, kl])),
    reply(itineraryFor([kl, genting])),
  ], async urls => {
    const trip = await generateTripPlan(malaysiaTrip);
    assert.deepEqual(trip.days.map((day: { city: string }) => day.city), [kl[0], genting[0]]);
    assert.deepEqual(urls.map(url => new URL(url).hostname),
      ['api.groq.com', 'api.cloudflare.com', 'api.cloudflare.com']);
  });
});

test('rejects an out-of-scope stop and reports a specific destination error when exhausted', async () => {
  const invalid = itineraryFor([kl, genting]);
  invalid.days[0].stops[0].city = 'Langkawi';
  await withStubbedProviders([reply(invalid), reply(invalid), reply(invalid)], async urls => {
    await assert.rejects(generateTripPlan(malaysiaTrip), (error: unknown) => {
      const result = normalizeAiHttpError(error, 'itinerary');
      assert.equal(result.statusCode, 502);
      assert.match(result.message, /matching your requested destinations/);
      return true;
    });
    assert.equal(urls.length, 3);
  });
});

test('country-level plans can include multiple cities but not another country', async () => {
  await withStubbedProviders([reply(itineraryFor([kl, phuket])), reply(itineraryFor([kl, langkawi]))], async urls => {
    const trip = await generateTripPlan({ ...malaysiaTrip, destination: 'Malaysia' });
    assert.deepEqual(trip.days.map((day: { city: string }) => day.city), [kl[0], langkawi[0]]);
    assert.equal(urls.length, 2);
  });
});

test('supports city and country qualifiers and preserves same-day trips', async () => {
  await withStubbedProviders([reply(itineraryFor([kl]))], async urls => {
    const trip = await generateTripPlan({
      ...malaysiaTrip, destination: 'Kuala Lumpur (Malaysia)', endDate: startDate,
    });
    assert.equal(trip.days.length, 1);
    assert.equal(trip.days[0].date, startDate);
    assert.equal(urls.length, 1);
  });
});

test('malformed, truncated and schema-invalid replies retry once after fallback', async () => {
  const truncated = () => Response.json({ choices: [{ finish_reason: 'length' }] });
  const malformed = () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{bad JSON' } }] });
  const badSchema = () => reply({ ...plan(), days: [] });
  for (const firstCloudflare of [truncated, malformed, badSchema]) {
    await withStubbedProviders([malformed(), firstCloudflare(), reply(plan())], async urls => {
      assert.equal((await generateTripPlan(body)).days.length, 10);
      assert.deepEqual(urls.map(url => new URL(url).hostname),
        ['api.groq.com', 'api.cloudflare.com', 'api.cloudflare.com']);
    });
  }
});

test('authentication and rate-limit failures do not repeat on the same provider', async () => {
  for (const status of [401, 403, 429]) {
    await withStubbedProviders([transient(status, '0'), transient(status, '0')], async urls => {
      await assert.rejects(generateTripPlan(body));
      assert.deepEqual(urls.map(url => new URL(url).hostname), ['api.groq.com', 'api.cloudflare.com']);
    });
  }
});

const highlandsBody = { ...body, destination: 'Kuala Lumpur and Genting Highlands, Malaysia' };
function compactHighlands() {
  return { days: Array.from({length:10}, (_, i) => ({
    city: i < 6 ? 'Kuala Lumpur' : 'Genting Highlands', countryCode: 'MY',
    stops: [0,1,2].map(j => ({ title: `Example attraction ${j+1}`,
      lat: i < 6 ? 3.16 : 3.42, lng: i < 6 ? 101.71 : 101.79 })),
  })) };
}
function compactReply(data: unknown) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] });
}

test('10-day Kuala Lumpur and Genting Highlands planner uses a compact schema and expands deterministic fields', async () => {
  const json = compactHighlands();
  await withStubbedProviders([compactReply(json)], async urls => {
    const instrumented = globalThis.fetch;
    let providerRequest: any;
    globalThis.fetch = async (input, init) => {
      providerRequest = JSON.parse(String(init?.body));
      return instrumented(input, init);
    };
    const trip = await generateTripPlan(highlandsBody);
    assert.equal(urls.length, 1);
    assert.ok(providerRequest.max_completion_tokens < 7000);
    assert.doesNotMatch(providerRequest.messages[0].content, /packingItems|bookings|outfit/);
    assert.deepEqual(trip.days.map((day: {date:string}) => day.date), plan().days.map(day => day.date));
    assert.deepEqual(trip.days[0].stops.map((stop: {timeBlock:string}) => stop.timeBlock), ['Morning','Afternoon','Evening']);
    assert.deepEqual(trip.days[9].city, 'Genting Highlands');
    assert.equal(trip.days[0].weather.forecastAvailable, false);
    assert.equal(trip.days[0].stops[0].costEstimateAvailable, false);
  });
});

test('truncation uses one smaller request on the fallback when enough time remains', async () => {
  const length = () => Response.json({ choices: [{ finish_reason: 'length' }] });
  await withStubbedProviders([length(), length(), compactReply(compactHighlands())], async urls => {
    const instrumented = globalThis.fetch;
    const caps: number[] = [];
    const schemas: string[] = [];
    globalThis.fetch = async (input, init) => {
      const body = JSON.parse(String(init?.body));
      caps.push(body.max_tokens || body.max_completion_tokens);
      schemas.push(body.messages[0].content);
      return instrumented(input, init);
    };
    const trip = await generateTripPlan(highlandsBody);
    assert.equal(trip.days.length, 10);
    assert.deepEqual(urls.map(url => new URL(url).hostname), ['api.groq.com','api.cloudflare.com','api.cloudflare.com']);
    assert.ok(caps[2] < caps[1] && schemas[2].length < schemas[1].length);
  });
});

test('skips a Cloudflare retry when only the observed 16 seconds remain', async () => {
  const length = () => Response.json({ choices: [{ finish_reason: 'length' }] });
  await withStubbedProviders([length(), length()], async urls => {
    const instrumented = globalThis.fetch;
    const clock = Date.now;
    const started = clock();
    let now = started;
    Date.now = () => now;
    globalThis.fetch = async (input, init) => {
      const response = await instrumented(input, init);
      now += urls.length === 1 ? 4000 : 32000;
      return response;
    };
    try { await assert.rejects(generateTripPlan(highlandsBody), { statusCode: 502 }); }
    finally { Date.now = clock; }
    assert.equal(urls.length, 2);
  });
});

test('reports only safe schema, date, and destination diagnostics', async () => {
  const original = console.warn;
  const observed: any[] = [];
  console.warn = line => observed.push(JSON.parse(line));
  try {
    const wrongSchema = compactHighlands();
    const injected = { ...wrongSchema, days: [{ ...wrongSchema.days[0], countryCode: 77, note: 'private test marker' }] };
    const wrongDate = compactHighlands();
    const inconsistent = { ...wrongDate, days: [{ ...wrongDate.days[0], date: '2027-03-05' }, ...wrongDate.days.slice(1)] };
    const wrongPlace = compactHighlands();
    wrongPlace.days[0].city = 'Langkawi';
    await withStubbedProviders([compactReply(injected), compactReply(inconsistent), compactReply(wrongPlace)], async () => {
      await assert.rejects(generateTripPlan(highlandsBody), { statusCode: 502 });
    });
    assert.deepEqual(observed.map(x => [x.validationStage,x.field]), [
      ['schema','$.days[0].countryCode'], ['day_date','$.days[0].date'], ['destination','$.days'],
    ]);
    assert.doesNotMatch(JSON.stringify(observed), /private test marker/);
  } finally { console.warn = original; }
});

test('compact trip preserves priced and free stops without rejecting missing or invalid estimates', async () => {
  const fixture = compactHighlands();
  const setCosts = (day: number, costs: unknown[]) => ({
    ...fixture.days[day],
    stops: fixture.days[day].stops.map((s, i) => ({ ...s, estimatedCostUsd: costs[i] })),
  });
  const payload = { days: [setCosts(0,[0,12.5,undefined]),setCosts(1,[-5,"25",null]),...fixture.days.slice(2)] };
  await withStubbedProviders([compactReply(payload)], async urls => {
    const trip = await generateTripPlan(highlandsBody);
    const results = trip.days.slice(0,2).flatMap((day: {stops: Array<{estimatedCostUsd:number;costEstimateAvailable:boolean}>}) =>
      day.stops.map(stop => [stop.estimatedCostUsd,stop.costEstimateAvailable]));
    assert.deepEqual(results, [[0,true],[12.5,true],[0,false],[0,false],[0,false],[0,false]]);
    assert.equal(urls.length, 1);
  });
});

test('the minimal retry retains an available estimate without requiring it', async () => {
  const incomplete = () => Response.json({ choices: [{finish_reason:'length'}] });
  const payload = compactHighlands();
  const priced = {...payload.days[0].stops[0],estimatedCostUsd:25};
  payload.days[0].stops[0] = priced;
  await withStubbedProviders([incomplete(),incomplete(),compactReply(payload)], async urls => {
    const trip = await generateTripPlan(highlandsBody);
    assert.equal(trip.days[0].stops[0].costEstimateAvailable,true);
    assert.equal(trip.days[0].stops[0].estimatedCostUsd,25);
    assert.equal(trip.days[0].stops[1].costEstimateAvailable,false);
    assert.equal(urls.length,3);
  });
});

test('regular compact generation asks for one nullable cost per stop and logs coverage only', async () => {
  const fixture = compactHighlands();
  const first = fixture.days[0];
  const priced = { ...first.stops[0], estimatedCostUsd: 23.48 };
  const free = { ...first.stops[1], estimatedCostUsd: 0 };
  const missing = { ...first.stops[2], estimatedCostUsd: null };
  const payload = { days: [{ ...first, stops: [priced, free, missing] }, ...fixture.days.slice(1)] };
  const originalInfo = console.info;
  const events: any[] = [];
  console.info = line => events.push(JSON.parse(line));
  try {
    await withStubbedProviders([compactReply(payload)], async urls => {
      const instrumented = globalThis.fetch;
      let request: any;
      globalThis.fetch = async (input, init) => {
        request = JSON.parse(String(init?.body));
        return instrumented(input, init);
      };
      const trip = await generateTripPlan({ ...highlandsBody, travelers: ['Adult A','Adult B'] });
      assert.equal(urls.length, 1);
      assert.equal(request.max_completion_tokens, 5300);
      assert.match(request.messages[0].content, /"required":\["title","lat","lng","estimatedCostUsd"\]/);
      assert.match(request.messages[1].content, /2 travelers/);
      assert.equal(trip.days[0].stops[0].estimatedCostUsd, 23.48);
      assert.equal(trip.days[0].stops[1].costEstimateAvailable, true);
      assert.equal(trip.days[0].stops[2].costEstimateAvailable, false);
    });
    assert.deepEqual(events.map(({costEstimateStops,freeStops,costUnknownStops,totalStops}) =>
      ({costEstimateStops,freeStops,costUnknownStops,totalStops})),
      [{costEstimateStops:2,freeStops:1,costUnknownStops:28,totalStops:30}]);
    assert.doesNotMatch(JSON.stringify(events), /23\.48|Adult A/);
  } finally { console.info = originalInfo; }
});

test('combined long-trip generation preserves place lookup fields and PR11 prices', async () => {
  const fixture = compactHighlands();
  const first = fixture.days[0];
  const priced = { ...first.stops[0], locationName: 'Petronas Towers', estimatedCostUsd: 18.5 };
  const supplied = { days: [{ ...first, stops: [priced, ...first.stops.slice(1)] }, ...fixture.days.slice(1)] };
  await withStubbedProviders([compactReply(supplied)], async urls => {
    const trip = await generateTripPlan(highlandsBody);
    assert.equal(urls.length, 1);
    assert.equal(trip.days.length, 10);
    assert.equal(trip.days[0].countryCode, 'MY');
    assert.equal(trip.days[0].stops[0].countryCode, 'MY');
    assert.equal(trip.days[0].stops[0].locationName, 'Petronas Towers');
    assert.equal(trip.days[0].stops[0].city, 'Kuala Lumpur');
    assert.equal(trip.days[0].stops[0].estimatedCostUsd, 18.5);
    assert.equal(trip.days[0].stops[0].costEstimateAvailable, true);
  });
});

test('compact regional plans inherit the day region for stops but reject an out-of-country day', async () => {
  const u = compactHighlands();
  const days = u.days.map(d => ({ ...d, city: 'Ubud', countryCode: 'ID', region: 'Bali' }));
  const outside = [{...days[0], city:'Bangkok',countryCode:'TH'}, ...days.slice(1)];
  await withStubbedProviders([compactReply({days: outside}), compactReply({days})], async urls => {
    const trip = await generateTripPlan({...highlandsBody, destination:'Bali'});
    assert.equal(urls.length, 2);
    assert.equal(trip.days[0].city, 'Ubud');
    assert.equal(trip.days[0].stops[0].countryCode, 'ID');
  });
});

test('first Cloudflare fallback accepts singular Genting input and canonical labels with a matching country qualifier', async () => {
  const result = compactHighlands();
  const days = result.days.map((day, i) => ({
    ...day, city: i < 6 ? 'Kuala Lumpur, Malaysia' : 'Genting Highlands (Malaysia)',
  }));
  await withStubbedProviders([
    Response.json({error:{code:'json_validate_failed'}},{status:400}),
    compactReply({days}),
  ], async urls => {
    const instrumented = globalThis.fetch;
    const outgoing: any[] = [];
    globalThis.fetch = async (input, init) => {
      outgoing.push(JSON.parse(String(init?.body)));
      return instrumented(input, init);
    };
    const trip = await generateTripPlan({...highlandsBody,destination:'Kuala Lumpur and Genting Highland'});
    assert.deepEqual(urls.map(url=>new URL(url).hostname),['api.groq.com','api.cloudflare.com']);
    assert.equal(trip.days.length,10);
    assert.equal(trip.days[0].city,'Kuala Lumpur');
    assert.equal(trip.days[9].city,'Genting Highlands');
    assert.match(outgoing[1].messages[1].content,/Named cities: Kuala Lumpur \| Genting Highlands/);
    assert.doesNotMatch(outgoing[1].messages[0].content,/"required":\["title","lat","lng","estimatedCostUsd"\]/);
    assert.equal(outgoing[1].max_tokens,6200);
  });
});

test('first Cloudflare fallback still rejects an unrelated city or a contradictory country qualifier', async () => {
  const good = compactHighlands();
  const wrongCity = {...good,days:good.days.map((day,i)=> i===9 ? {...day,city:'Langkawi'} : day)};
  const wrongCountry = {...good,days:good.days.map((day,i)=> i===9 ? {...day,city:'Genting Highlands, Thailand'} : day)};
  await withStubbedProviders([compactReply(wrongCity),compactReply(wrongCountry),compactReply(good)], async urls => {
    const trip = await generateTripPlan({...highlandsBody,destination:'Kuala Lumpur and Genting Highland'});
    assert.equal(urls.length,3);
    assert.equal(trip.days[9].city,'Genting Highlands');
  });
});

test('an invalid day array is diagnosed by type without logging provider content', async () => {
  const good=compactHighlands();
  const broken={...good,days:[good.days[0],['PRIVATE_DIAGNOSTIC_TEST'],...good.days.slice(2)]};
  const events: any[] = [];
  const original=console.warn;
  console.warn = line => events.push(JSON.parse(line));
  try {
    await withStubbedProviders([compactReply(broken),compactReply(good)],async () => {
      assert.equal((await generateTripPlan(highlandsBody)).days.length,10);
    });
    assert.equal(events[0].field,'$.days[1]');
    assert.equal(events[0].observedJsonType,'array');
    assert.doesNotMatch(JSON.stringify(events),/PRIVATE_DIAGNOSTIC_TEST/);
  } finally { console.warn=original; }
});
