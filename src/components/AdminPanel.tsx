import { useEffect, useMemo, useState } from 'react';
import {
  User,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Database,
  Edit3,
  ImagePlus,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  auth,
  googleProvider,
  isAuthorizedAdmin,
} from '../firebase';
import {
  AGENTS,
  InquiryRecord,
  InquiryStatus,
  ListingStatus,
  PHOTO_LIBRARY,
  PROPERTIES,
  Property,
  PropertyArea,
  PropertyType,
  formatNumber,
  formatPrice,
} from '../data/properties';
import {
  createProperty,
  deleteInquiry,
  deleteProperty,
  isValidImagePath,
  restoreMissingStarterProperties,
  seedInitialProperties,
  subscribeInquiries,
  updateInquiryStatus,
  updateProperty,
} from '../services/firestoreService';
import { PropertyImage } from './PropertyImage';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  properties: Property[];
  isUsingFallback: boolean;
  onPropertiesChanged: () => Promise<void>;
  onClose: () => void;
}

type AdminTab = 'properties' | 'inquiries';

interface PropertyFormState {
  id: string | null;
  title: string;
  address: string;
  area: PropertyArea;
  cityState: string;
  price: string;
  status: ListingStatus;
  type: PropertyType;
  beds: string;
  baths: string;
  sqft: string;
  lotSqft: string;
  yearBuilt: string;
  hoaMonthly: string;
  daysOnMarket: string;
  openHouse: string;
  image: string;
  images: string[];
  imageAlt: string;
  summary: string;
  highlights: string[];
  agentId: string;
  featured: boolean;
}

const DEFAULT_COVER = PHOTO_LIBRARY[0].url;
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ACCESS_CODE_SESSION_KEY = 'alder_stone_admin_gate_v1';
const ACCESS_CODE_SALT = 'alder-stone:';
const ACCESS_CODE_HASH = '90631476392ec3b86817aa2312d20d3167d8cab2d0651b44370f42169e8129d3';

async function verifyAccessCode(code: string): Promise<boolean> {
  const bytes = new TextEncoder().encode(`${ACCESS_CODE_SALT}${code.trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex === ACCESS_CODE_HASH;
}

function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
    if (parsed.error) {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied. Make sure you are signed in with the authorized Google owner account.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw || fallback;
}

function makeEmptyForm(): PropertyFormState {
  return {
    id: null,
    title: '',
    address: '',
    area: 'Summerlin',
    cityState: 'Summerlin, NV 89134',
    price: '950000',
    status: 'For Sale',
    type: 'House',
    beds: '3',
    baths: '2.5',
    sqft: '2400',
    lotSqft: '7500',
    yearBuilt: '2024',
    hoaMonthly: '185',
    daysOnMarket: '1',
    openHouse: '',
    image: DEFAULT_COVER,
    images: [DEFAULT_COVER],
    imageAlt: '',
    summary: '',
    highlights: [],
    agentId: 'claire-bennett',
    featured: false,
  };
}

function propertyToForm(p: Property): PropertyFormState {
  const rawGallery = p.images && p.images.length > 0 ? p.images : [p.image];
  const uniqueGallery = Array.from(new Set([p.image, ...rawGallery].filter(Boolean)));
  return {
    id: p.id,
    title: p.title,
    address: p.address,
    area: p.area,
    cityState: p.cityState,
    price: String(p.price),
    status: p.status,
    type: p.type,
    beds: String(p.beds),
    baths: String(p.baths),
    sqft: String(p.sqft),
    lotSqft: p.lotSqft !== null ? String(p.lotSqft) : '',
    yearBuilt: String(p.yearBuilt),
    hoaMonthly: String(p.hoaMonthly),
    daysOnMarket: String(p.daysOnMarket),
    openHouse: p.openHouse ?? '',
    image: p.image,
    images: uniqueGallery.length > 0 ? uniqueGallery : [DEFAULT_COVER],
    imageAlt: p.imageAlt,
    summary: p.summary,
    highlights: [...p.highlights],
    agentId: p.agentId,
    featured: Boolean(p.featured),
  };
}

function getStatusBadgeClass(status: InquiryStatus): string {
  switch (status) {
    case 'confirmed':
      return 'bg-[#edf4f0] text-[#1b4332] border-[#b7d3c4]';
    case 'completed':
      return 'bg-[#eff3f6] text-[#273849] border-[#cbd5e1]';
    case 'cancelled':
      return 'bg-[#fdf2f2] text-[#9b2226] border-[#f2c6c6]';
    default:
      return 'bg-[#fff8eb] text-[#8a5a00] border-[#f0d8a8]';
  }
}

function getInquiryTypeLabel(type: InquiryRecord['inquiryType']): string {
  switch (type) {
    case 'tour':
      return 'Tour Request';
    case 'sell':
      return 'Sell Valuation';
    default:
      return 'Agent Message';
  }
}

const INPUT_CLASS =
  'w-full h-10 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] focus:bg-white focus:border-[#1b4332] focus:outline-none';
const NUM_INPUT_CLASS = `${INPUT_CLASS} font-mono tabular-nums`;
const LABEL_CLASS = 'block text-xs font-medium text-[#525b66] mb-1.5';

export function AdminPanel({
  user,
  authReady,
  properties,
  isUsingFallback,
  onPropertiesChanged,
  onClose,
}: AdminPanelProps) {
  const [codeUnlocked, setCodeUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ACCESS_CODE_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('properties');
  const [refreshing, setRefreshing] = useState(false);

  // Properties state
  const [searchTerm, setSearchTerm] = useState('');
  const [areaFilter, setAreaFilter] = useState<'All' | PropertyArea>('All');
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<PropertyFormState>(() => makeEmptyForm());
  const [savingProp, setSavingProp] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [newHighlight, setNewHighlight] = useState('');
  const [confirmDeletePropId, setConfirmDeletePropId] = useState<string | null>(null);
  const [busyPropId, setBusyPropId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  // Inquiries state
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(true);
  const [inquiriesError, setInquiriesError] = useState<string | null>(null);
  const [inquiryFilter, setInquiryFilter] = useState<'all' | InquiryStatus>('all');
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>({});
  const [updatingInqId, setUpdatingInqId] = useState<string | null>(null);
  const [confirmDeleteInqId, setConfirmDeleteInqId] = useState<string | null>(null);

  const authorized = isAuthorizedAdmin(user);

  const showNotice = (message: string, isError = false) => {
    setToast({ message, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    if (!authorized || !codeUnlocked) {
      setInquiries([]);
      setInquiriesLoading(false);
      return;
    }

    setInquiriesLoading(true);
    setInquiriesError(null);
    const unsubscribe = subscribeInquiries(
      (list) => {
        setInquiries(list);
        setInquiriesLoading(false);
      },
      (err) => {
        setInquiriesError(formatFriendlyError(err, 'Could not load inquiries.'));
        setInquiriesLoading(false);
      }
    );

    return () => unsubscribe();
  }, [authorized, codeUnlocked]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && editorOpen) {
        setEditorOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [editorOpen]);

  // Prevent 30 -> 1 data loss if admin edits/adds/deletes before manual import.
  // Only triggered by an explicit admin write action.
  const ensureCatalogSeededBeforeWrite = async () => {
    if (isUsingFallback) {
      await seedInitialProperties();
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onPropertiesChanged();
      showNotice('Catalog synced.');
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not refresh catalog.'), true);
    } finally {
      setRefreshing(false);
    }
  };

  const handleUnlockWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessCodeInput.trim()) {
      setCodeError('Enter the access code.');
      return;
    }
    setCheckingCode(true);
    setCodeError(null);
    try {
      const ok = await verifyAccessCode(accessCodeInput);
      if (!ok) {
        setCodeError('Incorrect access code.');
        setAccessCodeInput('');
        return;
      }
      try {
        sessionStorage.setItem(ACCESS_CODE_SESSION_KEY, '1');
      } catch {
        // Ignore session storage errors
      }
      setCodeUnlocked(true);
      setAccessCodeInput('');
    } catch {
      setCodeError('Unable to verify code. Please try again.');
    } finally {
      setCheckingCode(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!codeUnlocked) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = formatFriendlyError(err, 'Unable to sign in with Google.');
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      try {
        sessionStorage.removeItem(ACCESS_CODE_SESSION_KEY);
      } catch {
        // Ignore session storage errors
      }
      setCodeUnlocked(false);
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  };

  const filteredProperties = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return properties.filter((p) => {
      if (areaFilter !== 'All' && p.area !== areaFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q)
      );
    });
  }, [properties, areaFilter, searchTerm]);

  const filteredInquiries = useMemo(() => {
    if (inquiryFilter === 'all') return inquiries;
    return inquiries.filter((item) => item.status === inquiryFilter);
  }, [inquiries, inquiryFilter]);

  const missingStarterCount = useMemo(() => {
    if (isUsingFallback) return PROPERTIES.length;
    const existingSet = new Set(properties.map((p) => p.id));
    return PROPERTIES.filter((p) => !existingSet.has(p.id)).length;
  }, [isUsingFallback, properties]);

  const pendingCount = useMemo(
    () => inquiries.filter((item) => item.status === 'pending').length,
    [inquiries]
  );

  const saleCount = useMemo(
    () => properties.filter((p) => p.status === 'For Sale').length,
    [properties]
  );

  const rentCount = useMemo(
    () => properties.filter((p) => p.status === 'For Rent').length,
    [properties]
  );

  const openAddModal = () => {
    const empty = makeEmptyForm();
    setForm(empty);
    setCoverUrlDraft(empty.image);
    setFormError(null);
    setNewPhotoUrl('');
    setNewHighlight('');
    setShowPhotoPicker(false);
    setEditorOpen(true);
  };

  const openEditModal = (p: Property) => {
    const nextForm = propertyToForm(p);
    setForm(nextForm);
    setCoverUrlDraft(nextForm.image);
    setFormError(null);
    setNewPhotoUrl('');
    setNewHighlight('');
    setShowPhotoPicker(false);
    setEditorOpen(true);
  };

  const handleApplyCoverUrl = () => {
    const trimmed = coverUrlDraft.trim();
    if (!isValidImagePath(trimmed)) {
      setFormError('Cover photo URL must start with https:// or / (no base64 data URLs).');
      return;
    }
    setFormError(null);
    setForm((prev) => {
      const rest = prev.images.filter((url) => url !== trimmed);
      return {
        ...prev,
        image: trimmed,
        images: [trimmed, ...rest].slice(0, 10),
      };
    });
  };

  const handleAddPhotoUrl = () => {
    const trimmed = newPhotoUrl.trim();
    if (!isValidImagePath(trimmed)) {
      setFormError('Gallery image URL must start with https:// or / (no base64 data URLs).');
      return;
    }
    if (form.images.length >= 10 && !form.images.includes(trimmed)) {
      setFormError('Maximum 10 gallery photos allowed per property.');
      return;
    }
    setFormError(null);
    setForm((prev) => {
      const nextImages = prev.images.includes(trimmed)
        ? prev.images
        : [...prev.images, trimmed];
      return {
        ...prev,
        image: prev.image || trimmed,
        images: nextImages,
      };
    });
    if (!coverUrlDraft.trim()) setCoverUrlDraft(trimmed);
    setNewPhotoUrl('');
  };

  const handlePickLibraryPhoto = (url: string) => {
    if (form.images.length >= 10 && !form.images.includes(url)) {
      setFormError('Maximum 10 gallery photos allowed per property.');
      return;
    }
    setFormError(null);
    setForm((prev) => {
      const nextCover = prev.image || url;
      const nextImages = prev.images.includes(url) ? prev.images : [...prev.images, url];
      return {
        ...prev,
        image: nextCover,
        images: nextImages,
      };
    });
    if (!form.image) setCoverUrlDraft(url);
  };

  const handleSetCover = (url: string) => {
    setFormError(null);
    setCoverUrlDraft(url);
    setForm((prev) => {
      const rest = prev.images.filter((item) => item !== url);
      return {
        ...prev,
        image: url,
        images: [url, ...rest],
      };
    });
  };

  const handleRemovePhoto = (url: string) => {
    setForm((prev) => {
      const nextImages = prev.images.filter((item) => item !== url);
      const nextCover = prev.image === url ? nextImages[0] ?? '' : prev.image;
      setCoverUrlDraft(nextCover);
      return {
        ...prev,
        images: nextImages,
        image: nextCover,
      };
    });
  };

  const handleAddHighlight = () => {
    const trimmed = newHighlight.trim();
    if (!trimmed) return;
    if (form.highlights.length >= 12) {
      setFormError('Maximum 12 highlights allowed.');
      return;
    }
    setFormError(null);
    setForm((prev) => ({
      ...prev,
      highlights: [...prev.highlights, trimmed],
    }));
    setNewHighlight('');
  };

  const handleRemoveHighlight = (index: number) => {
    setForm((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== index),
    }));
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      setFormError('Property title must be at least 2 characters.');
      return;
    }
    if (form.address.trim().length < 2) {
      setFormError('Street address is required.');
      return;
    }
    const priceNum = Number(form.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setFormError('Enter a valid positive price.');
      return;
    }
    const bedsNum = Number(form.beds);
    const bathsNum = Number(form.baths);
    const sqftNum = Number(form.sqft);
    if (!Number.isFinite(bedsNum) || bedsNum < 0 || bedsNum > 30) {
      setFormError('Bedrooms must be between 0 and 30.');
      return;
    }
    if (!Number.isFinite(bathsNum) || bathsNum < 0 || bathsNum > 30) {
      setFormError('Bathrooms must be between 0 and 30.');
      return;
    }
    if (!Number.isFinite(sqftNum) || sqftNum < 100) {
      setFormError('Square footage must be at least 100.');
      return;
    }

    const effectiveCover = (coverUrlDraft.trim() || form.image.trim());
    if (!isValidImagePath(effectiveCover)) {
      setFormError('Add a valid cover photo URL starting with https:// or / (or pick from the Photo Library).');
      return;
    }

    const lotParsed = form.lotSqft.trim() ? Number(form.lotSqft) : null;
    if (lotParsed !== null && (!Number.isFinite(lotParsed) || lotParsed < 0)) {
      setFormError('Lot sq ft must be a positive number or left blank for condos.');
      return;
    }

    const finalGallery = Array.from(
      new Set([effectiveCover, ...form.images].filter((u) => isValidImagePath(u)))
    ).slice(0, 10);

    setSavingProp(true);
    setFormError(null);
    try {
      await ensureCatalogSeededBeforeWrite();

      const payload: Omit<Property, 'id'> = {
        title: form.title.trim(),
        address: form.address.trim(),
        area: form.area,
        cityState: form.cityState.trim() || `${form.area}, NV`,
        price: Math.round(priceNum),
        status: form.status,
        type: form.type,
        beds: bedsNum,
        baths: bathsNum,
        sqft: Math.round(sqftNum),
        lotSqft: lotParsed !== null ? Math.round(lotParsed) : null,
        yearBuilt: Number(form.yearBuilt) || 2024,
        hoaMonthly: Math.max(0, Number(form.hoaMonthly) || 0),
        daysOnMarket: Math.max(0, Number(form.daysOnMarket) || 0),
        openHouse: form.openHouse.trim() || null,
        image: effectiveCover,
        images: finalGallery,
        imageAlt: form.imageAlt.trim() || form.title.trim(),
        summary: form.summary.trim(),
        highlights: form.highlights,
        agentId: form.agentId || 'claire-bennett',
        featured: form.featured,
      };

      if (form.id) {
        await updateProperty(form.id, payload);
        showNotice(`Saved changes to "${payload.title}".`);
      } else {
        await createProperty(payload);
        showNotice(`Added "${payload.title}".`);
      }

      await onPropertiesChanged();
      setEditorOpen(false);
    } catch (err) {
      setFormError(formatFriendlyError(err, 'Unable to save property.'));
    } finally {
      setSavingProp(false);
    }
  };

  const handleToggleFeatured = async (p: Property) => {
    setBusyPropId(p.id);
    try {
      await ensureCatalogSeededBeforeWrite();
      const { id, ...rest } = p;
      await updateProperty(id, { ...rest, featured: !p.featured });
      await onPropertiesChanged();
      showNotice(
        p.featured
          ? `Removed "${p.title}" from Featured.`
          : `Marked "${p.title}" as Featured.`
      );
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not update featured status.'), true);
    } finally {
      setBusyPropId(null);
    }
  };

  const handleDeleteProperty = async (p: Property) => {
    setBusyPropId(p.id);
    try {
      await ensureCatalogSeededBeforeWrite();
      await deleteProperty(p.id);
      setConfirmDeletePropId(null);
      await onPropertiesChanged();
      showNotice(`Deleted "${p.title}".`);
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Could not delete property.'), true);
    } finally {
      setBusyPropId(null);
    }
  };

  const handleSeedProperties = async () => {
    setSeeding(true);
    try {
      const count = isUsingFallback
        ? await seedInitialProperties()
        : await restoreMissingStarterProperties(properties.map((p) => p.id));
      setConfirmSeed(false);
      await onPropertiesChanged();
      showNotice(
        isUsingFallback
          ? `Imported ${count} starter properties into Firebase.`
          : `Restored ${count} missing starter properties (your existing edits were kept safe).`
      );
    } catch (err) {
      showNotice(formatFriendlyError(err, 'Failed to import starter properties.'), true);
    } finally {
      setSeeding(false);
    }
  };

  const handleInquiryAction = async (inq: InquiryRecord, nextStatus: InquiryStatus) => {
    setUpdatingInqId(inq.id);
    try {
      const noteText =
        adminNoteDrafts[inq.id] !== undefined ? adminNoteDrafts[inq.id] : inq.adminNotes;
      await updateInquiryStatus(inq.id, nextStatus, noteText);
      showNotice(`Inquiry from ${inq.name} marked as ${nextStatus}.`);
    } catch (err) {
      setInquiriesError(formatFriendlyError(err, 'Could not update inquiry.'));
    } finally {
      setUpdatingInqId(null);
    }
  };

  const handleSaveInquiryNote = async (inq: InquiryRecord) => {
    setUpdatingInqId(inq.id);
    try {
      const noteText =
        adminNoteDrafts[inq.id] !== undefined ? adminNoteDrafts[inq.id] : inq.adminNotes;
      await updateInquiryStatus(inq.id, inq.status, noteText);
      showNotice(`Saved note for ${inq.name}.`);
    } catch (err) {
      setInquiriesError(formatFriendlyError(err, 'Could not save note.'));
    } finally {
      setUpdatingInqId(null);
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    try {
      await deleteInquiry(id);
      setConfirmDeleteInqId(null);
      showNotice('Inquiry deleted.');
    } catch (err) {
      setInquiriesError(formatFriendlyError(err, 'Could not delete inquiry.'));
    }
  };

  // --- Auth Gate Views ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex items-center justify-center p-6">
        <p className="text-sm text-[#525b66] font-mono">Checking session...</p>
      </div>
    );
  }

  if (!codeUnlocked) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex flex-col">
        <header className="bg-white border-b border-[#e2e6ea]">
          <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between">
            <span className="font-editorial text-xl font-semibold text-[#111418]">
              Alder &amp; Stone
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#525b66] hover:text-[#111418] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Site</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="w-full max-w-md bg-white border border-[#e2e6ea] rounded-2xl p-8 text-center shadow-sm"
          >
            <div className="w-12 h-12 rounded-xl bg-[#edf4f0] text-[#1b4332] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#111418] mt-5">
              Enter Access Code
            </h1>
            <p className="text-sm text-[#525b66] mt-2 leading-relaxed">
              Enter your 4-digit admin code to continue to owner sign in.
            </p>

            <form onSubmit={handleUnlockWithCode} className="mt-6 space-y-4" noValidate>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoComplete="off"
                autoFocus
                value={accessCodeInput}
                onChange={(e) => {
                  setAccessCodeInput(e.target.value);
                  setCodeError(null);
                }}
                placeholder="••••"
                aria-label="Admin access code"
                className="w-full h-12 px-4 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-center font-mono text-xl tracking-[0.4em] text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                required
              />

              {codeError && (
                <p className="text-xs font-medium text-[#9b2226]" role="alert">
                  {codeError}
                </p>
              )}

              <button
                type="submit"
                disabled={checkingCode}
                className="w-full h-11 px-5 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {checkingCode ? 'Checking...' : 'Continue'}
              </button>
            </form>
          </motion.div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex flex-col">
        <header className="bg-white border-b border-[#e2e6ea]">
          <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between">
            <span className="font-editorial text-xl font-semibold text-[#111418]">
              Alder &amp; Stone
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#525b66] hover:text-[#111418] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Site</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="w-full max-w-md bg-white border border-[#e2e6ea] rounded-2xl p-8 text-center shadow-sm"
          >
            <div className="w-12 h-12 rounded-xl bg-[#edf4f0] text-[#1b4332] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#111418] mt-5">
              Admin Sign In
            </h1>
            <p className="text-sm text-[#525b66] mt-2 leading-relaxed">
              Manage properties, photos, prices, and buyer inquiries. Only the verified owner
              Google account can unlock this panel.
            </p>

            {authError && (
              <p className="text-xs font-medium text-[#9b2226] mt-4" role="alert">
                {authError}
              </p>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="w-full mt-6 h-11 px-5 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2.5"
            >
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </motion.div>
        </main>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex flex-col">
        <header className="bg-white border-b border-[#e2e6ea]">
          <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between">
            <span className="font-editorial text-xl font-semibold text-[#111418]">
              Alder &amp; Stone
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#525b66] hover:text-[#111418] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Site</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#e2e6ea] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#fdf2f2] text-[#9b2226] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-editorial text-2xl font-semibold text-[#111418] mt-5">
              Access Denied
            </h1>
            <p className="text-sm text-[#525b66] mt-2">
              You are signed in as{' '}
              <span className="font-mono text-[#111418] font-medium">{user.email}</span>. Only the
              verified administrator account can access this panel.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 h-10 px-4 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-medium cursor-pointer"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-10 px-4 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-[#111418] text-sm font-medium cursor-pointer"
              >
                Return to Site
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --- Authorized Admin Console ---
  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#111418] flex flex-col">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#e2e6ea]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525b66] hover:text-[#111418] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Live Site</span>
            </button>
            <span className="text-[#e2e6ea]" aria-hidden="true">|</span>
            <h1 className="font-editorial text-xl font-semibold text-[#111418] truncate">
              Admin Panel
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh listings"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#525b66] hover:text-[#111418] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`fixed bottom-6 right-6 z-50 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 max-w-sm ${
              toast.isError ? 'bg-[#9b2226]' : 'bg-[#1b4332]'
            }`}
            role="status"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8">
        {/* Metrics Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white border border-[#e2e6ea] rounded-xl p-5">
            <p className="text-xs text-[#525b66]">Total Listings</p>
            <p className="font-mono text-2xl font-medium tabular-nums text-[#111418] mt-1">
              {properties.length}
            </p>
            <p className="text-[11px] text-[#525b66] mt-1">
              {isUsingFallback ? 'Starter catalog (auto-syncs on edit)' : 'Synced with Firebase'}
            </p>
          </div>
          <div className="bg-white border border-[#e2e6ea] rounded-xl p-5">
            <p className="text-xs text-[#525b66]">For Sale</p>
            <p className="font-mono text-2xl font-medium tabular-nums text-[#111418] mt-1">
              {saleCount}
            </p>
          </div>
          <div className="bg-white border border-[#e2e6ea] rounded-xl p-5">
            <p className="text-xs text-[#525b66]">For Rent</p>
            <p className="font-mono text-2xl font-medium tabular-nums text-[#111418] mt-1">
              {rentCount}
            </p>
          </div>
          <div className="bg-white border border-[#e2e6ea] rounded-xl p-5">
            <p className="text-xs text-[#525b66]">Pending Inquiries</p>
            <p className="font-mono text-2xl font-medium tabular-nums text-[#1b4332] mt-1">
              {pendingCount}
            </p>
          </div>
        </div>

        {/* Restore / Import Callout whenever starter catalog isn't fully saved in Firestore */}
        {(isUsingFallback || missingStarterCount > 0) && (
          <div className="mb-8 bg-white border border-[#b7d3c4] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#edf4f0] text-[#1b4332] flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#111418]">
                  {isUsingFallback
                    ? 'Save Starter Properties to Firebase'
                    : `Restore ${missingStarterCount} Missing Starter Properties`}
                </h2>
                <p className="text-sm text-[#525b66] mt-0.5">
                  {isUsingFallback
                    ? 'Editing, adding, or deleting any listing automatically syncs all 30 starter properties to Firebase so nothing is lost. You can also import them now.'
                    : `Only ${properties.length} properties are currently saved in Firebase. Click below to restore the missing ${missingStarterCount} starter listings without overwriting your existing edits.`}
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              {confirmSeed ? (
                <>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedProperties}
                    className="px-4 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    {seeding ? 'Restoring...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSeed(false)}
                    className="px-3 py-2.5 rounded-lg border border-[#e2e6ea] text-sm text-[#525b66] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSeed(true)}
                  className="px-5 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  {isUsingFallback
                    ? 'Import 30 Properties'
                    : `Restore ${missingStarterCount} Properties`}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#e2e6ea] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('properties')}
              className={`px-5 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                tab === 'properties'
                  ? 'bg-[#1b4332] text-white'
                  : 'text-[#525b66] hover:text-[#111418]'
              }`}
            >
              Properties ({properties.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('inquiries')}
              className={`px-5 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                tab === 'inquiries'
                  ? 'bg-[#1b4332] text-white'
                  : 'text-[#525b66] hover:text-[#111418]'
              }`}
            >
              Inquiries ({inquiries.length})
              {pendingCount > 0 ? ` · ${pendingCount} New` : ''}
            </button>
          </div>

          {tab === 'properties' && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Property</span>
            </button>
          )}
        </div>

        {/* Properties Tab */}
        {tab === 'properties' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8c96a2] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by title, address, or area..."
                  className="w-full h-11 pl-10 pr-4 rounded-lg bg-white border border-[#e2e6ea] text-sm focus:border-[#1b4332] focus:outline-none"
                />
              </div>

              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value as 'All' | PropertyArea)}
                aria-label="Filter by area"
                className="h-11 px-4 rounded-lg bg-white border border-[#e2e6ea] text-sm text-[#111418] focus:border-[#1b4332] focus:outline-none cursor-pointer"
              >
                <option value="All">All Locations</option>
                <option value="Summerlin">Summerlin</option>
                <option value="Desert Shores">Desert Shores</option>
                <option value="Summerlin North">Summerlin North</option>
              </select>
            </div>

            <div className="bg-white border border-[#e2e6ea] rounded-2xl overflow-hidden divide-y divide-[#e2e6ea]">
              {filteredProperties.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#525b66]">
                  No properties match your filter.
                </div>
              ) : (
                filteredProperties.map((p) => {
                  const photoCount = p.images && p.images.length > 0 ? p.images.length : 1;
                  const isRowBusy = busyPropId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-4 hover:bg-[#fafbfc] transition-colors"
                    >
                      <div className="w-full md:w-32 h-24 md:h-20 rounded-lg overflow-hidden bg-[#f1f3f5] shrink-0">
                        <PropertyImage
                          src={p.image}
                          alt={p.imageAlt}
                          title={p.title}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <h3 className="font-editorial text-lg font-semibold text-[#111418] truncate">
                            {p.title}
                          </h3>
                          <span className="font-mono text-xs text-[#525b66]">
                            {p.status} · {p.area}
                          </span>
                        </div>
                        <p className="text-xs text-[#525b66] mt-0.5 truncate">{p.address}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs font-mono tabular-nums text-[#111418]">
                          <span className="font-semibold text-[#1b4332]">
                            {formatPrice(p.price, p.status)}
                          </span>
                          <span>{p.beds} Beds</span>
                          <span>{p.baths} Baths</span>
                          <span>{formatNumber(p.sqft)} Sq Ft</span>
                          <span className="text-[#525b66]">
                            {photoCount} {photoCount === 1 ? 'Photo' : 'Photos'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleToggleFeatured(p)}
                          title={p.featured ? 'Remove from Featured' : 'Mark as Featured'}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 ${
                            p.featured
                              ? 'border-[#1b4332] bg-[#edf4f0] text-[#1b4332]'
                              : 'border-[#e2e6ea] bg-white text-[#525b66] hover:text-[#111418]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${p.featured ? 'fill-[#1b4332]' : ''}`} />
                          <span className="hidden sm:inline">Featured</span>
                        </button>

                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => openEditModal(p)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer disabled:opacity-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {confirmDeletePropId === p.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleDeleteProperty(p)}
                              className="px-3 py-2 rounded-lg bg-[#9b2226] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                            >
                              {isRowBusy ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePropId(null)}
                              className="px-2.5 py-2 rounded-lg border border-[#e2e6ea] text-xs text-[#525b66] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => setConfirmDeletePropId(p.id)}
                            aria-label={`Delete ${p.title}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:border-[#f2c6c6] hover:text-[#9b2226] text-xs font-medium text-[#525b66] cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Inquiries Tab */}
        {tab === 'inquiries' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setInquiryFilter(status)}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-medium capitalize cursor-pointer transition-colors ${
                    inquiryFilter === status
                      ? 'border-[#1b4332] bg-[#1b4332] text-white'
                      : 'border-[#e2e6ea] bg-white text-[#525b66] hover:text-[#111418]'
                  }`}
                >
                  {status === 'all' ? `All (${inquiries.length})` : status}
                </button>
              ))}
            </div>

            {inquiriesError && (
              <p className="text-sm text-[#9b2226] bg-[#fdf2f2] border border-[#f2c6c6] rounded-xl p-4" role="alert">
                {inquiriesError}
              </p>
            )}

            {inquiriesLoading ? (
              <div className="bg-white border border-[#e2e6ea] rounded-2xl p-10 text-center text-sm text-[#525b66]">
                Loading inquiries...
              </div>
            ) : filteredInquiries.length === 0 ? (
              <div className="bg-white border border-[#e2e6ea] rounded-2xl p-10 text-center">
                <MessageSquare className="w-6 h-6 text-[#8c96a2] mx-auto" />
                <p className="text-sm text-[#525b66] mt-2">
                  No inquiries in this view yet.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInquiries.map((inq) => {
                  const noteDraft =
                    adminNoteDrafts[inq.id] !== undefined ? adminNoteDrafts[inq.id] : inq.adminNotes;
                  const isBusy = updatingInqId === inq.id;

                  return (
                    <div
                      key={inq.id}
                      className="bg-white border border-[#e2e6ea] rounded-2xl p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-editorial text-xl font-semibold text-[#111418]">
                              {inq.name}
                            </h3>
                            <span
                              className={`text-xs font-medium capitalize px-2.5 py-0.5 rounded-md border ${getStatusBadgeClass(
                                inq.status
                              )}`}
                            >
                              {inq.status}
                            </span>
                            <span className="text-xs font-mono text-[#525b66]">
                              {getInquiryTypeLabel(inq.inquiryType)} · {inq.createdAtLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-2 text-xs text-[#525b66] font-mono tabular-nums">
                            {inq.email && (
                              <a
                                href={`mailto:${inq.email}`}
                                className="inline-flex items-center gap-1.5 hover:text-[#1b4332] transition-colors"
                              >
                                <Mail className="w-3.5 h-3.5 text-[#1b4332]" />
                                {inq.email}
                              </a>
                            )}
                            {inq.phone && (
                              <a
                                href={`tel:${inq.phone.replace(/[^\d+]/g, '')}`}
                                className="inline-flex items-center gap-1.5 text-[#111418] font-medium hover:text-[#1b4332] transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5 text-[#1b4332]" />
                                {inq.phone}
                              </a>
                            )}
                            {inq.date && (
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-[#1b4332]" />
                                {inq.date} {inq.tourFormat ? `· ${inq.tourFormat}` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        {confirmDeleteInqId === inq.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteInquiry(inq.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#9b2226] text-white text-xs font-medium cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteInqId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#e2e6ea] text-xs text-[#525b66] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteInqId(inq.id)}
                            aria-label="Delete inquiry"
                            className="p-2 rounded-lg border border-[#e2e6ea] text-[#525b66] hover:text-[#9b2226] hover:border-[#f2c6c6] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {(inq.propertyTitle || inq.address) && (
                        <div className="text-sm text-[#111418] bg-[#f8f9fa] border border-[#e2e6ea] rounded-lg px-4 py-2.5">
                          {inq.propertyTitle && <p className="font-medium">{inq.propertyTitle}</p>}
                          {inq.address && (
                            <p className="text-xs text-[#525b66] mt-0.5">
                              {inq.address}
                              {inq.area ? ` · ${inq.area}` : ''}
                              {inq.propertyType ? ` · ${inq.propertyType}` : ''}
                              {inq.beds ? ` · ${inq.beds} Beds` : ''}
                            </p>
                          )}
                        </div>
                      )}

                      {inq.notes && (
                        <p className="text-sm text-[#525b66] leading-relaxed">“{inq.notes}”</p>
                      )}

                      <div className="pt-3 border-t border-[#e2e6ea] flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
                        <div className="flex-1 flex gap-2">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) =>
                              setAdminNoteDrafts((prev) => ({
                                ...prev,
                                [inq.id]: e.target.value,
                              }))
                            }
                            placeholder="Add private admin note..."
                            aria-label="Admin note"
                            className="flex-1 h-9 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-xs text-[#111418] focus:bg-white focus:border-[#1b4332] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveInquiryNote(inq)}
                            className="px-3 h-9 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer disabled:opacity-60"
                          >
                            Save Note
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {inq.status !== 'confirmed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleInquiryAction(inq, 'confirmed')}
                              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirm</span>
                            </button>
                          )}
                          {inq.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleInquiryAction(inq, 'completed')}
                              className="px-3 h-9 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer disabled:opacity-60"
                            >
                              Mark Completed
                            </button>
                          )}
                          {inq.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleInquiryAction(inq, 'cancelled')}
                              className="px-3 h-9 rounded-lg border border-[#e2e6ea] bg-white hover:text-[#9b2226] hover:border-[#f2c6c6] text-xs font-medium text-[#525b66] cursor-pointer disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add / Edit Property Modal with Sticky Header & Sticky Save Bar */}
      <AnimatePresence>
        {editorOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#111418]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
            onClick={() => setEditorOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="w-full max-w-[920px] max-h-[92vh] bg-white rounded-2xl border border-[#e2e6ea] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Modal Header */}
              <div className="px-6 py-4 border-b border-[#e2e6ea] flex items-center justify-between shrink-0 bg-white">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#111418]">
                    {form.id ? 'Edit Property' : 'Add New Property'}
                  </h2>
                  {form.id && (
                    <p className="text-xs text-[#525b66] mt-0.5 truncate max-w-[420px]">
                      {form.address}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close editor"
                  className="w-9 h-9 rounded-lg border border-[#e2e6ea] flex items-center justify-center text-[#525b66] hover:text-[#111418] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form
                id="admin-property-form"
                onSubmit={handleSaveProperty}
                className="overflow-y-auto flex-1 p-6 space-y-6"
                noValidate
              >
                {formError && (
                  <p className="text-xs font-medium text-[#9b2226] bg-[#fdf2f2] border border-[#f2c6c6] rounded-lg px-4 py-3" role="alert">
                    {formError}
                  </p>
                )}

                {/* Core Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLASS}>Property Title</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Red Rock Vista Modern Estate"
                      className={INPUT_CLASS}
                      required
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Street Address</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                      placeholder="10420 Canyon Rim Drive"
                      className={INPUT_CLASS}
                      required
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>City, State &amp; ZIP</label>
                    <input
                      type="text"
                      value={form.cityState}
                      onChange={(e) => setForm((p) => ({ ...p, cityState: e.target.value }))}
                      placeholder="Las Vegas, NV 89144"
                      className={INPUT_CLASS}
                      required
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Location Area</label>
                    <select
                      value={form.area}
                      onChange={(e) => setForm((p) => ({ ...p, area: e.target.value as PropertyArea }))}
                      className={INPUT_CLASS}
                    >
                      <option value="Summerlin">Summerlin</option>
                      <option value="Desert Shores">Desert Shores</option>
                      <option value="Summerlin North">Summerlin North</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL_CLASS}>Status</label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as ListingStatus }))}
                        className={INPUT_CLASS}
                      >
                        <option value="For Sale">For Sale</option>
                        <option value="For Rent">For Rent</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Type</label>
                      <select
                        value={form.type}
                        onChange={(e) => setForm((p) => ({ ...p, type: e.target.value as PropertyType }))}
                        className={INPUT_CLASS}
                      >
                        <option value="House">House</option>
                        <option value="Estate">Estate</option>
                        <option value="Townhome">Townhome</option>
                        <option value="Condo">Condo</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Price & Specifications */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[#e2e6ea]">
                  <div>
                    <label className={LABEL_CLASS}>
                      Price ({form.status === 'For Rent' ? 'USD/mo' : 'USD'})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.price}
                      onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                      required
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Bedrooms</label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step="1"
                      value={form.beds}
                      onChange={(e) => setForm((p) => ({ ...p, beds: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                      required
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Bathrooms</label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step="0.5"
                      value={form.baths}
                      onChange={(e) => setForm((p) => ({ ...p, baths: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                      required
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Interior Sq Ft</label>
                    <input
                      type="number"
                      min={100}
                      value={form.sqft}
                      onChange={(e) => setForm((p) => ({ ...p, sqft: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                      required
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Lot Sq Ft (optional)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.lotSqft}
                      onChange={(e) => setForm((p) => ({ ...p, lotSqft: e.target.value }))}
                      placeholder="Condo = blank"
                      className={NUM_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Year Built</label>
                    <input
                      type="number"
                      min={1850}
                      max={2035}
                      value={form.yearBuilt}
                      onChange={(e) => setForm((p) => ({ ...p, yearBuilt: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>HOA Monthly ($)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.hoaMonthly}
                      onChange={(e) => setForm((p) => ({ ...p, hoaMonthly: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Days on Market</label>
                    <input
                      type="number"
                      min={0}
                      value={form.daysOnMarket}
                      onChange={(e) => setForm((p) => ({ ...p, daysOnMarket: e.target.value }))}
                      className={NUM_INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Cover Photo & Gallery Manager */}
                <div className="pt-5 border-t border-[#e2e6ea] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#111418]">
                        Photos &amp; Cover Image ({form.images.length}/10)
                      </h3>
                      <p className="text-xs text-[#525b66]">
                        Change the main cover photo, add extra HTTPS URLs, or pick from the built-in library.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPhotoPicker((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer shrink-0"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#1b4332]" />
                      <span>{showPhotoPicker ? 'Hide Photo Library' : 'Open Photo Library'}</span>
                    </button>
                  </div>

                  {/* Direct Cover Photo Preview + Replace URL */}
                  <div className="p-3.5 rounded-xl bg-[#f8f9fa] border border-[#e2e6ea] flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                    <div className="w-full sm:w-36 h-24 rounded-lg overflow-hidden bg-[#e9ecef] shrink-0">
                      <PropertyImage
                        src={form.image}
                        alt="Cover preview"
                        title="Cover photo"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="block text-xs font-medium text-[#111418]">
                        Main Cover Photo URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={coverUrlDraft}
                          onChange={(e) => setCoverUrlDraft(e.target.value)}
                          placeholder="https://... or /src/assets/images/..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCoverUrl();
                            }
                          }}
                          className="flex-1 h-9 px-3 rounded-lg bg-white border border-[#e2e6ea] text-xs font-mono focus:border-[#1b4332] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoverUrl}
                          className="px-3.5 h-9 rounded-lg border border-[#1b4332] text-[#1b4332] hover:bg-[#edf4f0] text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Update Cover
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Add Extra Gallery Photo */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newPhotoUrl}
                      onChange={(e) => setNewPhotoUrl(e.target.value)}
                      placeholder="Add another gallery photo URL (https://...)"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPhotoUrl();
                        }
                      }}
                      className="flex-1 h-10 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-xs font-mono focus:bg-white focus:border-[#1b4332] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddPhotoUrl}
                      className="px-4 h-10 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Add Photo
                    </button>
                  </div>

                  {/* Gallery Thumbnails */}
                  {form.images.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {form.images.map((url, idx) => {
                        const isCover = form.image === url;
                        return (
                          <div
                            key={`${url}-${idx}`}
                            className={`rounded-lg overflow-hidden border ${
                              isCover ? 'border-[#1b4332] ring-2 ring-[#1b4332]/25' : 'border-[#e2e6ea]'
                            }`}
                          >
                            <div className="aspect-[4/3] bg-[#f1f3f5] relative">
                              <PropertyImage
                                src={url}
                                alt={`Photo ${idx + 1}`}
                                title={`Photo ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              {isCover && (
                                <span className="absolute top-1.5 left-1.5 bg-[#1b4332] text-white text-[10px] font-medium px-2 py-0.5 rounded">
                                  Cover
                                </span>
                              )}
                            </div>
                            <div className="p-2 flex items-center justify-between gap-1 bg-white">
                              <button
                                type="button"
                                onClick={() => handleSetCover(url)}
                                className={`text-[11px] font-medium cursor-pointer ${
                                  isCover ? 'text-[#1b4332]' : 'text-[#525b66] hover:text-[#111418]'
                                }`}
                              >
                                {isCover ? 'Primary' : 'Set Cover'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(url)}
                                className="text-[11px] font-medium text-[#9b2226] hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Built-in Architectural Photo Library */}
                  {showPhotoPicker && (
                    <div className="p-3 bg-[#f8f9fa] border border-[#e2e6ea] rounded-xl">
                      <p className="text-xs font-medium text-[#525b66] mb-2.5">
                        Click a photo to add it to this property gallery:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-60 overflow-y-auto pr-1">
                        {PHOTO_LIBRARY.map((item) => {
                          const isCover = form.image === item.url;
                          const selected = form.images.includes(item.url);
                          return (
                            <button
                              key={item.url}
                              type="button"
                              onClick={() => handlePickLibraryPhoto(item.url)}
                              className={`text-left rounded-lg overflow-hidden border transition-colors cursor-pointer relative ${
                                selected ? 'border-[#1b4332] ring-2 ring-[#1b4332]/25' : 'border-[#e2e6ea] hover:border-[#1b4332]'
                              }`}
                            >
                              <div className="aspect-[16/10] bg-[#f1f3f5] relative">
                                <img
                                  src={item.url}
                                  alt={item.label}
                                  className="w-full h-full object-cover"
                                />
                                {selected && (
                                  <span className="absolute top-1 left-1 bg-[#1b4332] text-white text-[10px] font-medium px-1.5 py-0.5 rounded">
                                    {isCover ? 'Cover' : 'Added'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#111418] truncate px-2 py-1 bg-white">
                                {item.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Description, Highlights & Agent */}
                <div className="pt-5 border-t border-[#e2e6ea] space-y-4">
                  <div>
                    <label className={LABEL_CLASS}>Summary</label>
                    <textarea
                      rows={3}
                      value={form.summary}
                      onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                      placeholder="Concise description of architecture, views, and upgrades..."
                      className="w-full p-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm focus:bg-white focus:border-[#1b4332] focus:outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Highlights ({form.highlights.length}/12)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newHighlight}
                        onChange={(e) => setNewHighlight(e.target.value)}
                        placeholder="e.g. Heated saltwater pool with sunken fire pit"
                        className={INPUT_CLASS}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddHighlight();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleAddHighlight}
                        className="px-4 h-10 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-xs font-medium text-[#111418] cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    {form.highlights.length > 0 && (
                      <ul className="mt-2.5 space-y-1.5">
                        {form.highlights.map((h, i) => (
                          <li
                            key={`${h}-${i}`}
                            className="flex items-center justify-between gap-2 text-xs text-[#111418] bg-[#f8f9fa] border border-[#e2e6ea] rounded-lg px-3 py-2"
                          >
                            <span>{h}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveHighlight(i)}
                              className="text-[#9b2226] hover:underline shrink-0 cursor-pointer"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <div>
                      <label className={LABEL_CLASS}>Assigned Agent</label>
                      <select
                        value={form.agentId}
                        onChange={(e) => setForm((p) => ({ ...p, agentId: e.target.value }))}
                        className={INPUT_CLASS}
                      >
                        {AGENTS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Open House (optional)</label>
                      <input
                        type="text"
                        value={form.openHouse}
                        onChange={(e) => setForm((p) => ({ ...p, openHouse: e.target.value }))}
                        placeholder="Sat, 1:00 – 4:00 PM"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <label className="flex items-center gap-2.5 text-sm font-medium text-[#111418] sm:pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.featured}
                        onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                        className="w-4 h-4 accent-[#1b4332]"
                      />
                      <span>Featured Property</span>
                    </label>
                  </div>
                </div>
              </form>

              {/* Sticky Modal Footer */}
              <div className="px-6 py-4 border-t border-[#e2e6ea] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="flex-1 min-w-0">
                  {formError && (
                    <p className="text-xs font-medium text-[#9b2226] truncate" role="alert">
                      {formError}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-end gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-5 py-2.5 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-sm font-medium text-[#525b66] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="admin-property-form"
                    disabled={savingProp}
                    className="px-6 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingProp ? 'Saving...' : form.id ? 'Save Changes' : 'Add Property'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
