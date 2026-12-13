import { useEffect, useRef, useState } from 'react';
import type { TripDay } from '../types/trip';
import type { OutfitProfile, OutfitStyle } from '../utils/outfitProfiles';
import { createAvailabilityProbe } from '../utils/imageAvailability';

type Provider = 'free' | 'gemini';
let imageQueue: Promise<void> = Promise.resolve();
const generationAvailable = createAvailabilityProbe();
function enqueue(task: () => Promise<void>) {
  imageQueue = imageQueue.catch(() => undefined).then(task);
}
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tripready-outfit-images', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function cached(key: string, value?: string): Promise<string | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', value === undefined ? 'readonly' : 'readwrite');
    const request = value === undefined ? tx.objectStore('images').get(key) : tx.objectStore('images').put(value, key);
    request.onsuccess = () => { if (value === undefined) resolve(request.result); };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => { db.close(); if (value !== undefined) resolve(value); };
    tx.onerror = () => reject(tx.error);
  });
}
export function OutfitImageGenerator({ day, profile, style, travelerId }: { day: TripDay; profile: OutfitProfile; style: OutfitStyle; travelerId: string }) {
  const [images, setImages] = useState<Partial<Record<Provider, string>>>({});
  const [pending, setPending] = useState<Provider | null>(null);
  const [error, setError] = useState('');
  const [queued, setQueued] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [probeFailed, setProbeFailed] = useState(false);
  const [probeAttempt, setProbeAttempt] = useState(0);
  const payload = { profile, style, city: day.city, weather: `${day.weather.condition}, ${day.weather.highC}°C, ${day.weather.rainChancePct}% rain`, top: day.outfit.top, bottom: day.outfit.bottom, footwear: day.outfit.footwear, outerwear: day.outfit.outerwear, accessory: day.outfit.accessory };
  const fingerprint = JSON.stringify({ version: 2, travelerId, dayId: day.id, ...payload });
  const latestFingerprint = useRef(fingerprint);
  latestFingerprint.current = fingerprint;
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const isCurrent = () => mounted.current && latestFingerprint.current === fingerprint;
  useEffect(() => {
    let active = true;
    setImages({}); setError(''); setPending(null); setQueued(true); setEnabled(false); setProbeFailed(false);
    enqueue(async () => {
      const available = await generationAvailable();
      if (!active || !isCurrent()) return;
      setEnabled(available === 'available');
      if (available !== 'available') { setProbeFailed(available === 'error'); setQueued(false); return; }
      const [free, gemini] = await Promise.all(['free', 'gemini'].map((provider) => cached(`${provider}:${fingerprint}`).catch(() => undefined)));
      if (!active || !isCurrent()) return;
      setImages({ free, gemini });
      setQueued(false);
      if (!free) await generate('free', () => active && isCurrent());
    });
    return () => { active = false; };
  }, [fingerprint, probeAttempt]);
  async function generate(provider: Provider, isActive: () => boolean = isCurrent) {
    if (!isActive()) return;
    setPending(provider); setError('');
    try {
      const response = await fetch('/api/ai/outfit-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, provider }) });
      const result = await response.json();
      if (!response.ok || typeof result.image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(result.image)) throw new Error(result.error || 'Could not generate an image.');
      if (isActive()) setImages((previous) => ({ ...previous, [provider]: result.image }));
      try { await cached(`${provider}:${fingerprint}`, result.image); } catch { if (isActive()) setError('Image generated, but this browser could not save it for later.'); }
    } catch (err) { if (isActive()) setError(err instanceof Error ? err.message : 'Could not generate an image.'); }
    finally { if (isActive()) setPending(null); }
  }
  return <section className="rounded-xl bg-[#faf9f7] p-4" aria-label={`Generate an outfit image for day ${day.dayNumber}`}>
    {!images.free && !images.gemini && <div className="mb-4">
      {day.outfit.imageUrl && <img src={day.outfit.imageUrl} loading="lazy" referrerPolicy="no-referrer" alt={`Original outfit inspiration for day ${day.dayNumber}`} className="w-full rounded-xl" />}
      <p role="status" className="mt-2 text-sm text-[#717171]">{pending === 'free' ? 'Creating your outfit image…' : queued ? 'Waiting for the previous day’s image…' : enabled ? 'Personalized image unavailable; showing the original inspiration.' : 'Original outfit inspiration.'}</p>
    </div>}
    {(images.free || images.gemini) && <div className="mb-4 grid gap-3">{(['free', 'gemini'] as const).map((provider) => images[provider] && <figure key={provider}><img src={images[provider]} loading="lazy" alt={`${provider === 'gemini' ? 'Gemini' : 'Free-tier'} generated outfit for day ${day.dayNumber}`} className="w-full rounded-xl" /><figcaption className="mt-1 text-xs text-[#717171]">{provider === 'gemini' ? 'Gemini' : 'Free-tier'} · AI-generated styling inspiration; details may vary</figcaption></figure>)}</div>}
    {probeFailed && <div role="alert" className="text-sm text-[#717171]">Could not check image generation availability. <button type="button" onClick={() => setProbeAttempt((attempt) => attempt + 1)} className="font-semibold text-[#c62647] underline">Retry check</button></div>}
    {enabled && <><p className="text-sm font-semibold">Create an image for this outfit</p>
    <p className="mt-1 text-xs text-[#717171]">Free-tier images are created one day at a time and saved in this browser. Gemini is optional and may incur a charge.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={pending !== null || queued} onClick={() => { setPending('free'); enqueue(() => generate('free')); }} className="rounded-lg border border-[#ddd] bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50">{pending === 'free' ? 'Generating…' : images.free ? 'Regenerate free-tier image' : 'Retry free-tier image'}</button>
      <button type="button" disabled={pending !== null || queued} onClick={() => generate('gemini')} className="rounded-lg bg-[#ff385c] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{pending === 'gemini' ? 'Generating…' : images.gemini ? 'Regenerate with Gemini' : 'Generate with Gemini'}</button>
    </div></>}
    {error && <p role="alert" className="mt-2 text-xs text-[#b42318]">{error}</p>}
  </section>;
}
