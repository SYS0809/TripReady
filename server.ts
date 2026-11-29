import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DAY_COLORS = ['#FF385C', '#008A05', '#0071C2', '#D97706', '#7C3AED', '#0F766E'];
const HERO_IMAGES = [
  '/src/assets/images/malaysia_kl_skyline_1795947744536.jpg',
  '/src/assets/images/langkawi_beach_sunset_1795947743812.jpg',
  '/src/assets/images/penang_georgetown_street_1795947743100.jpg',
];
const OUTFIT_IMAGES = [
  '/src/assets/images/outfit_flatlay_city_1795947743812.jpg',
  '/src/assets/images/outfit_flatlay_resort_1795947743529.jpg',
  '/src/assets/images/outfit_flatlay_evening_1795947742949.jpg',
];

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractErrorDetails(error: unknown): {
  status?: number;
  code?: string;
  message: string;
} {
  const errObj = error as Record<string, any> | undefined;
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : 'AI request failed';

  let parsedMessage = rawMessage;
  let parsedStatus: number | undefined =
    typeof errObj?.status === 'number' ? errObj.status : undefined;
  let parsedCode: string | undefined =
    typeof errObj?.code === 'string' ? errObj.code : undefined;

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      const inner = json?.error ?? json;
      if (typeof inner?.message === 'string') parsedMessage = inner.message;
      if (typeof inner?.code === 'number') parsedStatus = inner.code;
      if (typeof inner?.status === 'string') parsedCode = inner.status;
    } catch {
      // Keep rawMessage if JSON.parse fails
    }
  }

  return { status: parsedStatus, code: parsedCode, message: parsedMessage };
}

function isTransientHighDemandError(error: unknown): boolean {
  const { status, code, message } = extractErrorDetails(error);
  return (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    code === 'UNAVAILABLE' ||
    /503|UNAVAILABLE|high demand|overloaded|temporarily/i.test(message)
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TEXT_MODEL_CASCADE = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

async function generateContentWithRetry(
  ai: GoogleGenAI,
  request: {
    contents: string;
    config: Record<string, any>;
    isValidJson?: (parsed: any) => boolean;
  }
) {
  let lastError: unknown;

  for (const model of TEXT_MODEL_CASCADE) {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const config =
          model === 'gemini-4-hydrogen'
            ? { ...request.config, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : request.config;
        const response = await ai.models.generateContent({
          model,
          contents: request.contents,
          config,
        });
        const text = (response.text ?? '').trim();
        const parsed = JSON.parse(text || 'null');
        if (request.isValidJson && !request.isValidJson(parsed)) {
          throw new Error(`Incomplete structured response from ${model}`);
        }
        return parsed;
      } catch (err) {
        lastError = err;
        const transient =
          isTransientHighDemandError(err) ||
          (err instanceof Error &&
            /Incomplete structured response|Unexpected end of JSON|Unexpected token/i.test(
              err.message
            ));
        console.warn(
          `Gemini call failed (model=${model}, attempt=${attempt}/${maxAttempts}, transient=${transient}):`,
          extractErrorDetails(err).message
        );
        if (!transient) {
          throw err;
        }
        if (attempt < maxAttempts) {
          await sleep(750 * attempt + Math.floor(Math.random() * 250));
        }
      }
    }
  }

  throw lastError;
}

function handleGeminiError(res: express.Response, error: unknown) {
  console.error('Gemini API error:', error);
  const { status, code, message } = extractErrorDetails(error);

  if (message.includes('GEMINI_API_KEY')) {
    return res.status(503).json({
      error: 'Gemini API key is not configured. Check Settings > Secrets.',
    });
  }
  if (
    status === 503 ||
    code === 'UNAVAILABLE' ||
    /503|UNAVAILABLE|high demand|overloaded/i.test(message)
  ) {
    return res.status(503).json({
      error:
        'Gemini AI is temporarily experiencing high demand. Please wait a few seconds and try again.',
    });
  }
  if (status === 429 || code === 'RESOURCE_EXHAUSTED' || /429|RESOURCE_EXHAUSTED/i.test(message)) {
    return res.status(429).json({
      error: 'Gemini API rate limit reached. Please wait a moment and try again.',
    });
  }
  if (
    status === 403 ||
    status === 400 ||
    code === 'PERMISSION_DENIED' ||
    /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
  ) {
    return res.status(status === 400 ? 400 : 403).json({
      error: 'Gemini API authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  return res.status(500).json({ error: message || 'AI request failed. Please try again.' });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/maps-config', (_req, res) => {
    const mapsApiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ mapsApiKey });
  });

  app.post('/api/ai/generate-trip', async (req, res) => {
    try {
      const {
        destination,
        startDate,
        endDate,
        travelers,
        styleVibe,
        budgetCapUsd,
        currency,
      } = req.body ?? {};

      if (!destination || typeof destination !== 'string' || !destination.trim()) {
        return res.status(400).json({ error: 'Destination is required.' });
      }
      if (!startDate || !endDate) {
        return res.status(400).json({ error: 'Start date and end date are required.' });
      }

      const ai = getGenAIClient();
      const travelerNames: string[] = Array.isArray(travelers) && travelers.length > 0
        ? travelers.map((t: unknown) => String(t).trim()).filter(Boolean)
        : ['Alshu', 'Rhea'];

      const start = new Date(`${startDate}T00:00:00`);
      const end = new Date(`${endDate}T00:00:00`);
      const diffDays = Math.max(
        2,
        Math.min(7, Math.round((end.getTime() - start.getTime()) / 86400000) + 1 || 4)
      );

      const prompt = `Create a realistic, detailed ${diffDays}-day travel plan for ${destination.trim()} from ${startDate} to ${endDate} for ${travelerNames.join(', ')}.
Style vibe: ${styleVibe || 'Editorial cultural & culinary exploration'}.
Total group budget cap: ${Number(budgetCapUsd) || 2800} USD.
Requirements:
- Every itinerary stop MUST have accurate real-world latitude and longitude coordinates (lat, lng) in ${destination.trim()}.
- Include Morning, Afternoon, and Evening stops for each day with realistic transit notes and estimated USD costs.
- Pair each day with a weather forecast and a weather-aware outfit (top, bottom, footwear, outerwear, accessory) plus specific local cultural/venue dress-code rules.
- Include categorized packing items, 4 shoppable missing gear items (from Amazon, Uniqlo, Myntra, or Decathlon), realistic flight/stay/activity bookings with sample PNR codes, required travel documents, and planned budget expenses.`;

      const raw = await generateContentWithRetry(ai, {
        contents: prompt,
        isValidJson: (parsed) =>
          Boolean(parsed && Array.isArray(parsed.days) && parsed.days.length > 0),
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
                  required: ['dayNumber', 'date', 'city', 'headline', 'weather', 'stops', 'outfit'],
                  properties: {
                    dayNumber: { type: Type.INTEGER },
                    date: { type: Type.STRING },
                    city: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    weather: {
                      type: Type.OBJECT,
                      required: ['condition', 'highC', 'lowC', 'rainChancePct', 'humidityPct', 'summary'],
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
                          'lat',
                          'lng',
                          'transitNote',
                          'estimatedCostUsd',
                        ],
                        properties: {
                          timeBlock: { type: Type.STRING },
                          timeLabel: { type: Type.STRING },
                          title: { type: Type.STRING },
                          category: { type: Type.STRING },
                          locationName: { type: Type.STRING },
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
                  required: ['name', 'retailer', 'priceUsd', 'linkedDayNumber', 'assignee', 'productNote'],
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
                  required: ['title', 'category', 'provider', 'pnrCode', 'checkInLabel', 'checkOutLabel', 'location', 'status', 'costUsd'],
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
          city: d.city || destination,
          headline: d.headline || `Day ${idx + 1} in ${destination}`,
          color: DAY_COLORS[idx % DAY_COLORS.length],
          heroImageUrl: HERO_IMAGES[idx % HERO_IMAGES.length],
          weather: {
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
              lat: Number(s.lat) || 3.15,
              lng: Number(s.lng) || 101.71,
              transitNote: s.transitNote || 'Short taxi or walk',
              estimatedCostUsd: Number(s.estimatedCostUsd) || 35,
              notes: s.notes || '',
            })
          ),
          outfit: {
            id: `outfit-day-${idx + 1}`,
            title: d.outfit?.title || `Day ${idx + 1} Curated Look`,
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

      const trip = {
        id: slug,
        slug,
        title: raw.title || `${destination} Escape`,
        destination: raw.destination || destination,
        startDate,
        endDate,
        styleVibe: styleVibe || 'Editorial & Curated',
        coverImageUrl: HERO_IMAGES[0],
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

      res.json({ trip });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  app.post('/api/ai/stylist', async (req, res) => {
    try {
      const { destination, dayNumber, city, weather, outfit, requestPrompt, existingPacking } =
        req.body ?? {};

      if (!requestPrompt || typeof requestPrompt !== 'string') {
        return res.status(400).json({ error: 'Stylist prompt is required.' });
      }

      const ai = getGenAIClient();
      const prompt = `You are a travel wardrobe stylist and packing gear specialist.
Destination: ${destination || 'Malaysia'} (Day ${dayNumber || 1}: ${city || ''})
Weather forecast: ${JSON.stringify(weather || {})}
Current outfit for Day ${dayNumber || 1}: ${JSON.stringify(outfit || {})}
Already packed items: ${Array.isArray(existingPacking) ? existingPacking.join(', ') : 'standard basics'}

User request: "${requestPrompt}"

Return 2 to 3 actionable suggestions: a mix of 'outfit_swap' (updating top/bottom/footwear/outerwear/accessory/dressCodeRule for Day ${dayNumber || 1}) and 'missing_gear' (shoppable gear items from Amazon, Uniqlo, Myntra, or Decathlon with realistic USD prices).`;

      const items = await generateContentWithRetry(ai, {
        contents: prompt,
        isValidJson: (parsed) =>
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.some((s: any) => Boolean(s?.title && s?.rationale && (s?.outfitPatch || s?.gearItem))),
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
      const suggestions = (Array.isArray(items) ? items : []).map(
        (s: Record<string, any>, idx: number) => ({
          id: `sty-${Date.now()}-${idx}`,
          type: s.type === 'missing_gear' ? 'missing_gear' : 'outfit_swap',
          dayNumber: Number(s.dayNumber) || Number(dayNumber) || 1,
          title: s.title || 'Stylist Recommendation',
          rationale: s.rationale || '',
          outfitPatch: s.outfitPatch || undefined,
          gearItem: s.gearItem
            ? {
                name: s.gearItem.name || 'Packable Rain Layer',
                retailer: ['Amazon', 'Uniqlo', 'Myntra', 'Decathlon'].includes(
                  s.gearItem.retailer
                )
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
        })
      );

      res.json({ suggestions });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripReady server running at http://localhost:${PORT}`);
  });
}

startServer();
