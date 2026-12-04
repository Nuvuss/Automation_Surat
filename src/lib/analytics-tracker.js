const RECENT_EVENT_COOLDOWN_MS = 5000;
const recentEvents = new Map();

/**
 * Fire-and-forget anonymous export tracking.
 * Never throws or blocks user downloads/exports.
 */
export function trackLetterExport({ letterCategory, letterType, companyName }) {
  if (typeof window === 'undefined') return;
  if (!letterCategory || !letterType) return;

  const cleanCompany = typeof companyName === 'string' ? companyName.trim() : '-';
  const dedupeKey = `${letterCategory}::${letterType}::${cleanCompany.toLowerCase()}`;
  const now = Date.now();
  const lastSent = recentEvents.get(dedupeKey) || 0;
  if (now - lastSent < RECENT_EVENT_COOLDOWN_MS) {
    return;
  }
  recentEvents.set(dedupeKey, now);

  try {
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        letterCategory,
        letterType,
        companyName: cleanCompany || '-',
      }),
      keepalive: true,
    }).catch(() => {
      // Silently ignore network/tracking errors so UX is never disrupted
    });
  } catch {
    // Ignore
  }
}
