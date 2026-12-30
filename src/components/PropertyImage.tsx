import { useEffect, useState } from 'react';
import { Home } from 'lucide-react';

interface PropertyImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
  priority?: boolean;
}

export function PropertyImage({
  src,
  alt,
  title,
  className = '',
  priority = false,
}: PropertyImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#e9ecef] via-[#f1f3f5] to-[#dce3e8] text-[#525b66] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Home className="w-7 h-7 mb-2 text-[#1b4332]/70" strokeWidth={1.5} />
        <span className="text-sm font-medium text-[#111418] max-w-[20ch] leading-snug">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
