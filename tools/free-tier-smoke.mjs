// Owner-run only. This harness never ships as an API route or runs in CI.
import { setTimeout as sleep } from 'node:timers/promises';
const e = process.env;
const enough = (name, minimum) => /^\d+$/.test(e[name] || '') && Number(e[name]) >= minimum;
if (process.argv.slice(2).join(' ') !== '--run --both-accounts-free' || e.CI || e.VERCEL ||
    e.NODE_ENV === 'production' || !enough('SMOKE_GROQ_REQUESTS_LEFT', 10) ||
    !enough('SMOKE_GROQ_TOKENS_LEFT', 80000) || !enough('SMOKE_CF_NEURONS_LEFT', 3500) ||
    !e.GROQ_API_KEY || !e.CLOUDFLARE_API_TOKEN || !/^[a-f0-9]{32}$/i.test(e.CLOUDFLARE_ACCOUNT_ID || '')) {
  console.error('No requests sent. Confirm both accounts are Free, quota remains, and load test credentials locally. See docs/pr10-verification.md.');
  process.exit(2);
}
const models = { groq: 'openai/gpt-oss-20b', cloudflare: '@cf/openai/gpt-oss-20b' };
Object.assign(e, { AI_PROVIDER: 'groq', AI_FALLBACK_PROVIDER: 'cloudflare', GROQ_MODEL: models.groq, CLOUDFLARE_MODEL: models.cloudflare });
const { generateTripPlan, generateStylistSuggestions } = await import('../api/_lib/tripAi.ts');
const fetchOriginal = globalThis.fetch;
const originalInfo = console.info, originalWarn = console.warn;
console.info = console.warn = () => {};
const n = v => Number.isSafeInteger(v) && v >= 0 ? v : null;
const prompts = ['What packable gear should I carry for rain?', 'Suggest a rainy-day outfit for Genting Highlands.',
  'What footwear works for a day of sightseeing?', 'Which tropical essentials am I missing?', 'Improve my warm-weather outfit.'];
const matrix = [
  ...[1,3,5,7,10].map(days => ({ days })), ...prompts.map(prompt => ({ prompt })),
  { days: 10, fallback: true }, { prompt: prompts[1], fallback: true }, { prompt: prompts[1], fallback: true, retry: true },
];
try {
  for (const [index, test] of matrix.entries()) {
    const started = performance.now(), attempts = [];
    const expected = test.fallback ? 'cloudflare' : 'groq';
    let real = 0;
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const provider = url.origin === 'https://api.groq.com' && url.pathname === '/openai/v1/chat/completions' ? 'groq'
        : url.origin === 'https://api.cloudflare.com' &&
          url.pathname === '/client/v4/accounts/' + e.CLOUDFLARE_ACCOUNT_ID + '/ai/v1/chat/completions' ? 'cloudflare' : null;
      if (!provider || url.username || url.password || url.search || url.hash) throw Error('Unexpected endpoint');
      const attempt = { provider, model: models[provider], attempt: attempts.length + 1 };
      attempts.push(attempt);
      if (test.fallback && (provider === 'groq' || test.retry && attempts.length === 2)) {
        Object.assign(attempt, { synthetic: true, status: 503 });
        return Response.json({}, { status: 503, headers: { 'Retry-After': '0' } });
      }
      if (provider !== expected || real) {
        Object.assign(attempt, { synthetic: true, status: 429 });
        return Response.json({}, { status: 429 });
      }
      real++;
      const sentAt = performance.now();
      const response = await fetchOriginal(input, { ...init, redirect: 'error' });
      const usage = response.ok ? (await response.clone().json().catch(() => null))?.usage : null;
      const inputTokens = n(usage?.prompt_tokens), outputTokens = n(usage?.completion_tokens);
      Object.assign(attempt, { synthetic: false, status: response.status, latencyMs: Math.round(performance.now()-sentAt),
        inputTokens, outputTokens, totalTokens: n(usage?.total_tokens),
        reasoningTokens: n(usage?.completion_tokens_details?.reasoning_tokens),
        estimatedNeurons: provider === 'cloudflare' && inputTokens !== null && outputTokens !== null
          ? Math.round((inputTokens * 0.018182 + outputTokens * 0.027273) * 100) / 100 : null });
      return response;
    };
    const destination = 'Kuala Lumpur and Genting Highlands, Malaysia';
    let ok = false;
    try {
      if (test.days) {
        const startDate = new Date(Date.now() + 30 * 864e5).toISOString().slice(0,10);
        const endDate = new Date(Date.parse(startDate) + (test.days-1)*864e5).toISOString().slice(0,10);
        const result = await generateTripPlan({ destination, startDate, endDate, travelers: ['Adult 1','Adult 2'], styleVibe: 'Leisure and culture' });
        ok = result.days.length === test.days && result.days.every(day => day.stops.length === 3);
      } else {
        const result = await generateStylistSuggestions({ destination, city: 'Genting Highlands', dayNumber: 2,
          weather: {condition:'Rain', highC:26}, requestPrompt: test.prompt });
        ok = result.length === 2;
      }
      ok &&= real === 1 && attempts.length === (test.retry ? 3 : test.fallback ? 2 : 1);
    } catch { ok = false; }
    process.stdout.write(JSON.stringify({ case: index+1, days: test.days, fallback: Boolean(test.fallback),
      retry: Boolean(test.retry), ok, latencyMs: Math.round(performance.now()-started), attempts })+'\n');
    if (!ok) {
      process.exitCode = 1;
      break;
    }
    if (index < matrix.length-1) await sleep(65000);
  }
} finally {
  globalThis.fetch = fetchOriginal;
  console.info = originalInfo;
  console.warn = originalWarn;
}
