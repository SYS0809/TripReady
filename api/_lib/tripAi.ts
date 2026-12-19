import process from 'node:process';
import { cityLabelForCountry, matchesRequestedPlaces, requestedPlaces } from './itineraryScope.js';

const DAY_COLORS = ['#FF385C', '#008A05', '#0071C2', '#D97706', '#7C3AED', '#0F766E'];
const OUTFIT_IMAGES = [
  '/src/assets/images/outfit_flatlay_city_1795947743812.jpg',
  '/src/assets/images/outfit_flatlay_resort_1795947743529.jpg',
  '/src/assets/images/outfit_flatlay_evening_1795947742949.jpg',
];

export class AiHttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function getMapsConfig() {
  const mapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  return { mapsApiKey };
}

const Type = { OBJECT: 'object', ARRAY: 'array', STRING: 'string', INTEGER: 'integer', NUMBER: 'number' } as const;

function getAIClient() {
  const primary = process.env.AI_PROVIDER || 'groq';
  if (!['groq', 'cloudflare'].includes(primary)) throw new AiHttpError(503, 'AI planning is not configured.');
  const groq = process.env.GROQ_API_KEY ? {
    provider: 'groq', apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
    url: 'https://api.groq.com/openai/v1/chat/completions'
  } : undefined;
  const cf = process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID ? {
    provider: 'cloudflare', apiKey: process.env.CLOUDFLARE_API_TOKEN,
    model: process.env.CLOUDFLARE_MODEL || '@cf/openai/gpt-oss-20b',
    url: 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID) + '/ai/v1/chat/completions'
  } : undefined;
  const providers = [primary === 'groq' ? groq : cf,
    primary === 'groq' && process.env.AI_FALLBACK_PROVIDER === 'cloudflare' ? cf : undefined]
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (!providers.length) throw new AiHttpError(503, 'AI planning is not configured. Please try again later.');
  return providers;
}

function schemaIssue(value: any, schema: any, path = '$'): string | undefined {
  if (value === null && schema.nullable === true) return;
  switch (schema.type) {
    case 'object':
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return path;
      for (const key of (schema.required || []) as string[]) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) return `${path}.${key}`;
      }
      for (const [key, child] of Object.entries(schema.properties || {})) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
        const issue = schemaIssue(value[key], child, `${path}.${key}`);
        if (issue) return issue;
      }
      return;
    case 'array':
      if (!Array.isArray(value)) return path;
      for (let i = 0; i < value.length; i++) {
        const issue = schemaIssue(value[i], schema.items, `${path}[${i}]`);
        if (issue) return issue;
      }
      return;
    case 'integer': return Number.isInteger(value) ? undefined : path;
    case 'number': return typeof value === 'number' && Number.isFinite(value) ? undefined : path;
    case 'string': return typeof value === 'string' ? undefined : path;
    default: return path;
  }
}

const GENERATION_BUDGET_MS = 52_000;
const MAX_RETRY_DELAY_MS = 1_500;
const MIN_RETRY_WINDOW_MS = 8_000;
const RETRYABLE_STATUS = [500, 502, 503, 504];

class ProviderError extends Error {
  constructor(
    public status: number,
    public code: string = 'unknown',
    public retryAfter: string | null = null,
  ) { super('AI provider request failed (' + status + ')'); }
}

function retryDelay(error: ProviderError): number | null {
  if (!RETRYABLE_STATUS.includes(error.status)) return null;
  if (error.retryAfter === null) return 350 + Math.floor(Math.random() * 300);
  const hint = error.retryAfter.trim();
  const delay = /^\d+$/.test(hint) ? Number(hint) * 1000 : Math.max(0, Date.parse(hint) - Date.now());
  return Number.isFinite(delay) && delay <= MAX_RETRY_DELAY_MS ? delay : null;
}

class ResponseValidationError extends AiHttpError {
  constructor(
    public readonly stage: 'finish_reason' | 'json_parse' | 'schema' | 'day_count' | 'day_date' |
      'stop_count' | 'stop_slot' | 'stop_coordinates' | 'stylist_shape',
    public readonly field: string,
    public readonly observedJsonType?: string,
  ) { super(502, 'AI returned an incomplete response.'); }
}

class DestinationMismatchError extends AiHttpError {
  constructor() { super(502, 'Destination mismatch'); }
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

type GenerationRequest = {
  contents: string;
  config: Record<string, any>;
  isValidJson?: (parsed: any) => boolean;
  normalize?: (parsed: any) => any;
  sanitizeOptional?: (parsed: any) => any;
  maxTokens: number;
  profile?: 'compact' | 'fallback_compact' | 'minimal';
  fallbackProfile?: GenerationRequest;
  compactRetry?: GenerationRequest;
  minRetryMs?: number;
};

async function generateContentWithRetry(providers: ReturnType<typeof getAIClient>, baseRequest: GenerationRequest) {
  const feature = baseRequest.config.responseSchema.type === 'array' ? 'stylist' : 'itinerary';
  const started = Date.now();
  let lastError: unknown;
  let fallbackReason = providers[0]?.provider !== (process.env.AI_PROVIDER || 'groq') ? 'primary_not_configured' : undefined;
  let retryReason: string | undefined;
  const attempts = [...providers];
  for (const [index, ai] of attempts.entries()) {
    const retry = index >= providers.length;
    const fallbackUsed = ai.provider !== (process.env.AI_PROVIDER || 'groq');
    const request = retry ? baseRequest.compactRetry ?? baseRequest :
      fallbackUsed ? baseRequest.fallbackProfile ?? baseRequest : baseRequest;
    const schema = request.config.responseSchema;
    const wrapped = schema.type === 'array';
    const outputSchema = wrapped
      ? { type: 'object', properties: { items: schema }, required: ['items'] }
      : schema;
    const attemptStarted = Date.now();
    let usage: any;
    let finishReason: string | undefined;
    const maxTokens = ai.provider === 'cloudflare' ? Math.min(8192, Math.max(request.maxTokens, wrapped ? 3072 : request.maxTokens + (request.profile ? 900 : 1500))) : request.maxTokens;
    try {
      const remaining = GENERATION_BUDGET_MS - (Date.now() - started);
      if (remaining <= 0) throw new AiHttpError(504, 'AI planning timed out.');
      const response = await fetch(ai.url, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + ai.apiKey, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(Math.min(remaining, providers.length > 1 && !fallbackUsed ? 25000 : 45000)),
        body: JSON.stringify({
          model: ai.model,
          messages: [
            { role: 'system', content: request.config.systemInstruction +
              '\nReturn only a JSON object matching this schema: ' + JSON.stringify(outputSchema) +
              '\nKeep descriptions concise; avoid redundant prose.' },
            { role: 'user', content: request.contents }
          ],
          response_format: { type: 'json_object' },
          ...(ai.provider === 'groq' ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }),
          ...(ai.provider === 'groq' && ai.model.startsWith('openai/gpt-oss-') ? { reasoning_effort: 'low' } : {}),
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const code = payload?.error?.code;
        const safeCode = ['json_validate_failed', 'invalid_json', 'length', 'context_length_exceeded', 'rate_limit_exceeded'].includes(code) ? code : 'unknown';
        throw new ProviderError(response.status, safeCode, response.headers.get('Retry-After'));
      }
      const result = await response.json();
      usage = result.usage;
      const choice = result.choices?.[0];
      finishReason = ['stop', 'length', 'content_filter', 'tool_calls'].includes(choice?.finish_reason) ? choice.finish_reason : 'unknown';
      if (choice?.finish_reason !== 'stop') throw new ResponseValidationError('finish_reason', '$');
      let envelope: any;
      try { envelope = JSON.parse(choice.message.content); }
      catch { throw new ResponseValidationError('json_parse', '$'); }
      const candidate = wrapped ? envelope?.items : envelope;
      const value = request.sanitizeOptional ? request.sanitizeOptional(candidate) : candidate;
      const issue = schemaIssue(value, schema, wrapped ? '$.items' : '$');
      if (issue) {
        const path = issue.replace(wrapped ? /^\$\.items/ : /^\$/, '');
        let observed = value;
        for (const key of path.match(/[A-Za-z_][A-Za-z_0-9]*|\d+/g) || []) {
          observed = observed?.[key];
        }
        const type = observed === null ? 'null' : Array.isArray(observed) ? 'array' : typeof observed;
        throw new ResponseValidationError('schema', issue, type);
      }
      const parsed = request.normalize ? request.normalize(value) : value;
      if (request.isValidJson && !request.isValidJson(parsed)) {
        throw new ResponseValidationError('stylist_shape', '$.items');
      }
      // Coverage only: no prices, trip text, or rejected model values in logs.
      const costCoverage = request.profile ? (() => {
        const stops: { estimatedCostUsd?: number }[] = parsed.days.flatMap((day: any) => day.stops);
        const estimated = stops.filter(stop => typeof stop.estimatedCostUsd === 'number');
        return {
          costEstimateStops: estimated.length,
          freeStops: estimated.filter(stop => stop.estimatedCostUsd === 0).length,
          costUnknownStops: stops.length - estimated.length,
          totalStops: stops.length,
        };
      })() : {};
      console.info(JSON.stringify({ event: 'ai_generation_completed', provider: ai.provider, model: ai.model,
        ...costCoverage,
        feature, generationProfile: request.profile || 'full', attemptNumber: index + 1, fallbackUsed, retry, retryReason: retry ? retryReason : undefined, finishReason, fallbackReason: fallbackUsed ? fallbackReason : undefined, maxCompletionTokens: maxTokens, durationMs: Date.now() - attemptStarted,
        inputTokens: tokenCount(usage?.prompt_tokens), outputTokens: tokenCount(usage?.completion_tokens), totalTokens: tokenCount(usage?.total_tokens), reasoningTokens: tokenCount(usage?.completion_tokens_details?.reasoning_tokens) }));
      return parsed;
    } catch (error) {
      lastError = error;
      const failureReason = error instanceof ProviderError ? `http_${error.status}` : error instanceof DestinationMismatchError ? 'destination_mismatch' : error instanceof ResponseValidationError && error.stage === 'json_parse' ? 'invalid_json' : error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name) ? 'timeout' : error instanceof AiHttpError ? 'invalid_or_incomplete_response' : 'network_or_unknown';
      if (!fallbackUsed) fallbackReason = failureReason;
      console.warn(JSON.stringify({ event: 'ai_generation_failed', provider: ai.provider, model: ai.model,
        feature, generationProfile: request.profile || 'full', attemptNumber: index + 1, fallbackUsed, retry, retryReason: retry ? retryReason : undefined, finishReason, providerErrorCode: error instanceof ProviderError ? error.code : undefined, failureReason, fallbackReason: fallbackUsed ? fallbackReason : undefined, maxCompletionTokens: maxTokens, durationMs: Date.now() - attemptStarted,
        status: error instanceof ProviderError ? error.status : error instanceof AiHttpError ? error.statusCode : undefined,
        validationStage: error instanceof ResponseValidationError ? error.stage : error instanceof DestinationMismatchError ? 'destination' : undefined,
        field: error instanceof ResponseValidationError ? error.field : error instanceof DestinationMismatchError ? '$.days' : undefined,
        observedJsonType: error instanceof ResponseValidationError ? error.observedJsonType : undefined,
        remainingMs: Math.max(0, GENERATION_BUDGET_MS - (Date.now() - started)),
        inputTokens: tokenCount(usage?.prompt_tokens), outputTokens: tokenCount(usage?.completion_tokens), totalTokens: tokenCount(usage?.total_tokens), reasoningTokens: tokenCount(usage?.completion_tokens_details?.reasoning_tokens) }));
      const formatError = error instanceof ResponseValidationError ||
        (error instanceof AiHttpError && error.statusCode === 502);
      const recoverableProviderFormatError = error instanceof ProviderError && error.status === 400 &&
        ['json_validate_failed', 'invalid_json', 'length'].includes(error.code);
      if (error instanceof ProviderError &&
          ![401, 402, 403, 404, 429, ...RETRYABLE_STATUS].includes(error.status) &&
          !recoverableProviderFormatError && !(error.status === 400 && error.code === 'context_length_exceeded')) {
        throw error;
      }

      // Switch providers first, then spend at most one retry on an incomplete result or transient HTTP error.
      // Mere network timeouts, quota, credentials, or configuration errors do not repeat on the same provider.
      if (!retry && index === providers.length - 1) {
        const delay = formatError || recoverableProviderFormatError ? 0 :
          error instanceof ProviderError ? retryDelay(error) : null;
        if (delay !== null && GENERATION_BUDGET_MS - (Date.now() - started) >= delay + (baseRequest.compactRetry?.minRetryMs ?? MIN_RETRY_WINDOW_MS)) {
          retryReason = recoverableProviderFormatError ? error.code : failureReason;
          if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
          attempts.push(ai);
        }
      }
    }
  }
  throw lastError || new AiHttpError(503, 'AI planning is temporarily unavailable.');
}

export function normalizeAiHttpError(
  error: unknown,
  feature: 'itinerary' | 'stylist',
): { statusCode: number; message: string } {
  const planner = feature === 'itinerary';
  const retry = planner ? 'Try again or choose Create starter trip.' : 'Try again with a shorter request.';
  if (error instanceof AiHttpError && error.statusCode === 400) {
    return { statusCode: 400, message: error.message };
  }
  if (error instanceof ProviderError && error.status === 429) {
    return { statusCode: 429, message: planner
      ? 'AI trip planning has reached its usage limit. Try again later or choose Create starter trip.'
      : 'AI Stylist has reached its usage limit. Your trip is unchanged. Try again later.' };
  }
  if ((error instanceof AiHttpError && error.statusCode === 504) ||
      (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))) {
    return { statusCode: 504, message: `The AI request took too long. ${retry}` };
  }
  if (error instanceof DestinationMismatchError) {
    return { statusCode: 502, message: "We couldn't generate an itinerary matching your requested destinations. Try again or choose Create starter trip." };
  }
  if (error instanceof SyntaxError || (error instanceof AiHttpError && error.statusCode === 502) ||
      (error instanceof ProviderError && error.status === 400 &&
        ['json_validate_failed', 'invalid_json', 'length', 'context_length_exceeded'].includes(error.code))) {
    return { statusCode: 502, message: `The AI returned an incomplete result. ${retry}` };
  }
  return { statusCode: 503, message: planner
    ? 'AI trip planning is temporarily unavailable. Try again later or choose Create starter trip.'
    : 'AI Stylist is temporarily unavailable. Your trip is unchanged. Try again later.' };
}

function hasValidStopCoordinates(stop: any): boolean {
  return Number.isFinite(stop?.lat) && Math.abs(stop.lat) <= 90 &&
    Number.isFinite(stop?.lng) && Math.abs(stop.lng) <= 180;
}

export async function generateTripPlan(body: Record<string, any>) {
  const {
    destination,
    startDate,
    endDate,
    travelers,
    styleVibe,
    budgetCapUsd,
    currency,
  } = body ?? {};

  if (!destination || typeof destination !== 'string' || !destination.trim()) {
    throw new AiHttpError(400, 'Destination is required.');
  }
  if (!startDate || !endDate) {
    throw new AiHttpError(400, 'Start date and end date are required.');
  }

  const travelerNames: string[] =
    Array.isArray(travelers) && travelers.length > 0
      ? travelers.map((t: unknown) => String(t).trim()).filter(Boolean)
      : ['Alshu', 'Rhea'];

  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
      start.toISOString().slice(0, 10) !== startDate || end.toISOString().slice(0, 10) !== endDate) {
    throw new AiHttpError(400, 'Enter valid start and end dates.');
  }
  const diffDays = (end.getTime() - start.getTime()) / 86400000 + 1;
  if (diffDays < 1 || diffDays > 10) throw new AiHttpError(400, 'Choose a trip of 1 to 10 days.');
  const scope = requestedPlaces(destination);
  if (!scope.cities.size && !scope.countries.size && !scope.regions.size) throw new AiHttpError(400, 'Enter at least one city or country.');
  const ai = getAIClient();
  const cityScope = [...scope.cities.values()].join(' | ');
  const countryScope = [...scope.countries].join(' | ');
  const regionScope = [...scope.regions.values()].join(' | ');

  const prompt = `Create a realistic, detailed ${diffDays}-day travel plan for ${destination.trim()} from ${startDate} to ${endDate} for ${travelerNames.join(', ')}.
Style vibe: ${styleVibe || 'Editorial cultural & culinary exploration'}.
Total group budget cap: ${Number(budgetCapUsd) || 2800} USD.
Requirements:
- Use consecutive ISO dates starting on the requested start date.
- Explicit city names: ${cityScope || 'none; choose cities in the named countries'}. Explicit country codes: ${countryScope || 'none; use each requested city’s country'}. If cities are named, repeat those exact names in city fields and don't add other cities. Cover all explicitly requested cities if there are enough days.
- Named regions: ${regionScope || 'none'}. If provided, use the exact region field on each day or stop inside it and give the actual city. If both cities and regions are named, use only the named cities or places inside the named regions.
- For every day and stop, supply its city and two-letter countryCode. Do not add locations outside the destination, including on day trips.
- Every itinerary stop MUST have accurate real-world latitude and longitude coordinates (lat, lng) in ${destination.trim()}.
- Include exactly three stops per day: Morning, Afternoon, Evening. Use short transit notes and estimated USD costs.
- Pair each day with a weather forecast and a weather-aware outfit (top, bottom, footwear, outerwear, accessory) plus specific local cultural/venue dress-code rules.
- Include categorized packing items, 4 shoppable missing gear items (from Amazon, Uniqlo, Myntra, or Decathlon), realistic flight/stay/activity bookings with sample PNR codes, required travel documents, and planned budget expenses.
- Use short phrases, not paragraphs; 6–10 packing items, 3–4 sample bookings, 3–5 documents and 5–7 budget entries. Do not omit required fields.`;

  const dateFor = (i: number) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
  const slots = ['Morning', 'Afternoon', 'Evening'];
  const validatePlan = (parsed: any) => {
    if (parsed.days.length !== diffDays) throw new ResponseValidationError('day_count', '$.days');
    for (const [i, day] of parsed.days.entries()) {
      const path = `$.days[${i}]`;
      if (day.dayNumber !== i + 1 || day.date !== dateFor(i)) throw new ResponseValidationError('day_date', path + '.date');
      if (day.stops.length !== 3) throw new ResponseValidationError('stop_count', path + '.stops');
      const badStop = day.stops.findIndex((stop: any) => !hasValidStopCoordinates(stop));
      if (badStop >= 0) throw new ResponseValidationError('stop_coordinates', `${path}.stops[${badStop}]`);
      if (!slots.every(block => day.stops.some((stop: any) => stop.timeBlock === block))) {
        throw new ResponseValidationError('stop_slot', path + '.stops');
      }
    }
    if (!matchesRequestedPlaces(scope, parsed.days)) throw new DestinationMismatchError();
    return true;
  };

  const validEstimate = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const makeCompact = (minimal: boolean, fallback = false): GenerationRequest => ({
    profile: fallback ? 'fallback_compact' : minimal ? 'minimal' : 'compact',
    minRetryMs: diffDays >= 8 ? 24_000 : 16_000,
    maxTokens: Math.min(minimal && !fallback ? 4500 : 5400, (minimal && !fallback ? 1450 : 1650) + diffDays * (minimal && !fallback ? 275 : 365)),
    contents: `Plan exactly ${diffDays} consecutive days for ${destination.trim()} from ${startDate} to ${endDate}.
Travel style: ${String(styleVibe || "Leisure sightseeing").slice(0, 140)}.
Named cities: ${cityScope || 'none'}; country codes: ${countryScope || 'use the requested cities’ countries'}.
${regionScope ? `Named regions: ${regionScope}. Use an exact named region for its days and regional stops; use null on a day in an explicit city outside those regions. Do not add cities outside the requested cities or named regions.` : ''}
Use only those places. Cover every named city if there are enough days. Return exactly ${diffDays} day objects in the days array (never a raw array, null, or a string in place of a day). Each day object must have its own city, countryCode and stops array. Group the trip into consecutive city blocks and include each named city as a day or stop. Each day needs exactly three actual attractions in morning, afternoon, evening order. Use short names and finite latitude and longitude. Supply city and countryCode on days; on a stop give city/countryCode only if different from the day. Do not add dates, time labels, bookings, weather forecasts, or commentary. ${minimal || fallback ? 'Return only the required keys unless you know a reasonable group admission cost in USD. In that case, you may add the numeric estimatedCostUsd to the stop; zero is only for known free activities.' : `For EVERY stop, include estimatedCostUsd. Give a rough USD total for admission or the activity itself for all ${travelerNames.length} travelers when typical pricing is known. Use a single number: 0 means genuinely free, a positive number is an estimate, and null means insufficient information. Do not omit the key; do not treat unknown as free. Keep all text short.`}`,
    config: {
      systemInstruction: 'Return a small valid JSON itinerary. Never add cities outside the requested scope.',
      responseSchema: {
        type: Type.OBJECT, required: ['days'], properties: {
          days: { type: Type.ARRAY, items: {
            type: Type.OBJECT, required: ['city', 'countryCode', 'stops', ...(scope.regions.size ? ['region'] : [])], properties: {
              city: { type: Type.STRING }, countryCode: { type: Type.STRING },
              ...(scope.regions.size ? { region: { type: Type.STRING, nullable: true } } : {}),
              ...(!minimal ? { headline: { type: Type.STRING } } : {}),
              stops: { type: Type.ARRAY, items: {
                type: Type.OBJECT, required: ['title', 'lat', 'lng', ...(!minimal && !fallback ? ['estimatedCostUsd'] : [])], properties: {
                  title: { type: Type.STRING }, lat: { type: Type.NUMBER }, lng: { type: Type.NUMBER },
                  city: { type: Type.STRING }, countryCode: { type: Type.STRING },
                  ...(scope.regions.size ? { region: { type: Type.STRING, nullable: true } } : {}),
                  ...(!minimal || fallback ? { locationName: { type: Type.STRING } } : {}),
                  estimatedCostUsd: { type: Type.NUMBER, nullable: true },
                },
              } },
            },
          } },
        },
      },
    },
    // Optional prices cannot reject an otherwise valid itinerary.
    sanitizeOptional: (value) => {
      if (!Array.isArray(value?.days)) return value;
      return { ...value, days: value.days.map((day: any) => {
        if (!Array.isArray(day?.stops)) return day;
        return { ...day, stops: day.stops.map((stop: any) => {
          if (!stop || typeof stop !== 'object' || Array.isArray(stop) ||
              validEstimate(stop.estimatedCostUsd)) return stop;
          return { ...stop, estimatedCostUsd: null };
        }) };
      }) };
    },
    normalize: (value) => ({
      compact: true,
      days: value.days.map((day: any, i: number) => ({
        dayNumber: day.dayNumber ?? i + 1, date: day.date ?? dateFor(i),
        city: day.city, countryCode: day.countryCode, region: day.region,
        headline: !minimal ? day.headline : undefined,
        stops: day.stops.map((stop: any, j: number) => ({
          title: stop.title, locationName: ((!minimal || fallback) && stop.locationName) || stop.title,
          lat: stop.lat, lng: stop.lng, city: stop.city ?? day.city, countryCode: stop.countryCode ?? day.countryCode,
          region: stop.region === undefined ? day.region : stop.region,
          timeBlock: stop.timeBlock ?? slots[j], timeLabel: ['10:00 AM', '02:00 PM', '07:00 PM'][j],
          transitNote: 'Check local travel time.',
          estimatedCostUsd: validEstimate(stop.estimatedCostUsd) ? stop.estimatedCostUsd : undefined,
        })),
      })),
    }),
    isValidJson: validatePlan,
  });
  const compactRetry = makeCompact(true);
  const richRequest: GenerationRequest = {
    contents: prompt,
    maxTokens: Math.min(7000, 1800 + diffDays * 600),
    isValidJson: validatePlan,
    config: {
      systemInstruction:
        'You are TripReady, an expert travel concierge, wardrobe stylist, and budget planner. Return clean, accurate JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        required: [
          'title',
          'destination',
          'days',
          'packingItems',
          'shoppingItems',
          'bookings',
          'documents',
          'expenses',
        ],
        properties: {
          title: { type: Type.STRING },
          destination: { type: Type.STRING },
          days: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['dayNumber', 'date', 'city', 'countryCode', 'headline', 'weather', 'stops', 'outfit'],
              properties: {
                dayNumber: { type: Type.INTEGER },
                date: { type: Type.STRING },
                city: { type: Type.STRING },
                countryCode: { type: Type.STRING },
                region: { type: Type.STRING },
                headline: { type: Type.STRING },
                weather: {
                  type: Type.OBJECT,
                  required: [
                    'condition',
                    'highC',
                    'lowC',
                    'rainChancePct',
                    'humidityPct',
                    'summary',
                  ],
                  properties: {
                    condition: { type: Type.STRING },
                    highC: { type: Type.NUMBER },
                    lowC: { type: Type.NUMBER },
                    rainChancePct: { type: Type.INTEGER },
                    humidityPct: { type: Type.INTEGER },
                    summary: { type: Type.STRING },
                  },
                },
                stops: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: [
                      'timeBlock',
                      'timeLabel',
                      'title',
                      'category',
                      'locationName',
                      'city',
                      'countryCode',
                      'lat',
                      'lng',
                      'transitNote',
                      'estimatedCostUsd',
                    ],
                    properties: {
                      timeBlock: {
                        type: Type.STRING,
                        description: "Must be 'Morning', 'Afternoon', or 'Evening'.",
                      },
                      timeLabel: { type: Type.STRING },
                      title: { type: Type.STRING },
                      category: { type: Type.STRING },
                      locationName: { type: Type.STRING },
                      city: { type: Type.STRING },
                      countryCode: { type: Type.STRING },
                      region: { type: Type.STRING },
                      lat: { type: Type.NUMBER },
                      lng: { type: Type.NUMBER },
                      transitNote: { type: Type.STRING },
                      estimatedCostUsd: { type: Type.NUMBER },
                      notes: { type: Type.STRING },
                    },
                  },
                },
                outfit: {
                  type: Type.OBJECT,
                  required: [
                    'title',
                    'vibe',
                    'top',
                    'bottom',
                    'footwear',
                    'outerwear',
                    'accessory',
                    'dressCodeRule',
                  ],
                  properties: {
                    title: { type: Type.STRING },
                    vibe: { type: Type.STRING },
                    top: { type: Type.STRING },
                    bottom: { type: Type.STRING },
                    footwear: { type: Type.STRING },
                    outerwear: { type: Type.STRING },
                    accessory: { type: Type.STRING },
                    dressCodeRule: { type: Type.STRING },
                  },
                },
              },
            },
          },
          packingItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['name', 'category', 'quantity', 'assignee'],
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                quantity: { type: Type.INTEGER },
                assignee: { type: Type.STRING },
                linkedDayNumber: { type: Type.INTEGER },
              },
            },
          },
          shoppingItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: [
                'name',
                'retailer',
                'priceUsd',
                'linkedDayNumber',
                'assignee',
                'productNote',
              ],
              properties: {
                name: { type: Type.STRING },
                retailer: { type: Type.STRING },
                priceUsd: { type: Type.NUMBER },
                linkedDayNumber: { type: Type.INTEGER },
                assignee: { type: Type.STRING },
                productNote: { type: Type.STRING },
              },
            },
          },
          bookings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: [
                'title',
                'category',
                'provider',
                'pnrCode',
                'checkInLabel',
                'checkOutLabel',
                'location',
                'status',
                'costUsd',
              ],
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                provider: { type: Type.STRING },
                pnrCode: { type: Type.STRING },
                checkInLabel: { type: Type.STRING },
                checkOutLabel: { type: Type.STRING },
                location: { type: Type.STRING },
                status: { type: Type.STRING },
                costUsd: { type: Type.NUMBER },
              },
            },
          },
          documents: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['title', 'subtitle', 'requiredFor', 'dueLabel', 'assignee'],
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                requiredFor: { type: Type.STRING },
                dueLabel: { type: Type.STRING },
                assignee: { type: Type.STRING },
              },
            },
          },
          expenses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['title', 'category', 'plannedUsd', 'actualUsd', 'paidBy'],
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                plannedUsd: { type: Type.NUMBER },
                actualUsd: { type: Type.NUMBER },
                paidBy: { type: Type.STRING },
                dayNumber: { type: Type.INTEGER },
              },
            },
          },
        },
      },
    },
  };
  const raw = await generateContentWithRetry(ai, {
    ...(diffDays >= 8 ? { ...makeCompact(false), fallbackProfile: makeCompact(true, true) } : richRequest),
    compactRetry,
  });

  const slugBase = destination
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const slug = `${slugBase || 'custom-trip'}-${Date.now().toString().slice(-4)}`;

  const companions = travelerNames.map((name, i) => ({
    id: `comp-${i}-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    name,
    role: i === 0 ? 'Organizer' : 'Companion',
    initials: name.slice(0, 2).toUpperCase(),
    avatarColor: DAY_COLORS[i % DAY_COLORS.length],
  }));

  const days = (Array.isArray(raw.days) ? raw.days : []).map(
    (d: Record<string, any>, idx: number) => ({
      id: `day-${idx + 1}`,
      dayNumber: d.dayNumber || idx + 1,
      date: d.date || startDate,
      city: cityLabelForCountry(d.city, d.countryCode) || destination,
      countryCode: d.countryCode.trim().toUpperCase(),
      headline: d.headline || `Day ${idx + 1} in ${d.city || destination}`,
      color: DAY_COLORS[idx % DAY_COLORS.length],
      heroImageUrl: '',
      weather: raw.compact ? {
        forecastAvailable: false, condition: 'Forecast not checked', highC: 0, lowC: 0,
        rainChancePct: 0, humidityPct: 0, summary: 'Check a local forecast before departure.',
      } : {
        condition: d.weather?.condition || 'Partly Cloudy',
        highC: Number(d.weather?.highC) || 26,
        lowC: Number(d.weather?.lowC) || 19,
        rainChancePct: Number(d.weather?.rainChancePct) || 20,
        humidityPct: Number(d.weather?.humidityPct) || 65,
        summary: d.weather?.summary || 'Pleasant travel conditions.',
      },
      stops: (Array.isArray(d.stops) ? d.stops : []).map(
        (s: Record<string, any>, sIdx: number) => ({
          id: `stop-${idx + 1}-${sIdx + 1}-${Date.now().toString().slice(-3)}`,
          timeBlock:
            s.timeBlock === 'Afternoon' || s.timeBlock === 'Evening'
              ? s.timeBlock
              : 'Morning',
          timeLabel: s.timeLabel || '10:00 AM',
          title: s.title || 'Explore neighborhood',
          category: ['Landmark', 'Food', 'Stay', 'Transit', 'Nature', 'Activity'].includes(
            s.category
          )
            ? s.category
            : 'Activity',
          locationName: s.locationName || destination,
          city: cityLabelForCountry(s.city, s.countryCode) || d.city,
          countryCode: s.countryCode.trim().toUpperCase(),
          lat: s.lat,
          lng: s.lng,
          transitNote: s.transitNote || 'Short taxi or walk',
          estimatedCostUsd: raw.compact ? s.estimatedCostUsd ?? 0 : Number(s.estimatedCostUsd) || 35,
          ...(raw.compact ? { costEstimateAvailable: validEstimate(s.estimatedCostUsd) } : {}),
          notes: s.notes || '',
        })
      ),
      outfit: {
        id: `outfit-day-${idx + 1}`,
        title: d.outfit?.title || `Day ${idx + 1} ${raw.compact ? "Starter Outfit" : "Curated Look"}`,
        vibe: d.outfit?.vibe || styleVibe || 'Smart Casual',
        top: d.outfit?.top || 'Breathable linen shirt',
        bottom: d.outfit?.bottom || 'Tailored cotton trousers',
        footwear: d.outfit?.footwear || 'Cushioned walking sneakers',
        outerwear: d.outfit?.outerwear || 'Packable light shell',
        accessory: d.outfit?.accessory || 'Sunglasses + crossbody sling',
        dressCodeRule:
          d.outfit?.dressCodeRule || 'Comfortable layers suitable for walking.',
        imageUrl: OUTFIT_IMAGES[idx % OUTFIT_IMAGES.length],
        finalized: false,
      },
    })
  );

  return {
    id: slug,
    slug,
    title: raw.title || `${destination} Escape`,
    destination: destination.trim(),
    startDate,
    endDate,
    styleVibe: styleVibe || 'Editorial & Curated',
    coverImageUrl: '',
    budgetCapUsd: Number(budgetCapUsd) || 2800,
    displayCurrency: currency || 'USD',
    companions,
    days,
    packingItems: (Array.isArray(raw.packingItems) ? raw.packingItems : []).map(
      (p: Record<string, any>, idx: number) => ({
        id: `pk-ai-${idx + 1}`,
        name: p.name || 'Travel essential',
        category: [
          'Clothing',
          'Footwear',
          'Tech & Gear',
          'Toiletries',
          'Documents & Money',
        ].includes(p.category)
          ? p.category
          : 'Clothing',
        quantity: Number(p.quantity) || 1,
        assignee: p.assignee || travelerNames[0],
        packed: false,
        linkedDayNumber: Number(p.linkedDayNumber) || undefined,
      })
    ),
    shoppingItems: (Array.isArray(raw.shoppingItems) ? raw.shoppingItems : []).map(
      (sh: Record<string, any>, idx: number) => ({
        id: `sh-ai-${idx + 1}`,
        name: sh.name || 'Travel gear',
        retailer: ['Amazon', 'Uniqlo', 'Myntra', 'Decathlon'].includes(sh.retailer)
          ? sh.retailer
          : 'Amazon',
        priceUsd: Number(sh.priceUsd) || 35,
        linkedDayNumber: Number(sh.linkedDayNumber) || 1,
        assignee: sh.assignee || travelerNames[0],
        purchased: false,
        productNote: sh.productNote || 'Recommended for trip weather & activities.',
      })
    ),
    bookings: (Array.isArray(raw.bookings) ? raw.bookings : []).map(
      (b: Record<string, any>, idx: number) => ({
        id: `bk-ai-${idx + 1}`,
        title: b.title || 'Reservation',
        category: ['Flight', 'Stay', 'Transfer', 'Activity'].includes(b.category)
          ? b.category
          : 'Activity',
        provider: b.provider || 'Local Partner',
        pnrCode: b.pnrCode || `TR-${1000 + idx}`,
        checkInLabel: b.checkInLabel || startDate,
        checkOutLabel: b.checkOutLabel || endDate,
        location: b.location || destination,
        status: ['Confirmed', 'Pending', 'Researching'].includes(b.status)
          ? b.status
          : 'Researching',
        costUsd: Number(b.costUsd) || 120,
      })
    ),
    documents: (Array.isArray(raw.documents) ? raw.documents : []).map(
      (doc: Record<string, any>, idx: number) => ({
        id: `doc-ai-${idx + 1}`,
        title: doc.title || 'Passport & Visa Check',
        subtitle: doc.subtitle || 'Verify validity and digital backups',
        requiredFor: doc.requiredFor || destination,
        dueLabel: doc.dueLabel || 'Before departure',
        completed: false,
        assignee: doc.assignee || 'Shared',
      })
    ),
    expenses: (Array.isArray(raw.expenses) ? raw.expenses : []).map(
      (e: Record<string, any>, idx: number) => ({
        id: `exp-ai-${idx + 1}`,
        title: e.title || 'Trip Item',
        category: [
          'Flights',
          'Stays',
          'Food',
          'Activities',
          'Gear & Shopping',
          'Transit',
        ].includes(e.category)
          ? e.category
          : 'Activities',
        plannedUsd: Number(e.plannedUsd) || 100,
        actualUsd: Number(e.actualUsd) || 0,
        paidBy: travelerNames.includes(e.paidBy) ? e.paidBy : travelerNames[0],
        splitAmong: travelerNames,
        dayNumber: Number(e.dayNumber) || undefined,
        status: Number(e.actualUsd) > 0 ? 'Actual' : 'Planned',
      })
    ),
  };
}

export async function generateStylistSuggestions(body: Record<string, any>) {
  const { destination, dayNumber, city, weather, outfit, requestPrompt, existingPacking } =
    body ?? {};

  if (!requestPrompt || typeof requestPrompt !== 'string') {
    throw new AiHttpError(400, 'Stylist prompt is required.');
  }

  const ai = getAIClient();
  const prompt = `You are a travel wardrobe stylist and packing gear specialist.
Destination: ${destination || 'Malaysia'} (Day ${dayNumber || 1}: ${city || ''})
Weather forecast: ${JSON.stringify(weather || {})}
Current outfit for Day ${dayNumber || 1}: ${JSON.stringify(outfit || {})}
Already packed items: ${Array.isArray(existingPacking) ? existingPacking.join(', ') : 'standard basics'}

User request: "${requestPrompt}"

Return exactly 2 concise actionable suggestions. For outfit_swap include only outfitPatch with all required fields; for missing_gear include only gearItem with all required fields. Do not use null for optional fields. Suggestions: a mix of 'outfit_swap' (updating top/bottom/footwear/outerwear/accessory/dressCodeRule for Day ${dayNumber || 1}) and 'missing_gear' (shoppable gear items from Amazon, Uniqlo, Myntra, or Decathlon with realistic USD prices).`;

  const items = await generateContentWithRetry(ai, {
    contents: prompt,
    maxTokens: 1536,
    isValidJson: (parsed) =>
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((s: any) => Boolean(s?.title?.trim() && s?.rationale?.trim() &&
        (s.type === 'outfit_swap'
          ? s.outfitPatch && !s.gearItem && s.dayNumber === (Number(dayNumber) || 1)
          : s.type === 'missing_gear' && s.gearItem && !s.outfitPatch))),
    config: {
      systemInstruction:
        'Provide concise, practical, weather-accurate outfit swaps and packable gear recommendations in JSON.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: ['type', 'dayNumber', 'title', 'rationale'],
          properties: {
            type: {
              type: Type.STRING,
              description: "Must be 'outfit_swap' or 'missing_gear'.",
            },
            dayNumber: { type: Type.INTEGER },
            title: { type: Type.STRING },
            rationale: { type: Type.STRING },
            outfitPatch: {
              type: Type.OBJECT,
              required: ['title', 'top', 'bottom', 'footwear', 'outerwear', 'dressCodeRule'],
              properties: {
                title: { type: Type.STRING },
                top: { type: Type.STRING },
                bottom: { type: Type.STRING },
                footwear: { type: Type.STRING },
                outerwear: { type: Type.STRING },
                accessory: { type: Type.STRING },
                dressCodeRule: { type: Type.STRING },
              },
            },
            gearItem: {
              type: Type.OBJECT,
              required: ['name', 'retailer', 'priceUsd', 'productNote', 'category'],
              properties: {
                name: { type: Type.STRING },
                retailer: { type: Type.STRING },
                priceUsd: { type: Type.NUMBER },
                productNote: { type: Type.STRING },
                category: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  return (Array.isArray(items) ? items : []).map((s: Record<string, any>, idx: number) => ({
    id: `sty-${Date.now()}-${idx}`,
    type: s.type === 'missing_gear' ? 'missing_gear' : 'outfit_swap',
    dayNumber: Number(s.dayNumber) || Number(dayNumber) || 1,
    title: s.title || 'Stylist Recommendation',
    rationale: s.rationale || '',
    outfitPatch: s.outfitPatch || undefined,
    gearItem: s.gearItem
      ? {
          name: s.gearItem.name || 'Packable Rain Layer',
          retailer: ['Amazon', 'Uniqlo', 'Myntra', 'Decathlon'].includes(s.gearItem.retailer)
            ? s.gearItem.retailer
            : 'Uniqlo',
          priceUsd: Number(s.gearItem.priceUsd) || 39,
          productNote: s.gearItem.productNote || '',
          category: [
            'Clothing',
            'Footwear',
            'Tech & Gear',
            'Toiletries',
            'Documents & Money',
          ].includes(s.gearItem.category)
            ? s.gearItem.category
            : 'Clothing',
        }
      : undefined,
  }));
}
