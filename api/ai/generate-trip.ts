import { generateTripPlan, normalizeAiHttpError } from '../_lib/tripAi.js';

function parseBody(body: unknown): Record<string, any> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body as Record<string, any>;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const trip = await generateTripPlan(parseBody(req.body));
    return res.status(200).json({ trip });
  } catch (err) {
    console.error('Vercel /api/ai/generate-trip error:', err);
    const { statusCode, message } = normalizeAiHttpError(err, 'itinerary');
    return res.status(statusCode).json({ error: message });
  }
}
