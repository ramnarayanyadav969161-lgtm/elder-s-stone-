import { Heart } from 'lucide-react';
import { motion } from 'motion/react';
import { Property, formatNumber, formatPrice } from '../data/properties';
import { PropertyImage } from './PropertyImage';

interface PropertyCardProps {
  property: Property;
  isSaved: boolean;
  onSelect: (property: Property) => void;
  onToggleSave: (id: string) => void;
  index?: number;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function PropertyCard({
  property,
  isSaved,
  onSelect,
  onToggleSave,
  index = 0,
}: PropertyCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{
        duration: 0.4,
        delay: Math.min(index * 0.05, 0.25),
        ease: EASE_OUT,
      }}
      className="group bg-white rounded-xl overflow-hidden border border-[#e2e6ea] hover:border-[#cfd6dc] hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col"
    >
      {/* Photo Frame */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f1f3f5]">
        <button
          type="button"
          onClick={() => onSelect(property)}
          className="block w-full h-full text-left cursor-pointer focus-visible:outline-none"
          aria-label={`View ${property.title}`}
        >
          <PropertyImage
            src={property.image}
            alt={property.imageAlt}
            title={property.title}
            className="w-full h-full object-cover transition-transform duration-400 ease-out group-hover:scale-[1.04]"
          />
        </button>

        {/* Save Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(property.id);
          }}
          aria-label={isSaved ? `Unsave ${property.title}` : `Save ${property.title}`}
          aria-pressed={isSaved}
          className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-white/95 backdrop-blur-xs border border-[#e2e6ea]/80 flex items-center justify-center text-[#111418] hover:text-[#1b4332] transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isSaved ? 'fill-[#1b4332] text-[#1b4332]' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      {/* Card Body */}
      <div className="flex-1 flex flex-col justify-between p-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#525b66] truncate">
            <span className="truncate">{property.area}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{property.type}</span>
          </div>

          <h3 className="font-editorial text-lg font-semibold text-[#111418] leading-snug truncate mt-1.5">
            <button
              type="button"
              onClick={() => onSelect(property)}
              className="text-left hover:text-[#1b4332] transition-colors cursor-pointer truncate max-w-full"
            >
              {property.title}
            </button>
          </h3>

          <p className="text-xs text-[#525b66] mt-0.5 truncate">
            {property.address}, {property.cityState}
          </p>

          <p className="font-mono text-lg font-medium text-[#111418] tabular-nums mt-2.5">
            {formatPrice(property.price, property.status)}
          </p>
        </div>

        <div className="mt-4 pt-3.5 border-t border-[#f1f3f5] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#525b66] whitespace-nowrap">
            <span>{property.beds} bd</span>
            <span aria-hidden="true">·</span>
            <span>{property.baths} ba</span>
            <span aria-hidden="true">·</span>
            <span>{formatNumber(property.sqft)} sq ft</span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(property)}
            className="text-xs font-semibold text-[#1b4332] hover:text-[#143326] transition-colors whitespace-nowrap cursor-pointer px-1.5 py-1"
          >
            View
          </button>
        </div>
      </div>
    </motion.article>
  );
}
