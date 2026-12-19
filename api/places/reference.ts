import { cachedPlace, placeQuery } from '../_lib/placeMedia.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const input = placeQuery(req.query || {});
  if (!input) return res.status(400).json({ error: 'Invalid place' });
  const place = await cachedPlace(input);
  console.info(JSON.stringify({ event: 'place_photo_resolution', photoStatus: place?.photoStatus ?? 'location_not_verified' }));
  res.setHeader('Cache-Control', place?.image ? 'public, max-age=300' : 'public, max-age=60');
  if (place?.image) res.setHeader('CDN-Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=3600');
  return res.json({ place });
}
