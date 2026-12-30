import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { ArrowRight, Check, Lock, Menu, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { auth } from './firebase';
import {
  DEFAULT_FEATURED_BUY_IDS,
  LOCATION_BOXES,
  PROPERTIES,
  Property,
  PropertyArea,
  PropertyType,
  TourRequest,
  formatPrice,
} from './data/properties';
import {
  fetchPublicProperties,
  submitInquiry,
} from './services/firestoreService';
import { PropertyCard } from './components/PropertyCard';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { PropertyImage } from './components/PropertyImage';
import { AgentProfile } from './components/AgentProfile';
import { AdminPanel } from './components/AdminPanel';
import { ErrorBoundary } from './components/ErrorBoundary';

type TransactionMode = 'buy' | 'rent' | 'sell';

const STORAGE_SAVED_KEY = 'alder_stone_lv_saved_v1';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

const SERVICES = [
  {
    number: '01.',
    title: 'Buyer Representation',
    detail: 'Private access across Summerlin, Desert Shores, and Summerlin North.',
  },
  {
    number: '02.',
    title: 'Seller Advisory',
    detail: 'Architectural staging, pricing strategy, and qualified buyer placement.',
  },
  {
    number: '03.',
    title: 'Relocation & Leasing',
    detail: 'Turnkey property sourcing for desert estates, lakefront homes, and high-rise residences.',
  },
];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mode, setMode] = useState<TransactionMode>('buy');
  const [activeArea, setActiveArea] = useState<PropertyArea | null>(null);
  const [detailProperty, setDetailProperty] = useState<Property | null>(null);
  const areaListingsRef = useRef<HTMLDivElement | null>(null);

  // Firebase Auth & Live Firestore Properties state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [properties, setProperties] = useState<Property[]>(PROPERTIES);
  const [isUsingFallback, setIsUsingFallback] = useState(true);

  // Sell form state
  const [sellArea, setSellArea] = useState<PropertyArea>('Summerlin');
  const [sellType, setSellType] = useState<PropertyType>('House');
  const [sellBeds, setSellBeds] = useState('3');
  const [sellAddress, setSellAddress] = useState('');
  const [sellName, setSellName] = useState('');
  const [sellPhone, setSellPhone] = useState('');
  const [sellError, setSellError] = useState<string | null>(null);
  const [sellSubmitting, setSellSubmitting] = useState(false);
  const [sellSubmitted, setSellSubmitted] = useState(false);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setAuthUser(nextUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const loadProperties = useCallback(async () => {
    try {
      const liveProps = await fetchPublicProperties();
      if (liveProps.length > 0) {
        setProperties(liveProps);
        setIsUsingFallback(false);
      } else {
        setProperties(PROPERTIES);
        setIsUsingFallback(true);
      }
    } catch (err) {
      console.error('Using starter properties while catalog loads:', err);
      setProperties(PROPERTIES);
      setIsUsingFallback(true);
    }
  }, []);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [menuOpen]);

  const flagshipProperty =
    properties.find((p) => p.id === 'red-rock-vista-modern') ??
    properties.find((p) => p.featured) ??
    properties[0];

  const modeProperties = useMemo(() => {
    if (mode === 'rent') {
      return properties.filter((p) => p.status === 'For Rent');
    }
    return properties.filter((p) => p.status === 'For Sale');
  }, [mode, properties]);

  const featuredProperties = useMemo(() => {
    if (mode === 'rent') {
      const flagged = modeProperties.filter((p) => p.featured);
      return (flagged.length > 0 ? flagged : modeProperties).slice(0, 6);
    }
    const flagged = modeProperties.filter((p) => p.featured);
    if (flagged.length > 0) {
      return flagged.slice(0, 6);
    }
    return DEFAULT_FEATURED_BUY_IDS.map((id) => properties.find((p) => p.id === id)).filter(
      (p): p is Property => p !== undefined && p.status === 'For Sale'
    );
  }, [mode, modeProperties, properties]);

  const areaCounts = useMemo(() => {
    const counts: Record<PropertyArea, number> = {
      Summerlin: 0,
      'Desert Shores': 0,
      'Summerlin North': 0,
    };
    for (const p of modeProperties) {
      counts[p.area] += 1;
    }
    return counts;
  }, [modeProperties]);

  const openedListings = useMemo(() => {
    if (!activeArea) return [];
    return modeProperties.filter((p) => p.area === activeArea);
  }, [activeArea, modeProperties]);

  const handleOpenArea = (area: PropertyArea) => {
    setActiveArea(area);
  };

  useEffect(() => {
    if (!activeArea) return;
    const timer = window.setTimeout(() => {
      areaListingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [activeArea]);

  const handleModeChange = (nextMode: TransactionMode) => {
    setMode(nextMode);
    setActiveArea(null);
    if (nextMode === 'sell') {
      setSellSubmitted(false);
      setSellError(null);
    }
  };

  const toggleSaveProperty = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddTourRequest = async (req: Omit<TourRequest, 'id' | 'createdAt'>) => {
    await submitInquiry({
      inquiryType: 'tour',
      propertyId: req.propertyId,
      propertyTitle: req.propertyTitle,
      name: req.name,
      email: req.email,
      phone: req.phone,
      date: req.date,
      tourFormat: req.tourFormat,
      notes: req.notes,
    });
  };

  const handleAgentMessage = async (payload: { name: string; phone: string; message: string }) => {
    await submitInquiry({
      inquiryType: 'message',
      name: payload.name,
      email: '',
      phone: payload.phone,
      notes: payload.message,
    });
  };

  const handleSellSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sellAddress.trim().length < 4) {
      setSellError('Enter your property address.');
      return;
    }
    if (sellName.trim().length < 2) {
      setSellError('Enter your name.');
      return;
    }
    if (sellPhone.trim().length < 7) {
      setSellError('Enter your phone number or email.');
      return;
    }
    setSellError(null);
    setSellSubmitting(true);
    try {
      const contact = sellPhone.trim();
      const isEmail = contact.includes('@');
      await submitInquiry({
        inquiryType: 'sell',
        area: sellArea,
        propertyType: sellType,
        beds: sellBeds,
        address: sellAddress.trim(),
        name: sellName.trim(),
        email: isEmail ? contact : '',
        phone: isEmail ? '' : contact,
        notes: `Valuation request for ${sellType} (${sellBeds} beds) in ${sellArea}.`,
      });
      setSellSubmitted(true);
      setSellAddress('');
      setSellName('');
      setSellPhone('');
    } catch {
      setSellError('Could not submit valuation request. Please try again.');
    } finally {
      setSellSubmitting(false);
    }
  };

  if (adminOpen) {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          <AdminPanel
            user={authUser}
            authReady={authReady}
            properties={properties}
            isUsingFallback={isUsingFallback}
            onPropertiesChanged={loadProperties}
            onClose={() => setAdminOpen(false)}
          />
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#f8f9fa] text-[#111418] flex flex-col">
        {/* Top Bar: Brand + Three-Line Menu Drawer (About, Listings, Services) */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#e2e6ea]">
          <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between gap-8 relative">
            <a
              href="#top"
              className="font-editorial text-xl font-semibold tracking-tight text-[#111418] whitespace-nowrap shrink-0"
            >
              Alder &amp; Stone
            </a>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={menuOpen}
                className="w-10 h-10 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] flex items-center justify-center text-[#111418] transition-colors cursor-pointer"
              >
                {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="fixed inset-0 z-30"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <motion.nav
                      aria-label="Site menu"
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="absolute right-0 top-12 z-40 w-52 bg-white border border-[#e2e6ea] rounded-xl shadow-lg py-2 origin-top-right"
                    >
                      <a
                        href="#about"
                        onClick={() => setMenuOpen(false)}
                        className="block px-5 py-3 text-sm font-medium text-[#111418] hover:bg-[#f8f9fa] hover:text-[#1b4332] transition-colors"
                      >
                        About
                      </a>
                      <a
                        href="#listings"
                        onClick={() => setMenuOpen(false)}
                        className="block px-5 py-3 text-sm font-medium text-[#111418] hover:bg-[#f8f9fa] hover:text-[#1b4332] transition-colors"
                      >
                        Listings
                      </a>
                      <a
                        href="#services"
                        onClick={() => setMenuOpen(false)}
                        className="block px-5 py-3 text-sm font-medium text-[#111418] hover:bg-[#f8f9fa] hover:text-[#1b4332] transition-colors"
                      >
                        Services
                      </a>
                      <div className="my-1 border-t border-[#e2e6ea]" />
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setAdminOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-5 py-3 text-left text-sm font-medium text-[#1b4332] hover:bg-[#edf4f0] transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Admin</span>
                      </button>
                    </motion.nav>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main id="top" className="flex-1">
          {/* Hero Section */}
          <section className="bg-white border-b border-[#e2e6ea]">
            <div className="max-w-[1240px] mx-auto px-6 py-10 lg:py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EASE_OUT }}
                  className="lg:col-span-5 flex flex-col justify-center"
                >
                  <h1 className="font-editorial text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.1] tracking-tight text-[#111418] max-w-[14ch]">
                    Las Vegas &amp; Summerlin Homes
                  </h1>
                  <p className="text-sm text-[#525b66] mt-4">
                    Summerlin · Desert Shores · Summerlin North
                  </p>
                  <div className="mt-7">
                    <a
                      href="#listings"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      <span>Explore Locations</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>
                </motion.div>

                {flagshipProperty && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
                    className="lg:col-span-7"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailProperty(flagshipProperty)}
                      className="group relative block w-full h-[320px] sm:h-[400px] lg:h-[420px] rounded-xl overflow-hidden bg-[#f1f3f5] text-left cursor-pointer"
                    >
                      <PropertyImage
                        src={flagshipProperty.image}
                        alt={flagshipProperty.imageAlt}
                        title={flagshipProperty.title}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        priority
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                        <div className="min-w-0">
                          <p className="font-editorial text-xl sm:text-2xl font-semibold truncate">
                            {flagshipProperty.title}
                          </p>
                          <p className="text-xs text-white/80 mt-0.5 truncate">
                            {flagshipProperty.area}
                          </p>
                        </div>
                        <p className="font-mono text-lg font-medium tabular-nums shrink-0">
                          {formatPrice(flagshipProperty.price, flagshipProperty.status)}
                        </p>
                      </div>
                    </button>
                  </motion.div>
                )}
              </div>
            </div>
          </section>

          {/* Agent Profile + Claire Bennett Awards Showcase directly above Listings */}
          <AgentProfile onSendMessage={handleAgentMessage} />

          {/* Listings Section: Buy / Rent / Sell + 3 Parallel Scenic Location Boxes + Featured Properties */}
          <section id="listings" className="py-12 lg:py-16 scroll-mt-16">
            <div className="max-w-[1240px] mx-auto px-6">
              {/* Header Row with Buy / Rent / Sell Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
                <div className="flex items-baseline gap-3">
                  <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#111418]">
                    {mode === 'sell' ? 'Sell Your Home' : 'Listings'}
                  </h2>
                  {mode !== 'sell' && (
                    <span className="font-mono text-xs tabular-nums text-[#525b66]">
                      {modeProperties.length} {mode === 'rent' ? 'Rentals' : 'For Sale'} · 3 Locations
                    </span>
                  )}
                </div>

                {/* Buy | Rent | Sell Interactive Segmented Control */}
                <div
                  role="tablist"
                  aria-label="Buy, Rent, or Sell"
                  className="inline-flex items-center gap-1 p-1 bg-white border border-[#e2e6ea] rounded-lg self-start sm:self-auto"
                >
                  {(
                    [
                      { id: 'buy', label: 'Buy' },
                      { id: 'rent', label: 'Rent' },
                      { id: 'sell', label: 'Sell' },
                    ] as const
                  ).map((tab) => {
                    const isActive = mode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleModeChange(tab.id)}
                        className={`px-5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'bg-[#1b4332] text-white'
                            : 'text-[#525b66] hover:text-[#111418] hover:bg-[#f8f9fa]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                {mode === 'sell' ? (
                  <motion.div
                    key="sell-panel"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                    className="bg-white border border-[#e2e6ea] rounded-2xl p-6 sm:p-8 lg:p-10"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                      <div className="lg:col-span-5">
                        <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#111418]">
                          List with Claire Bennett
                        </h3>
                        <p className="text-sm text-[#525b66] leading-relaxed mt-3">
                          Request a private home valuation across Summerlin, Desert Shores, or
                          Summerlin North.
                        </p>

                        <dl className="mt-6 pt-6 border-t border-[#e2e6ea] grid grid-cols-2 gap-4">
                          <div>
                            <dt className="text-xs text-[#525b66]">Avg. Sale Time</dt>
                            <dd className="font-mono text-xl font-medium tabular-nums text-[#111418] mt-0.5">
                              12 Days
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-[#525b66]">List-to-Sale</dt>
                            <dd className="font-mono text-xl font-medium tabular-nums text-[#111418] mt-0.5">
                              99.4%
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="lg:col-span-7">
                        {sellSubmitted ? (
                          <div className="p-6 rounded-xl bg-[#edf4f0] border border-[#b7d3c4]">
                            <div className="flex items-center gap-2 text-[#1b4332] font-semibold text-base">
                              <Check className="w-5 h-5" />
                              <span>Valuation Request Received</span>
                            </div>
                            <p className="text-sm text-[#111418] mt-2">
                              Claire Bennett will contact you with a market report for your{' '}
                              <span className="font-medium">{sellArea}</span> {sellType.toLowerCase()}.
                            </p>
                            <button
                              type="button"
                              onClick={() => setSellSubmitted(false)}
                              className="mt-4 text-xs font-semibold text-[#1b4332] underline underline-offset-4 cursor-pointer"
                            >
                              Submit another property
                            </button>
                          </div>
                        ) : (
                          <form onSubmit={handleSellSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                            <div>
                              <label
                                htmlFor="sell-area"
                                className="block text-xs font-medium text-[#525b66] mb-1.5"
                              >
                                Location
                              </label>
                              <select
                                id="sell-area"
                                value={sellArea}
                                onChange={(e) => setSellArea(e.target.value as PropertyArea)}
                                className="w-full h-11 px-3.5 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] focus:border-[#1b4332] focus:bg-white focus:outline-none cursor-pointer"
                              >
                                <option value="Summerlin">Summerlin</option>
                                <option value="Desert Shores">Desert Shores</option>
                                <option value="Summerlin North">Summerlin North</option>
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="sell-type"
                                  className="block text-xs font-medium text-[#525b66] mb-1.5"
                                >
                                  Type
                                </label>
                                <select
                                  id="sell-type"
                                  value={sellType}
                                  onChange={(e) => setSellType(e.target.value as PropertyType)}
                                  className="w-full h-11 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] focus:border-[#1b4332] focus:bg-white focus:outline-none cursor-pointer"
                                >
                                  <option value="House">House</option>
                                  <option value="Estate">Estate</option>
                                  <option value="Townhome">Townhome</option>
                                  <option value="Condo">Condo</option>
                                </select>
                              </div>
                              <div>
                                <label
                                  htmlFor="sell-beds"
                                  className="block text-xs font-medium text-[#525b66] mb-1.5"
                                >
                                  Beds
                                </label>
                                <select
                                  id="sell-beds"
                                  value={sellBeds}
                                  onChange={(e) => setSellBeds(e.target.value)}
                                  className="w-full h-11 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm font-mono text-[#111418] focus:border-[#1b4332] focus:bg-white focus:outline-none cursor-pointer"
                                >
                                  <option value="2">2</option>
                                  <option value="3">3</option>
                                  <option value="4">4</option>
                                  <option value="5+">5+</option>
                                </select>
                              </div>
                            </div>

                            <div className="sm:col-span-2">
                              <label
                                htmlFor="sell-address"
                                className="block text-xs font-medium text-[#525b66] mb-1.5"
                              >
                                Property Address
                              </label>
                              <input
                                id="sell-address"
                                type="text"
                                value={sellAddress}
                                onChange={(e) => setSellAddress(e.target.value)}
                                placeholder="e.g. 10420 Canyon Rim Drive, Las Vegas, NV"
                                className="w-full h-11 px-3.5 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                                required
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="sell-name"
                                className="block text-xs font-medium text-[#525b66] mb-1.5"
                              >
                                Your Name
                              </label>
                              <input
                                id="sell-name"
                                type="text"
                                value={sellName}
                                onChange={(e) => setSellName(e.target.value)}
                                placeholder="Morgan Ellis"
                                className="w-full h-11 px-3.5 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                                required
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="sell-phone"
                                className="block text-xs font-medium text-[#525b66] mb-1.5"
                              >
                                Phone or Email
                              </label>
                              <input
                                id="sell-phone"
                                type="text"
                                value={sellPhone}
                                onChange={(e) => setSellPhone(e.target.value)}
                                placeholder="+1 (702) 555-0199"
                                className="w-full h-11 px-3.5 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                                required
                              />
                            </div>

                            {sellError && (
                              <p className="sm:col-span-2 text-xs font-medium text-[#9b2226]" role="alert">
                                {sellError}
                              </p>
                            )}

                            <div className="sm:col-span-2 pt-1">
                              <button
                                type="submit"
                                disabled={sellSubmitting}
                                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                              >
                                {sellSubmitting ? 'Submitting...' : 'Request Home Valuation'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`browse-${mode}`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                  >
                    {/* 3 Parallel Clickable Location Boxes with Architectural Photo Backgrounds */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {LOCATION_BOXES.map((box, idx) => {
                        const isSelected = activeArea === box.area;
                        const count = areaCounts[box.area];
                        return (
                          <motion.button
                            key={box.area}
                            type="button"
                            onClick={() => handleOpenArea(box.area)}
                            aria-pressed={isSelected}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT }}
                            whileHover={{ y: -4 }}
                            whileTap={{ scale: 0.99 }}
                            className={`group relative h-[280px] sm:h-[320px] w-full rounded-2xl overflow-hidden text-left cursor-pointer transition-shadow duration-200 ${
                              isSelected
                                ? 'ring-3 ring-[#1b4332] ring-offset-2 ring-offset-[#f8f9fa] shadow-lg'
                                : 'border border-[#e2e6ea] hover:shadow-xl'
                            }`}
                          >
                            <PropertyImage
                              src={box.backgroundImage}
                              alt={box.backgroundAlt}
                              title={box.area}
                              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                            />

                            {/* Measured Contrast Scrim */}
                            <div
                              className={`absolute inset-0 transition-opacity duration-200 ${
                                isSelected
                                  ? 'bg-gradient-to-t from-[#0d2219]/90 via-black/40 to-black/15'
                                  : 'bg-gradient-to-t from-black/85 via-black/35 to-black/10 group-hover:from-black/90'
                              }`}
                            />

                            {/* Top Count */}
                            <div className="absolute top-5 left-5 right-5 flex items-center justify-between text-white">
                              <span className="font-mono text-xs tabular-nums text-white/90">
                                {count} {mode === 'rent' ? 'For Rent' : 'For Sale'}
                              </span>
                              {isSelected && (
                                <span className="text-xs font-medium text-[#95d5b2]">
                                  Viewing
                                </span>
                              )}
                            </div>

                            {/* Area Name & Open Cue */}
                            <div className="absolute bottom-6 left-6 right-6 text-white">
                              <h3 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight leading-tight">
                                {box.area}
                              </h3>
                              <p className="text-xs text-white/80 mt-1.5">
                                {box.subtitle}
                              </p>
                              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-1 transition-transform duration-200">
                                <span>{isSelected ? 'Showing Listings' : 'Open Listings'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </div>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Opened Particular Area Listings */}
                    <AnimatePresence mode="wait">
                      {activeArea && (
                        <motion.div
                          key={`${mode}-${activeArea}`}
                          ref={areaListingsRef}
                          initial={{ opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.35, ease: EASE_OUT }}
                          className="mt-10 pt-10 border-t border-[#e2e6ea] scroll-mt-24"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
                            <div className="flex items-baseline gap-3">
                              <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#111418]">
                                {activeArea}
                              </h3>
                              <span className="font-mono text-xs tabular-nums text-[#525b66]">
                                {openedListings.length} {mode === 'rent' ? 'Rentals' : 'For Sale'}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveArea(null)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#525b66] hover:text-[#111418] transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Close</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                            {openedListings.map((property, idx) => (
                              <PropertyCard
                                key={property.id}
                                property={property}
                                index={idx}
                                isSaved={savedIds.includes(property.id)}
                                onSelect={setDetailProperty}
                                onToggleSave={toggleSaveProperty}
                              />
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Featured Properties Showcase directly below the 3 Location Boxes */}
                    <div className="mt-14 pt-12 border-t border-[#e2e6ea]">
                      <div className="flex items-baseline justify-between gap-4 mb-7">
                        <div className="flex items-baseline gap-3">
                          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111418]">
                            {mode === 'rent' ? 'Featured Rentals' : 'Featured Properties'}
                          </h2>
                          <span className="font-mono text-xs tabular-nums text-[#525b66]">
                            Showcase · {featuredProperties.length} Homes
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                        {featuredProperties.map((property, idx) => (
                          <PropertyCard
                            key={property.id}
                            property={property}
                            index={idx}
                            isSaved={savedIds.includes(property.id)}
                            onSelect={setDetailProperty}
                            onToggleSave={toggleSaveProperty}
                          />
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* Services Section */}
          <section id="services" className="py-16 border-t border-[#e2e6ea] bg-white scroll-mt-16">
            <div className="max-w-[1240px] mx-auto px-6">
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#111418] mb-8">
                Services
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {SERVICES.map((service, idx) => (
                  <motion.div
                    key={service.number}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE_OUT }}
                    className="pt-5 border-t border-[#e2e6ea]"
                  >
                    <p className="font-mono text-xs text-[#1b4332] font-medium">
                      {service.number}
                    </p>
                    <h3 className="font-editorial text-xl font-semibold text-[#111418] mt-2">
                      {service.title}
                    </h3>
                    <p className="text-sm text-[#525b66] leading-relaxed mt-2">
                      {service.detail}
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* About Section */}
          <section id="about" className="py-16 border-t border-[#e2e6ea] bg-[#f8f9fa] scroll-mt-16">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="max-w-[1240px] mx-auto px-6 flex flex-col md:flex-row md:items-start justify-between gap-8"
            >
              <div className="max-w-xl">
                <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#111418]">
                  About
                </h2>
                <p className="text-[15px] text-[#525b66] leading-relaxed mt-4">
                  Alder &amp; Stone is a residential real estate brokerage serving Summerlin,
                  Desert Shores, and Summerlin North.
                </p>
              </div>

              <div className="text-sm text-[#525b66] space-y-1.5 font-mono tabular-nums shrink-0">
                <p className="text-[#111418] font-sans font-semibold">Summerlin Office</p>
                <p>+1 (702) 555-0148</p>
                <p>hello@alderandstone.example</p>
              </div>
            </motion.div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="bg-white border-t border-[#e2e6ea]">
          <div className="max-w-[1240px] mx-auto px-6 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="font-editorial text-lg font-semibold text-[#111418]">
              Alder &amp; Stone
            </p>
            <div className="flex items-center gap-6 text-xs text-[#525b66]">
              <a href="#about" className="hover:text-[#111418] transition-colors">
                About
              </a>
              <a href="#listings" className="hover:text-[#111418] transition-colors">
                Listings
              </a>
              <a href="#services" className="hover:text-[#111418] transition-colors">
                Services
              </a>
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="inline-flex items-center gap-1 hover:text-[#1b4332] transition-colors cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                <span>Admin</span>
              </button>
              <span className="text-[#8c96a2]">© 2026</span>
            </div>
          </div>
        </footer>

        <PropertyDetailModal
          property={detailProperty}
          isSaved={detailProperty ? savedIds.includes(detailProperty.id) : false}
          onClose={() => setDetailProperty(null)}
          onToggleSave={toggleSaveProperty}
          onSubmitTour={handleAddTourRequest}
        />
      </div>
    </MotionConfig>
    </ErrorBoundary>
  );
}
