import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { PlaceQuery } from '../../api/_lib/placeMedia';
import { usePlaceReference } from '../utils/placeReference';

interface TripImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  place?: PlaceQuery;
  dayPlaces?: readonly PlaceQuery[];
  showLocationStatus?: boolean;
}

export function TripImage({ src, alt, className = '', place, dayPlaces, showLocationStatus = false }: TripImageProps) {
  const container = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [broken, setBroken] = useState<string>();
  const [candidateIndex, setCandidateIndex] = useState(0);
  const candidate = dayPlaces ? dayPlaces[candidateIndex] : place;
  useEffect(() => {
    if (!candidate || !container.current || nearViewport) return;
    if (typeof IntersectionObserver !== 'function') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: '80px' });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [Boolean(candidate), nearViewport]);
  const reference = usePlaceReference(candidate, nearViewport && (!src?.trim() || showLocationStatus));
  const photo = !src?.trim() ? reference?.image : undefined;
  useEffect(() => {
    if (!dayPlaces || !candidate || src?.trim() || reference === undefined) return;
    if (!photo || broken === photo.url) setCandidateIndex(candidateIndex + 1);
  }, [dayPlaces, candidate, candidateIndex, src, reference, photo, broken]);
  const imageUrl = src?.trim() || photo?.url;
  const hasImage = Boolean(imageUrl && broken !== imageUrl);
  return (
    <div ref={container} className={`relative ${className}`}>
      {hasImage ? (
        <img key={imageUrl} src={imageUrl} alt={alt} loading="lazy" referrerPolicy="no-referrer"
          onError={() => setBroken(imageUrl)} className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div aria-hidden={!(dayPlaces && !candidate)} className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-100 to-slate-300 text-slate-600">
          <div className="flex flex-col items-center gap-1">
            <MapPin size={36} />
            {dayPlaces && !candidate && <span className="text-xs">No verified photo</span>}
          </div>
        </div>
      )}
      {hasImage && photo && (
        <span className="absolute top-1 right-1 z-10 max-w-[75%] rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
          <a href={photo.source} target="_blank" rel="noreferrer" className="underline">{photo.artist}</a>
          {' · '}<a href={photo.licenseUrl} target="_blank" rel="noreferrer" className="underline">{photo.license}</a>
        </span>
      )}
      {showLocationStatus && (
        <span className="absolute bottom-1 left-1 z-10 rounded bg-white/95 px-1.5 py-0.5 text-xs text-slate-700">
          {reference ? <a href={reference.source} target="_blank" rel="noreferrer" className="underline">Wikidata coordinates</a>
            : reference === undefined && place ? 'Checking location…' : 'Coordinates not independently verified'}
        </span>
      )}
    </div>
  );
}
