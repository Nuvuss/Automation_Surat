import { createClient } from '@supabase/supabase-js';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const ipHits = new Map();

let cachedClient = null;
let cachedKey = '';

export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    return { client: null, configured: false };
  }

  const cacheSignature = `${url}::${key.slice(0, 12)}`;
  if (!cachedClient || cachedKey !== cacheSignature) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKey = cacheSignature;
  }

  return { client: cachedClient, configured: true };
}

export function isValidLetterSelection(category, typeId) {
  if (category === 'penawaran') {
    return OFFERING_PROGRAMS.some((p) => p.id === typeId);
  }
  if (category === 'loc') {
    return LOC_PROGRAMS.some((p) => p.id === typeId);
  }
  return false;
}

export function getProgramDisplayName(category, typeId) {
  const list = category === 'penawaran' ? OFFERING_PROGRAMS : LOC_PROGRAMS;
  return list.find((p) => p.id === typeId)?.name || typeId;
}

export function sanitizeCompanyName(raw) {
  if (typeof raw !== 'string') return '-';
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 120);
  return cleaned || '-';
}

export function checkWriteGuard(request) {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return { allowed: false, status: 403, error: 'Cross-site request rejected.' };
  }

  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
  const now = Date.now();
  const entry = ipHits.get(ip);

  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    ipHits.set(ip, { windowStart: now, count: 1 });
    return { allowed: true };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, status: 429, error: 'Terlalu banyak permintaan. Coba lagi sebentar.' };
  }

  entry.count += 1;
  return { allowed: true };
}
