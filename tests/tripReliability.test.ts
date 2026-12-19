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
      city: 'Nanyuki', headline: 'Explore',
      weather: { condition: 'Clear', highC: 20, lowC: 10, rainChancePct: 0, humidityPct: 40, summary: 'Clear' },
      outfit: { title: 'Layers', vibe: 'Casual', top: 'Shirt', bottom: 'Trousers', footwear: 'Shoes',
        outerwear: 'Jacket', accessory: 'Hat', dressCodeRule: 'None' },
      stops: ['Morning', 'Afternoon', 'Evening'].map(timeBlock => ({
        timeBlock, timeLabel: '10:00', title: 'Explore Nanyuki', category: 'Activity',
        locationName: 'Nanyuki', lat, lng, transitNote: 'Walk', estimatedCostUsd: 5,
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

test('rejects the itinerary if both providers return out-of-range coordinates', async () => {
  await withStubbedProviders([reply(plan(91, 37)), reply(plan(0, 181))], async urls => {
    await assert.rejects(generateTripPlan(body), { statusCode: 502 });
    assert.equal(urls.length, 2);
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
