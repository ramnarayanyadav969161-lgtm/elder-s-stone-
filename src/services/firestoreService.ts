import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DEFAULT_FEATURED_BUY_IDS,
  InquiryRecord,
  InquiryStatus,
  InquiryType,
  ListingStatus,
  PROPERTIES,
  Property,
  PropertyArea,
  PropertyType,
} from '../data/properties';

const ALLOWED_AREAS: PropertyArea[] = ['Summerlin', 'Desert Shores', 'Summerlin North'];
const ALLOWED_STATUS: ListingStatus[] = ['For Sale', 'For Rent'];
const ALLOWED_TYPES: PropertyType[] = ['House', 'Condo', 'Townhome', 'Estate'];

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

export function isValidImagePath(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/^data:/i.test(trimmed)) return false;
  return /^https:\/\//i.test(trimmed) || /^\/[^/]/.test(trimmed);
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function slugifyPropertyId(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || 'listing'}-${rand}`;
}

function normalizePropertyFromDoc(id: string, data: Record<string, unknown>): Property {
  const area = ALLOWED_AREAS.includes(data.area as PropertyArea)
    ? (data.area as PropertyArea)
    : 'Summerlin';
  const status = ALLOWED_STATUS.includes(data.status as ListingStatus)
    ? (data.status as ListingStatus)
    : 'For Sale';
  const type = ALLOWED_TYPES.includes(data.type as PropertyType)
    ? (data.type as PropertyType)
    : 'House';
  const primaryImage = typeof data.image === 'string' && data.image.trim()
    ? data.image.trim()
    : '/src/assets/images/lv_summerlin_modern_1797054012674.jpg';
  const rawImages = Array.isArray(data.images)
    ? data.images.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const rawHighlights = Array.isArray(data.highlights)
    ? data.highlights.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Untitled Residence',
    address: typeof data.address === 'string' ? data.address : '',
    area,
    cityState: typeof data.cityState === 'string' ? data.cityState : 'Las Vegas, NV',
    price: typeof data.price === 'number' ? data.price : 0,
    status,
    type,
    beds: typeof data.beds === 'number' ? data.beds : 0,
    baths: typeof data.baths === 'number' ? data.baths : 0,
    sqft: typeof data.sqft === 'number' ? data.sqft : 0,
    lotSqft: typeof data.lotSqft === 'number' ? data.lotSqft : null,
    yearBuilt: typeof data.yearBuilt === 'number' ? data.yearBuilt : 2024,
    hoaMonthly: typeof data.hoaMonthly === 'number' ? data.hoaMonthly : 0,
    daysOnMarket: typeof data.daysOnMarket === 'number' ? data.daysOnMarket : 0,
    openHouse: typeof data.openHouse === 'string' && data.openHouse.trim() ? data.openHouse : null,
    image: primaryImage,
    images: rawImages.length > 0 ? rawImages : [primaryImage],
    imageAlt: typeof data.imageAlt === 'string' ? data.imageAlt : String(data.title ?? ''),
    summary: typeof data.summary === 'string' ? data.summary : '',
    highlights: rawHighlights,
    agentId: typeof data.agentId === 'string' ? data.agentId : 'claire-bennett',
    featured: Boolean(data.featured),
  };
}

function sanitizePropertyWrite(input: Omit<Property, 'id'>) {
  const safeCover = isValidImagePath(input.image)
    ? input.image.trim()
    : '/src/assets/images/lv_summerlin_modern_1797054012674.jpg';

  const dedupedImages: string[] = [];
  const candidates = [safeCover, ...(input.images ?? [])];
  for (const url of candidates) {
    const trimmed = url.trim();
    if (isValidImagePath(trimmed) && !dedupedImages.includes(trimmed)) {
      dedupedImages.push(trimmed);
    }
    if (dedupedImages.length >= 10) break;
  }

  const safeHighlights = (input.highlights ?? [])
    .map((h) => clampStr(h, 200))
    .filter((h) => h.length > 0)
    .slice(0, 12);

  const agentIdRaw = clampStr(input.agentId, 64).replace(/[^a-zA-Z0-9_-]/g, '');

  return {
    title: clampStr(input.title, 120),
    address: clampStr(input.address, 160),
    area: ALLOWED_AREAS.includes(input.area) ? input.area : 'Summerlin',
    cityState: clampStr(input.cityState, 80) || 'Las Vegas, NV',
    price: clampNum(input.price, 1, 100000000, 500000),
    status: ALLOWED_STATUS.includes(input.status) ? input.status : 'For Sale',
    type: ALLOWED_TYPES.includes(input.type) ? input.type : 'House',
    beds: clampNum(input.beds, 0, 30, 3),
    baths: clampNum(input.baths, 0, 30, 2),
    sqft: clampNum(input.sqft, 100, 50000, 2000),
    lotSqft:
      input.lotSqft === null || input.lotSqft === undefined || !Number.isFinite(input.lotSqft)
        ? null
        : clampNum(input.lotSqft, 0, 1000000, 0),
    yearBuilt: clampNum(input.yearBuilt, 1850, 2035, 2024),
    hoaMonthly: clampNum(input.hoaMonthly, 0, 50000, 0),
    daysOnMarket: clampNum(input.daysOnMarket, 0, 5000, 0),
    openHouse: input.openHouse && input.openHouse.trim()
      ? clampStr(input.openHouse, 120)
      : null,
    image: safeCover,
    images: dedupedImages.slice(0, 10),
    imageAlt: clampStr(input.imageAlt || input.title, 200),
    summary: clampStr(input.summary, 600),
    highlights: safeHighlights,
    agentId: agentIdRaw.length >= 2 ? agentIdRaw : 'claire-bennett',
    featured: Boolean(input.featured),
  };
}

export async function fetchPublicProperties(): Promise<Property[]> {
  try {
    // Explicit `where('area', 'in', ...)` satisfies the Firestore allow-list rule.
    const q = query(
      collection(db, 'properties'),
      where('area', 'in', ALLOWED_AREAS),
      limit(100)
    );
    const snap = await getDocs(q);
    const areaOrder: Record<PropertyArea, number> = {
      Summerlin: 0,
      'Desert Shores': 1,
      'Summerlin North': 2,
    };
    return snap.docs
      .map((docSnap) =>
        normalizePropertyFromDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      )
      .sort((a, b) => {
        if (Boolean(b.featured) !== Boolean(a.featured)) {
          return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        }
        const areaDiff = areaOrder[a.area] - areaOrder[b.area];
        if (areaDiff !== 0) return areaDiff;
        return a.title.localeCompare(b.title);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'properties');
  }
}

export async function createProperty(
  data: Omit<Property, 'id'>,
  customId?: string
): Promise<string> {
  const propId = customId
    ? customId.replace(/[^a-zA-Z0-9_-]/g, '')
    : slugifyPropertyId(data.title);
  const path = `properties/${propId}`;
  try {
    const payload = sanitizePropertyWrite(data);
    await setDoc(doc(db, 'properties', propId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return propId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProperty(
  id: string,
  data: Omit<Property, 'id'>
): Promise<void> {
  const path = `properties/${id}`;
  try {
    const docRef = doc(db, 'properties', id);
    const existingSnap = await getDoc(docRef);
    const payload = sanitizePropertyWrite(data);

    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(docRef, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProperty(id: string): Promise<void> {
  const path = `properties/${id}`;
  try {
    await deleteDoc(doc(db, 'properties', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialProperties(): Promise<number> {
  try {
    const batch = writeBatch(db);
    for (const prop of PROPERTIES) {
      const { id, ...rest } = prop;
      const payload = sanitizePropertyWrite({
        ...rest,
        images: rest.images && rest.images.length > 0 ? rest.images : [rest.image],
        featured: DEFAULT_FEATURED_BUY_IDS.includes(id),
      });
      batch.set(doc(db, 'properties', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return PROPERTIES.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'properties');
  }
}

export async function restoreMissingStarterProperties(
  existingIds: string[]
): Promise<number> {
  const existingSet = new Set(existingIds);
  const missing = PROPERTIES.filter((prop) => !existingSet.has(prop.id));
  if (missing.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const prop of missing) {
      const { id, ...rest } = prop;
      const payload = sanitizePropertyWrite({
        ...rest,
        images: rest.images && rest.images.length > 0 ? rest.images : [rest.image],
        featured: DEFAULT_FEATURED_BUY_IDS.includes(id),
      });
      batch.set(doc(db, 'properties', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'properties');
  }
}

export interface NewInquiryInput {
  inquiryType: InquiryType;
  propertyId?: string | null;
  propertyTitle?: string | null;
  area?: string | null;
  propertyType?: string | null;
  beds?: string | null;
  address?: string | null;
  name: string;
  email?: string;
  phone?: string;
  date?: string | null;
  tourFormat?: string | null;
  notes?: string;
}

export async function submitInquiry(input: NewInquiryInput): Promise<string> {
  const inquiryId = makeSafeDocId('inq');
  const path = `inquiries/${inquiryId}`;
  try {
    const payload: Record<string, unknown> = {
      inquiryType: input.inquiryType,
      name: clampStr(input.name, 100),
      email: clampStr(input.email, 120),
      phone: clampStr(input.phone, 40),
      notes: clampStr(input.notes, 1000),
      status: 'pending' as InquiryStatus,
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.propertyId) payload.propertyId = clampStr(input.propertyId, 128);
    if (input.propertyTitle) payload.propertyTitle = clampStr(input.propertyTitle, 120);
    if (input.area) payload.area = clampStr(input.area, 64);
    if (input.propertyType) payload.propertyType = clampStr(input.propertyType, 32);
    if (input.beds) payload.beds = clampStr(input.beds, 16);
    if (input.address) payload.address = clampStr(input.address, 160);
    if (input.date) payload.date = clampStr(input.date, 32);
    if (input.tourFormat) payload.tourFormat = clampStr(input.tourFormat, 32);

    await setDoc(doc(db, 'inquiries', inquiryId), payload);
    return inquiryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeInquiries(
  onData: (inquiries: InquiryRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'inquiries'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: InquiryRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const ts = d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null;
        return {
          id: docSnap.id,
          inquiryType: (d.inquiryType as InquiryType) || 'message',
          propertyId: typeof d.propertyId === 'string' ? d.propertyId : null,
          propertyTitle: typeof d.propertyTitle === 'string' ? d.propertyTitle : null,
          area: typeof d.area === 'string' ? d.area : null,
          propertyType: typeof d.propertyType === 'string' ? d.propertyType : null,
          beds: typeof d.beds === 'string' ? d.beds : null,
          address: typeof d.address === 'string' ? d.address : null,
          name: typeof d.name === 'string' ? d.name : 'Unknown',
          email: typeof d.email === 'string' ? d.email : '',
          phone: typeof d.phone === 'string' ? d.phone : '',
          date: typeof d.date === 'string' ? d.date : null,
          tourFormat: typeof d.tourFormat === 'string' ? d.tourFormat : null,
          notes: typeof d.notes === 'string' ? d.notes : '',
          status: (d.status as InquiryStatus) || 'pending',
          adminNotes: typeof d.adminNotes === 'string' ? d.adminNotes : '',
          createdAtMs: ts ? ts.getTime() : 0,
          createdAtLabel: ts
            ? ts.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : 'Just now',
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'inquiries');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateInquiryStatus(
  id: string,
  status: InquiryStatus,
  adminNotes: string
): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    await updateDoc(doc(db, 'inquiries', id), {
      status,
      adminNotes: clampStr(adminNotes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInquiry(id: string): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    await deleteDoc(doc(db, 'inquiries', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
