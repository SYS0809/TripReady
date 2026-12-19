import { MapPin } from 'lucide-react';

interface TripImageProps {
  src?: string | null;
  alt: string;
  className?: string;
}

export function TripImage({ src, alt, className = '' }: TripImageProps) {
  const imageUrl = src?.trim();
  if (imageUrl) {
    return <img src={imageUrl} alt={alt} referrerPolicy="no-referrer" className={className} />;
  }

  return (
    <div
      aria-hidden="true"
      className={`${className} grid place-items-center bg-gradient-to-br from-slate-100 to-slate-300 text-slate-600`}
    >
      <MapPin size={36} />
    </div>
  );
}
