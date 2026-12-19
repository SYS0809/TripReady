import { generateStylistSuggestions, normalizeAiHttpError } from '../_lib/tripAi.js';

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
    const suggestions = await generateStylistSuggestions(parseBody(req.body));
    return res.status(200).json({ suggestions });
  } catch (err) {
    console.error('Vercel /api/ai/stylist error:', err);
    const { statusCode, message } = normalizeAiHttpError(err, 'stylist');
    return res.status(statusCode).json({ error: message });
  }
}
