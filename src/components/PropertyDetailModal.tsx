import { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Heart, MapPin, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Property,
  TourRequest,
  formatNumber,
  formatPrice,
  getAgentById,
} from '../data/properties';
import { PropertyImage } from './PropertyImage';

interface PropertyDetailModalProps {
  property: Property | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (id: string) => void;
  onSubmitTour: (request: Omit<TourRequest, 'id' | 'createdAt'>) => Promise<void>;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function getTodayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function PropertyDetailModal({
  property,
  isSaved,
  onClose,
  onToggleSave,
  onSubmitTour,
}: PropertyDetailModalProps) {
  const todayIso = getTodayIso();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(todayIso);
  const [tourFormat, setTourFormat] = useState<'In-Person' | 'Live Video'>('In-Person');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const gallery = useMemo(() => {
    if (!property) return [];
    const list = property.images && property.images.length > 0 ? property.images : [property.image];
    return list.includes(property.image) ? list : [property.image, ...list];
  }, [property]);

  useEffect(() => {
    setSubmitted(false);
    setError(null);
    setActivePhotoIndex(0);
  }, [property?.id]);

  useEffect(() => {
    if (!property) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [property, onClose]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 7) {
      setError('Enter a valid mobile number.');
      return;
    }
    if (!date) {
      setError('Select a preferred date.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmitTour({
        propertyId: property.id,
        propertyTitle: property.title,
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        date,
        tourFormat,
        notes: notes.trim(),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setPhone('');
      setNotes('');
    } catch {
      setError('Could not submit request right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const agent = property ? getAgentById(property.agentId) : null;

  return (
    <AnimatePresence>
      {property && agent && (
        <motion.div
          key="property-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#111418]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="property-modal-title"
          onClick={onClose}
        >
          <motion.div
            key={property.id}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="relative w-full max-w-[1000px] max-h-[90vh] bg-white rounded-2xl border border-[#e2e6ea] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Modal Header */}
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#e2e6ea] bg-white shrink-0">
              <div className="min-w-0">
                <p className="text-xs text-[#525b66] truncate">
                  {property.area} · {property.type} · {property.status}
                </p>
                <h2
                  id="property-modal-title"
                  className="font-editorial text-xl sm:text-2xl font-semibold text-[#111418] truncate"
                >
                  {property.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSave(property.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isSaved
                      ? 'border-[#1b4332] bg-[#edf4f0] text-[#1b4332]'
                      : 'border-[#e2e6ea] bg-white text-[#111418] hover:bg-[#f8f9fa]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#1b4332] text-[#1b4332]' : ''}`}
                  />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close details"
                  className="w-9 h-9 rounded-lg border border-[#e2e6ea] flex items-center justify-center text-[#525b66] hover:text-[#111418] hover:bg-[#f8f9fa] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto flex-1">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Left Specs Column */}
                <div className="lg:col-span-7 p-6 sm:p-8 lg:border-r border-[#e2e6ea]">
                  <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#f1f3f5]">
                    <PropertyImage
                      src={gallery[activePhotoIndex] ?? property.image}
                      alt={property.imageAlt}
                      title={property.title}
                      className="w-full h-full object-cover"
                      priority
                    />
                    {gallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex((prev) => (prev - 1 + gallery.length) % gallery.length)
                          }
                          aria-label="Previous photo"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111418] flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex((prev) => (prev + 1) % gallery.length)
                          }
                          aria-label="Next photo"
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#111418] flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/65 text-white font-mono text-[11px] tabular-nums">
                          {activePhotoIndex + 1} / {gallery.length}
                        </span>
                      </>
                    )}
                  </div>

                  {gallery.length > 1 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                      {gallery.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          aria-label={`View photo ${idx + 1}`}
                          className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-colors cursor-pointer ${
                            idx === activePhotoIndex
                              ? 'border-[#1b4332]'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                        >
                          <PropertyImage
                            src={url}
                            alt={`${property.title} photo ${idx + 1}`}
                            title={property.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-[#e2e6ea]">
                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-medium tabular-nums text-[#111418]">
                        {formatPrice(property.price, property.status)}
                      </p>
                      <p className="text-sm text-[#525b66] flex items-center gap-1.5 mt-1">
                        <MapPin className="w-4 h-4 shrink-0 text-[#1b4332]" strokeWidth={1.75} />
                        <span>
                          {property.address}, {property.cityState}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-sm font-mono tabular-nums text-[#111418]">
                      <div>
                        <span className="font-medium">{property.beds}</span>{' '}
                        <span className="font-sans text-xs text-[#525b66]">Beds</span>
                      </div>
                      <span className="text-[#cfd6dc]" aria-hidden="true">|</span>
                      <div>
                        <span className="font-medium">{property.baths}</span>{' '}
                        <span className="font-sans text-xs text-[#525b66]">Baths</span>
                      </div>
                      <span className="text-[#cfd6dc]" aria-hidden="true">|</span>
                      <div>
                        <span className="font-medium">{formatNumber(property.sqft)}</span>{' '}
                        <span className="font-sans text-xs text-[#525b66]">Sq Ft</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[15px] text-[#525b66] leading-relaxed mt-5">
                    {property.summary}
                  </p>

                  <div className="mt-6">
                    <h3 className="font-editorial text-lg font-semibold text-[#111418]">
                      Highlights
                    </h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#111418]">
                      {property.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#1b4332] shrink-0 mt-0.5" strokeWidth={2} />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <dl className="mt-6 pt-5 border-t border-[#e2e6ea] grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-[#525b66]">Year Built</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#111418] mt-0.5">
                        {property.yearBuilt}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#525b66]">Lot</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#111418] mt-0.5">
                        {property.lotSqft ? `${formatNumber(property.lotSqft)} sq ft` : 'Condo'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#525b66]">HOA</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#111418] mt-0.5">
                        {property.hoaMonthly > 0 ? `$${formatNumber(property.hoaMonthly)}/mo` : 'None'}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Right Inquiry Column */}
                <div className="lg:col-span-5 p-6 sm:p-8 bg-[#f8f9fa]">
                  <div className="pb-5 border-b border-[#e2e6ea] flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-[#1b4332] text-white font-editorial text-sm font-semibold flex items-center justify-center shrink-0">
                      {agent.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111418] truncate">
                        {agent.name}
                      </p>
                      <p className="text-xs text-[#525b66] truncate">{agent.role}</p>
                      <p className="text-xs font-mono tabular-nums text-[#525b66] mt-0.5">
                        {agent.phone}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6">
                    <h3 className="font-editorial text-lg font-semibold text-[#111418]">
                      Inquire
                    </h3>

                    {submitted ? (
                      <div className="mt-4 p-4 rounded-xl bg-[#edf4f0] border border-[#b7d3c4]">
                        <p className="text-sm font-semibold text-[#1b4332]">
                          Request Sent
                        </p>
                        <p className="text-xs text-[#111418] mt-1 font-mono tabular-nums">
                          {date} · {tourFormat}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSubmitted(false)}
                          className="mt-3 text-xs font-semibold text-[#1b4332] underline underline-offset-4 cursor-pointer"
                        >
                          Send another
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleFormSubmit} className="mt-4 space-y-4" noValidate>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-[#e2e6ea] rounded-lg">
                          {(['In-Person', 'Live Video'] as const).map((format) => (
                            <button
                              key={format}
                              type="button"
                              onClick={() => setTourFormat(format)}
                              className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                tourFormat === format
                                  ? 'bg-[#1b4332] text-white'
                                  : 'text-[#525b66] hover:text-[#111418]'
                              }`}
                            >
                              {format}
                            </button>
                          ))}
                        </div>

                        <div>
                          <label
                            htmlFor="tour-date"
                            className="block text-xs font-medium text-[#525b66] mb-1.5"
                          >
                            Date
                          </label>
                          <input
                            id="tour-date"
                            type="date"
                            min={todayIso}
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e2e6ea] text-sm font-mono tabular-nums text-[#111418] focus:border-[#1b4332] focus:outline-none"
                            required
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="tour-name"
                            className="block text-xs font-medium text-[#525b66] mb-1.5"
                          >
                            Name
                          </label>
                          <input
                            id="tour-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Jordan Mercer"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:outline-none"
                            required
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="tour-email"
                            className="block text-xs font-medium text-[#525b66] mb-1.5"
                          >
                            Email
                          </label>
                          <input
                            id="tour-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="jordan@example.com"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:outline-none"
                            required
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="tour-phone"
                            className="block text-xs font-medium text-[#525b66] mb-1.5"
                          >
                            Mobile Number
                          </label>
                          <input
                            id="tour-phone"
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+1 (702) 555-0199"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e2e6ea] text-sm font-mono tabular-nums text-[#111418] placeholder:font-sans placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:outline-none"
                            required
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="tour-notes"
                            className="block text-xs font-medium text-[#525b66] mb-1.5"
                          >
                            Note
                          </label>
                          <textarea
                            id="tour-notes"
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Optional message..."
                            className="w-full p-3 rounded-lg bg-white border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:outline-none resize-none"
                          />
                        </div>

                        {error && (
                          <p className="text-xs font-medium text-[#9b2226]" role="alert">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-5 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                        >
                          <Calendar className="w-4 h-4" />
                          <span>{submitting ? 'Sending...' : 'Request Showing'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
