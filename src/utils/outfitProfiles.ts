import type { DayOutfit, Trip, TripDay } from '../types/trip';

export type OutfitProfile = 'men' | 'women';
export type OutfitStyle = 'classic' | 'casual' | 'modest';

export function resolveTravelerOutfit(trip: Trip, day: TripDay, travelerId: string): DayOutfit {
  const profile = trip.outfitProfiles?.[travelerId] ?? 'men';
  const style = trip.outfitStyles?.[travelerId] ?? 'casual';
  return {
    ...outfitForProfile(day, profile, trip, style),
    ...trip.sharedOutfitOverrides?.[day.id],
    ...trip.outfitOverrides?.[travelerId]?.[day.id],
  };
}

type Look = { title: string; top: string; bottom: string; footwear: string; accessory: string };

const looks: Record<OutfitProfile, Record<'water' | 'active' | 'formal' | 'city', Look[]>> = {
  women: {
    water: [
      { title: 'Coastal linen escape', top: 'Airy linen shirt over a swimsuit', bottom: 'Flowing linen trousers', footwear: 'Secure water-friendly sandals', accessory: 'Wide-brim sun hat and dry pouch' },
      { title: 'Island sundown', top: 'Lightweight cotton blouse over swimwear', bottom: 'Relaxed cotton shorts or breezy trousers', footwear: 'Comfortable flat sandals', accessory: 'Sunglasses and a woven beach tote' },
      { title: 'Resort day in the sun', top: 'Breathable cotton tank with a lightweight cover-up', bottom: 'Easy pull-on linen trousers', footwear: 'Secure water-friendly sandals', accessory: 'Packable sun hat and waterproof pouch' },
      { title: 'Seaside morning', top: 'Lightweight striped cotton shirt over swimwear', bottom: 'Loose cotton culottes', footwear: 'Comfortable flat sandals', accessory: 'Sun visor and canvas tote' },
      { title: 'Breezy beach afternoon', top: 'Relaxed sleeved linen tunic', bottom: 'Lightweight drawstring shorts', footwear: 'Secure water-friendly sandals', accessory: 'Wide-brim hat and waterproof pouch' },
    ],
    active: [
      { title: 'Explorer in soft layers', top: 'Breathable sleeved active top', bottom: 'Lightweight full-length travel trousers', footwear: 'Supportive walking or trail shoes', accessory: 'Hands-free crossbody and sun hat' },
      { title: 'Trail-to-town comfort', top: 'Moisture-wicking fitted tee and lightweight overshirt', bottom: 'Flexible ankle-length trousers', footwear: 'Cushioned trainers with good grip', accessory: 'Compact daypack and sunglasses' },
      { title: 'Easy active layers', top: 'Quick-dry short-sleeve top', bottom: 'Breathable tapered hiking trousers', footwear: 'Supportive closed-toe walking shoes', accessory: 'Foldable cap and water bottle' },
      { title: 'City-to-trail day', top: 'Breathable performance blouse', bottom: 'Stretch walking trousers', footwear: 'Supportive walking sneakers', accessory: 'Light daypack and refillable bottle' },
      { title: 'All-day adventure', top: 'Cotton-blend long-sleeve crewneck top', bottom: 'Lightweight utility trousers', footwear: 'Cushioned trail trainers', accessory: 'Crossbody pouch and sun cap' },
    ],
    formal: [
      { title: 'Polished evening ease', top: 'Fluid blouse with a refined neckline', bottom: 'Tailored wide-leg trousers', footwear: 'Comfortable closed-toe flats', accessory: 'Small evening bag and delicate earrings' },
      { title: 'Elevated city dinner', top: 'Soft draped shirt or elegant knit', bottom: 'A flowing midi skirt', footwear: 'Dressy closed-toe flats', accessory: 'Sculptural earrings and a compact bag' },
      { title: 'Modern evening tailoring', top: 'Lightweight satin-look blouse', bottom: 'Relaxed tailored trousers', footwear: 'Dressy flat loafers', accessory: 'Minimal jewelry and a clutch' },
      { title: 'Easy dinner layers', top: 'Breathable draped sleeved top', bottom: 'Straight-leg tailored trousers', footwear: 'Cushioned dressy flats', accessory: 'Compact shoulder bag' },
      { title: 'Evening city stroll', top: 'Soft collared knit shirt', bottom: 'Flowing ankle-length skirt', footwear: 'Comfortable closed-toe loafers', accessory: 'Simple jewelry and small crossbody' },
    ],
    city: [
      { title: 'Breezy city layers', top: 'Soft cotton blouse and open linen shirt', bottom: 'Relaxed wide-leg trousers', footwear: 'Cushioned walking sneakers', accessory: 'Crossbody bag and sunglasses' },
      { title: 'Heritage walk chic', top: 'Breathable short-sleeve blouse', bottom: 'An easy midi skirt', footwear: 'Comfortable walking flats or sneakers', accessory: 'Woven shoulder bag and sun hat' },
      { title: 'Relaxed urban polish', top: 'Lightweight cotton knit top', bottom: 'Straight-leg linen trousers', footwear: 'Supportive city sneakers', accessory: 'Small crossbody bag and sunglasses' },
      { title: 'Easy neighborhood stroll', top: 'Cotton poplin blouse', bottom: 'Tapered travel trousers', footwear: 'Cushioned walking sneakers', accessory: 'Canvas tote and sunglasses' },
      { title: 'Local market day', top: 'Breathable striped cotton top', bottom: 'Lightweight cotton culottes', footwear: 'Comfortable walking shoes', accessory: 'Crossbody bag and sun hat' },
    ],
  },
  men: {
    water: [
      { title: 'Coastal linen escape', top: 'Relaxed linen shirt over swim shorts', bottom: 'Breathable drawstring linen trousers', footwear: 'Secure water-friendly sandals', accessory: 'Sun hat and dry pouch' },
      { title: 'Island sundown', top: 'Cotton camp-collar shirt', bottom: 'Tailored quick-dry shorts', footwear: 'Comfortable flat sandals', accessory: 'Sunglasses and a lightweight beach tote' },
      { title: 'Resort day in the sun', top: 'Breathable cotton tee and linen overshirt', bottom: 'Easy pull-on travel shorts', footwear: 'Secure water-friendly sandals', accessory: 'Packable cap and waterproof pouch' },
      { title: 'Seaside morning', top: 'Striped cotton shirt over swimwear', bottom: 'Lightweight drawstring shorts', footwear: 'Comfortable flat sandals', accessory: 'Sun cap and canvas tote' },
      { title: 'Breezy beach afternoon', top: 'Linen popover shirt', bottom: 'Quick-dry resort shorts', footwear: 'Secure water-friendly sandals', accessory: 'Sun hat and waterproof pouch' },
    ],
    active: [
      { title: 'Explorer in soft layers', top: 'Breathable short-sleeve active shirt', bottom: 'Lightweight full-length travel trousers', footwear: 'Supportive walking or trail shoes', accessory: 'Hands-free sling and sun hat' },
      { title: 'Trail-to-town comfort', top: 'Moisture-wicking tee and lightweight overshirt', bottom: 'Flexible tapered trousers', footwear: 'Cushioned trainers with good grip', accessory: 'Compact daypack and sunglasses' },
      { title: 'Easy active layers', top: 'Quick-dry polo or tee', bottom: 'Breathable hiking trousers', footwear: 'Supportive closed-toe walking shoes', accessory: 'Foldable cap and water bottle' },
      { title: 'City-to-trail day', top: 'Breathable performance polo', bottom: 'Stretch walking trousers', footwear: 'Supportive walking sneakers', accessory: 'Light daypack and refillable bottle' },
      { title: 'All-day adventure', top: 'Cotton-blend long-sleeve tee', bottom: 'Lightweight utility trousers', footwear: 'Cushioned trail trainers', accessory: 'Crossbody pouch and sun cap' },
    ],
    formal: [
      { title: 'Polished evening ease', top: 'Lightweight open-collar shirt', bottom: 'Tailored trousers', footwear: 'Closed-toe loafers', accessory: 'Minimal watch and leather cardholder' },
      { title: 'Elevated city dinner', top: 'Fine-gauge knit polo', bottom: 'Pleated tailored chinos', footwear: 'Smart leather loafers', accessory: 'Understated watch and belt' },
      { title: 'Modern evening tailoring', top: 'Breathable button-down shirt', bottom: 'Relaxed tailored trousers', footwear: 'Polished closed-toe shoes', accessory: 'Slim watch and cardholder' },
      { title: 'Easy dinner layers', top: 'Soft open-collar linen shirt', bottom: 'Straight-leg tailored trousers', footwear: 'Comfortable loafers', accessory: 'Simple leather belt and watch' },
      { title: 'Evening city stroll', top: 'Long-sleeve cotton knit polo', bottom: 'Relaxed pleated chinos', footwear: 'Comfortable closed-toe loafers', accessory: 'Slim watch and cardholder' },
    ],
    city: [
      { title: 'Breezy city layers', top: 'Soft cotton tee and open linen shirt', bottom: 'Relaxed cotton chinos', footwear: 'Cushioned walking sneakers', accessory: 'Crossbody sling and sunglasses' },
      { title: 'Heritage walk polish', top: 'Breathable short-sleeve camp shirt', bottom: 'Lightweight straight-leg trousers', footwear: 'Comfortable leather sneakers', accessory: 'Canvas tote and sun hat' },
      { title: 'Relaxed urban polish', top: 'Lightweight knit polo', bottom: 'Straight-leg linen trousers', footwear: 'Supportive city sneakers', accessory: 'Small sling bag and sunglasses' },
      { title: 'Easy neighborhood stroll', top: 'Cotton poplin shirt', bottom: 'Tapered travel trousers', footwear: 'Cushioned walking sneakers', accessory: 'Canvas tote and sunglasses' },
      { title: 'Local market day', top: 'Breathable striped tee', bottom: 'Lightweight cotton chinos', footwear: 'Comfortable walking shoes', accessory: 'Crossbody sling and sun hat' },
    ],
  },
};

export function outfitForProfile(day: TripDay, profile: OutfitProfile, trip: Pick<Trip, 'destination' | 'styleVibe'>, style: OutfitStyle = 'casual'): DayOutfit {
  const context = [trip.destination, day.headline, day.city, ...day.stops.flatMap((stop) => [stop.title, stop.notes, stop.locationName])].join(' ').toLowerCase();
  const dressCode = day.outfit.dressCodeRule.toLowerCase();
  const modest = style === 'modest' || /temple|mosque|modest|shoulders.*cover|knees.*cover/.test(`${context} ${dressCode}`);
  const active = /hike|trek|trail|cave|mountain|ridge/.test(context.replace(/food trail/g, ''));
  const water = /beach|boat|island|snorkel|swim|cruise|catamaran/.test(context);
  const formal = /dinner|rooftop|fine dining|tasting menu/.test(context);
  const preference = trip.styleVibe.match(/outfit style:\s*([^|,;]+)/i)?.[1]?.trim() || trip.styleVibe.trim() || 'Relaxed';
  const kind = modest || active ? 'active' : formal ? 'formal' : water ? 'water' : /\bactive\b/i.test(preference) ? 'active' : /\belevated\b|luxury|smart/i.test(preference) ? 'formal' : 'city';
  const lookIndex = (Math.max(1, day.dayNumber) - 1) % looks[profile][kind].length;
  const baseLook = looks[profile][kind][lookIndex];
  const look = style === 'classic' && !modest && kind === 'city' ? looks[profile].formal[lookIndex] : baseLook;
  const menTitles = {
    water: ['Linen marina layers', 'Camp-shirt island set', 'Coastal tee and shorts', 'Striped seaside set', 'Resort popover and shorts'],
    active: ['Utility layers for exploring', 'Performance trail set', 'Active polo and trousers', 'Walking polo and stretch trousers', 'Adventure tee and utility trousers'],
    formal: ['Open-collar evening set', 'Knit polo dinner look', 'Smart shirt and tailoring', 'Linen dinner layers', 'Evening polo and chinos'],
    city: ['Linen shirt city set', 'Heritage camp-shirt look', 'Knit polo city layers', 'Poplin shirt walking set', 'Striped tee market look'],
  };
  const lookTitle = profile === 'men' ? menTitles[kind][lookIndex] : look.title;
  const year = Number(day.date.slice(0, 4));
  const palettes = year === 2027
    ? ['soft aqua and ivory', 'sand and olive', 'terracotta and cream', 'cobalt and white', 'butter yellow and beige', 'sage and ecru']
    : ['sea blue and ivory', 'sand and olive', 'terracotta and cream', 'navy and white', 'butter yellow and beige', 'sage and ecru'];
  const palette = palettes[(Math.max(1, day.dayNumber) - 1) % palettes.length];
  const rain = day.weather.rainChancePct >= 50;
  const cold = day.weather.lowC <= 16;
  const hot = day.weather.highC >= 28;
  const weatherStyle = rain ? 'rain-ready' : cold ? 'layered' : hot ? 'warm-weather' : 'easy';
  const outerwear = cold ? 'Packable warm jacket' : rain ? 'Packable waterproof rain shell' : hot ? 'Lightweight breathable layer for sun or air conditioning' : 'Lightweight jacket for changing temperatures';
  const coveredTops = profile === 'women'
    ? ['Loose high-neck long-sleeve linen blouse', 'Opaque relaxed long-sleeve tunic', 'Breathable long-sleeve cotton shirt', 'Loose high-neck long-sleeve lightweight knit top', 'Flowing long-sleeve cotton blouse']
    : ['Loose long-sleeve linen shirt', 'Relaxed long-sleeve cotton overshirt', 'Breathable long-sleeve collared shirt', 'Loose lightweight long-sleeve polo', 'Relaxed long-sleeve cotton shirt'];
  const coveredBottoms = ['Loose full-length linen trousers', 'Relaxed full-length cotton trousers', 'Flowing ankle-length travel trousers', 'Wide-leg full-length trousers', 'Breathable straight-leg full-length trousers'];
  const classicTops = profile === 'women'
    ? ['Breathable collared linen blouse', 'Relaxed cotton button-front blouse', 'Soft short-sleeve knit polo', 'Lightweight tailored cotton shirt', 'Classic long-sleeve poplin blouse']
    : ['Breathable collared linen shirt', 'Relaxed cotton button-down shirt', 'Soft short-sleeve knit polo', 'Lightweight tailored cotton shirt', 'Classic long-sleeve poplin shirt'];
  const classicBottoms = ['Lightweight straight-leg chinos', 'Relaxed tailored linen trousers', 'Cotton twill travel trousers', 'Breathable pleated trousers', 'Straight-leg cotton trousers'];
  const top = modest ? coveredTops[lookIndex] : style === 'classic' ? classicTops[lookIndex] : look.top;
  const bottom = modest ? coveredBottoms[lookIndex] : style === 'classic' ? classicBottoms[lookIndex] : look.bottom;
  const footwear = /closed.toe|secure footwear|no loose flip.flops/i.test(dressCode) ? 'Comfortable secure closed-toe shoes' : look.footwear;
  return {
    ...day.outfit,
    title: `${day.city || trip.destination} · ${weatherStyle} ${profile === 'women' ? 'women’s' : 'men’s'} ${style} ${lookTitle.toLowerCase()}`,
    vibe: `${style[0].toUpperCase() + style.slice(1)} · ${preference} · ${day.city || trip.destination} · ${palette}`,
    top: `${top} in ${palette.split(' and ')[0]}`,
    bottom: `${bottom} in ${palette.split(' and ')[1]}`,
    footwear,
    outerwear,
    accessory: look.accessory,
  };
}
