import { TripImage } from './TripImage';
import {
  ArrowRight,
  CalendarDays,
  MapPinned,
  Shirt,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Trip } from '../types/trip';

interface HomePageProps {
  trips: Trip[];
  onOpenTrip: (id: string) => void;
  onPlanTrip: () => void;
}

export function HomePage({ trips, onOpenTrip, onPlanTrip }: HomePageProps) {
  return (
    <div className="min-h-screen bg-[#faf9f7] text-[#222]">
      <header className="border-b border-[#eae8e4] bg-white">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
          <span className="font-display text-xl font-extrabold tracking-tight">
            Trip<span className="text-[#ff385c]">Ready</span>
          </span>
          <button
            onClick={onPlanTrip}
            className="rounded-full bg-[#222] px-5 py-3 text-sm font-semibold text-white hover:bg-[#444]"
          >
            Plan a trip <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
        <section className="grid items-center gap-10 py-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-20">
          <div>
            <p className="mb-5 text-xs font-bold uppercase tracking-[0.2em] text-[#e73557]">
              The trip comes together here
            </p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-[-0.04em] sm:text-6xl">
              More of the trip.
              <br />
              <span className="text-[#ff385c]">Less of the planning.</span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-[#696969] sm:text-lg">
              Bring your itinerary, outfits and packing list together, so you
              can enjoy the journey ahead.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                onClick={onPlanTrip}
                className="inline-flex items-center gap-3 rounded-full bg-[#ff385c] px-6 py-4 text-sm font-bold text-white hover:bg-[#e03050]"
              >
                Plan your trip <ArrowRight size={17} />
              </button>
              <a
                href="#your-trips"
                className="inline-flex items-center rounded-full border border-[#dedbd6] bg-white px-6 py-4 text-sm font-semibold hover:bg-[#f4f2ef]"
              >
                Explore a trip
              </a>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-[28px] bg-[#e5e1db]">
            <img
              src="/src/assets/images/malaysia_kl_skyline_1795947744536.jpg"
              alt="Kuala Lumpur skyline at sunset"
              className="h-[340px] w-full object-cover sm:h-[430px]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-7 pt-24 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">
                A trip to explore
              </p>
              <p className="mt-2 font-display text-2xl font-bold">
                Malaysia, your way.
              </p>
              <p className="mt-1 text-sm text-white/80">
                City lights, island days and everything between.
              </p>
            </div>
          </div>
        </section>

        <section
          className="grid gap-4 border-y border-[#eae8e4] py-8 sm:grid-cols-3"
          aria-label="What you can plan"
        >
          {[
            {
              icon: MapPinned,
              title: 'A route that fits',
              text: 'Bring each day and destination into one itinerary.',
            },
            {
              icon: Shirt,
              title: 'Looks for the journey',
              text: 'Plan outfits around your days and activities.',
            },
            {
              icon: Users,
              title: 'Ready together',
              text: 'Keep packing, bookings and your crew organized.',
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 rounded-2xl bg-white p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff0f2] text-[#e73557]">
                <Icon size={19} />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold">{title}</h2>
                <p className="mt-1 text-sm leading-6 text-[#777]">{text}</p>
              </div>
            </div>
          ))}
        </section>

        <section id="your-trips" className="scroll-mt-6 pt-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e73557]">
                Your travel workspace
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                Pick up a trip
              </h2>
              <p className="mt-2 text-sm text-[#777]">
                Open an itinerary to explore or continue planning.
              </p>
            </div>
            <button
              onClick={onPlanTrip}
              className="inline-flex items-center gap-2 text-sm font-bold text-[#e73557]"
            >
              Create a new trip <ArrowRight size={16} />
            </button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <button
                key={trip.id}
                onClick={() => onOpenTrip(trip.id)}
                className="group overflow-hidden rounded-2xl border border-[#ebe9e5] bg-white text-left transition hover:-translate-y-1 hover:shadow-lg"
              >
                <TripImage
                  src={trip.coverImageUrl}
                  alt=""
                  className="h-44 w-full object-cover"
                />
                <div className="p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#e73557]">
                    {trip.destination}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-bold">
                    {trip.title}
                  </h3>
                  <p className="mt-2 flex items-center gap-2 text-sm text-[#777]">
                    <CalendarDays size={15} /> {trip.startDate} – {trip.endDate}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold">
                    Open itinerary <ArrowRight size={15} />
                  </span>
                </div>
              </button>
            ))}
            <button
              onClick={onPlanTrip}
              className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#d7d2cd] bg-white/60 p-6 text-center hover:bg-white"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fff0f2] text-[#ff385c]">
                <Sparkles size={21} />
              </span>
              <span className="mt-4 font-display font-bold">
                Your next adventure
              </span>
              <span className="mt-1 text-sm text-[#777]">
                Start planning a new trip
              </span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
