import { GoogleGenAI } from '@google/genai';

// Only the protected Vercel preview may make paid image requests during testing.
export default async function handler(req: any, res: any) {
  if (req.method === 'GET') return res.status(200).json({ enabled: process.env.VERCEL_ENV === 'preview' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (process.env.VERCEL_ENV !== 'preview') return res.status(403).json({ error: 'Image generation is available only in the protected preview.' });
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body ?? {};
  const { provider, profile, style, city, weather, top, bottom, footwear, outerwear, accessory } = body;
  if (!['gemini', 'free'].includes(provider) || !['men', 'women'].includes(profile) || !['classic', 'casual', 'modest'].includes(style) || [city, weather, top, bottom, footwear, outerwear, accessory].some((v) => typeof v !== 'string' || v.length > 250)) {
    return res.status(400).json({ error: 'Invalid outfit details.' });
  }
  const coverage = style === 'modest' ? 'All garments are opaque, loose and cover shoulders, arms and legs. No short sleeves, shorts, or low necklines.' : '';
  const prompt = `Photorealistic overhead catalog photo of ONE complete ${profile} ${style} travel outfit, laid flat on a plain light neutral background. Arrange all items separately, fully visible with space between them; do not overlap, crop, duplicate, merge, or distort items. Exactly one top: ${top}. Exactly one bottom: ${bottom}. Exactly one matching pair of footwear: ${footwear}. One optional separate layer: ${outerwear}. Small accessory: ${accessory}. Follow the specified garment lengths, colors and footwear; do not substitute shorts for trousers or sandals for trainers. ${coverage} Comfortable for ${city} and ${weather}. No person, mannequin, hands, writing, labels or logos.`;
  try {
    if (provider === 'free') {
      const account = process.env.CLOUDFLARE_ACCOUNT_ID;
      const token = process.env.CLOUDFLARE_API_TOKEN;
      if (!account || !token) return res.status(503).json({ error: 'The free image provider is not configured for this preview.' });
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 8 }) });
      const data = await response.json() as { result?: { image?: string } };
      if (!response.ok || !data.result?.image) return res.status(502).json({ error: 'The free image provider could not generate an image.' });
      return res.status(200).json({ image: `data:image/jpeg;base64,${data.result.image}` });
    }
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: 'Gemini is not configured for this preview.' });
    const client = new GoogleGenAI({ apiKey: key });
    const response = await client.models.generateContent({ model: 'gemini-3.1-flash-lite-image', contents: prompt, config: { responseModalities: ['IMAGE'] } });
    const part = response.candidates?.flatMap((candidate) => candidate.content?.parts ?? []).find((item) => item.inlineData?.data && item.inlineData?.mimeType?.startsWith('image/'));
    if (!part?.inlineData?.data) return res.status(502).json({ error: 'Gemini did not return an image. Try again.' });
    return res.status(200).json({ image: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` });
  } catch (error) {
    const status = typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : 0;
    console.error('Outfit image generation failed', error instanceof Error ? error.name : 'unknown', 'status', status);
    if (status === 429) return res.status(429).json({ error: 'Image generation quota is unavailable or exhausted for this preview key.' });
    if (status === 401 || status === 403) return res.status(503).json({ error: 'The preview key does not have access to this image model.' });
    if (status === 404) return res.status(503).json({ error: 'This image model is not available for the preview key.' });
    return res.status(502).json({ error: 'Image generation failed. Check preview provider access and try again.' });
  }
}
