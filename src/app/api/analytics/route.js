import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getProgramDisplayName } from '@/lib/supabase-server';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_PAGE_SIZE = 10;

const VALID_RANGES = new Set(['today', 'yesterday', 'last_week', 'this_month', 'all']);

const CANONICAL_PROGRAMS = {
  itb: { key: 'itb_lead', name: 'RevoU X ITB — Data-Driven & AI Decision Making' },
  itb_lead: { key: 'itb_lead', name: 'RevoU X ITB — Data-Driven & AI Decision Making' },
  itb_ds: { key: 'itb_ds', name: 'RevoU X ITB — Applied Data Science with AI' },
  binus: { key: 'binus_ai', name: 'RevoU X BINUS — Applied AI, Analytics & Automation' },
  binus_ai: { key: 'binus_ai', name: 'RevoU X BINUS — Applied AI, Analytics & Automation' },
  binus_cyber: { key: 'binus_cyber', name: 'RevoU X BINUS — Applied Cybersecurity with AI' },
  ui_fin: { key: 'ui_fin', name: 'RevoU X UI — AI-Enabled Strategic Finance' },
  its_ops: { key: 'its_ops', name: 'RevoU X ITS — AI for Leaders: Smart Operations' },
  hr: { key: 'hr', name: 'Strategic HR with AI' },
  fsda: { key: 'fsda', name: 'Full Stack Data Analytics (FSDA)' },
  fsdm: { key: 'fsdm', name: 'Full Stack Digital Marketing (FSDM)' },
  fsse: { key: 'fsse', name: 'Full Stack Software Engineering (FSSE)' },
};

function getCanonicalProgram(letterCategory, letterType) {
  if (CANONICAL_PROGRAMS[letterType]) {
    return CANONICAL_PROGRAMS[letterType];
  }
  return {
    key: letterType || 'other',
    name: getProgramDisplayName(letterCategory, letterType),
  };
}

function toWibDate(isoOrDate) {
  const ms = typeof isoOrDate === 'number' ? isoOrDate : new Date(isoOrDate).getTime();
  return new Date(ms + WIB_OFFSET_MS);
}

function getWibStartOfDayMs(wibDate) {
  return Date.UTC(wibDate.getUTCFullYear(), wibDate.getUTCMonth(), wibDate.getUTCDate()) - WIB_OFFSET_MS;
}

function formatWibShortDate(wibDate) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${wibDate.getUTCDate()} ${months[wibDate.getUTCMonth()]}`;
}

function formatWibFullDate(wibDate) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${wibDate.getUTCDate()} ${months[wibDate.getUTCMonth()]} ${wibDate.getUTCFullYear()}`;
}

function formatWibWeekdayDate(wibDate) {
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  return `${days[wibDate.getUTCDay()]}, ${wibDate.getUTCDate()}`;
}

function formatWibMonthYear(wibDate) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${months[wibDate.getUTCMonth()]} ${String(wibDate.getUTCFullYear()).slice(-2)}`;
}

function getRangeBounds(range, nowMs) {
  const wibNow = toWibDate(nowMs);
  const startTodayMs = getWibStartOfDayMs(wibNow);

  if (range === 'today') {
    return {
      startMs: startTodayMs,
      endExclusiveMs: null,
      rangeLabel: `Hari ini · ${formatWibFullDate(wibNow)} (WIB)`,
    };
  }

  if (range === 'yesterday') {
    const startYesterdayMs = startTodayMs - DAY_MS;
    return {
      startMs: startYesterdayMs,
      endExclusiveMs: startTodayMs,
      rangeLabel: `Kemarin · ${formatWibFullDate(toWibDate(startYesterdayMs))} (WIB)`,
    };
  }

  if (range === 'last_week') {
    const dayOfWeek = wibNow.getUTCDay(); // 0 = Sun, 1 = Mon, ...
    const daysSinceMonday = (dayOfWeek + 6) % 7;
    const startThisWeekMs = startTodayMs - daysSinceMonday * DAY_MS;
    const startLastWeekMs = startThisWeekMs - 7 * DAY_MS;
    const lastWeekSundayMs = startThisWeekMs - DAY_MS;
    return {
      startMs: startLastWeekMs,
      endExclusiveMs: startThisWeekMs,
      rangeLabel: `Minggu Lalu · ${formatWibShortDate(toWibDate(startLastWeekMs))} – ${formatWibFullDate(toWibDate(lastWeekSundayMs))} (WIB)`,
    };
  }

  if (range === 'this_month') {
    const startMonthMs = Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), 1) - WIB_OFFSET_MS;
    return {
      startMs: startMonthMs,
      endExclusiveMs: null,
      rangeLabel: `Bulan Ini · ${formatWibShortDate(toWibDate(startMonthMs))} – ${formatWibFullDate(wibNow)} (WIB)`,
    };
  }

  return {
    startMs: null,
    endExclusiveMs: null,
    rangeLabel: 'Seluruh riwayat sejak awal (WIB)',
  };
}

function buildDailySpanBuckets(rows, startMs, dayCount) {
  const tickStep = dayCount <= 10 ? 1 : dayCount <= 18 ? 2 : 5;
  const buckets = new Array(dayCount);

  for (let i = 0; i < dayCount; i++) {
    const dFromEnd = dayCount - 1 - i;
    const bucketStart = startMs + i * DAY_MS;
    const dt = toWibDate(bucketStart);
    const shortDate = formatWibShortDate(dt);
    const weekdayDate = formatWibWeekdayDate(dt);
    const label = dayCount <= 7 ? weekdayDate : shortDate;
    const fullLabel = `${weekdayDate} ${shortDate.split(' ')[1]}`;
    buckets[i] = {
      label,
      fullLabel,
      showTick: dFromEnd % tickStep === 0 || i === 0 || dFromEnd === 0,
      penawaran: 0,
      loc: 0,
      won: 0,
    };
  }

  for (const r of rows) {
    const idx = Math.floor((r._ts - startMs) / DAY_MS);
    if (idx >= 0 && idx < dayCount) {
      if (r.letter_category === 'penawaran') buckets[idx].penawaran++;
      else if (r.letter_category === 'loc') buckets[idx].loc++;
      if (r.is_closed_won) buckets[idx].won++;
    }
  }

  return buckets;
}

function buildBuckets(rows, range, bounds, nowMs) {
  const wibNow = toWibDate(nowMs);
  const startTodayMs = getWibStartOfDayMs(wibNow);

  if (range === 'today' || range === 'yesterday') {
    const maxBucketStart =
      range === 'yesterday' ? 22 : Math.max(2, Math.floor(wibNow.getUTCHours() / 2) * 2);
    const bucketCount = Math.floor(maxBucketStart / 2) + 1;
    const buckets = new Array(bucketCount);
    for (let i = 0; i < bucketCount; i++) {
      const h = i * 2;
      const label = `${String(h).padStart(2, '0')}:00`;
      const fullLabel = `${label}–${String(Math.min(23, h + 1)).padStart(2, '0')}:59 WIB`;
      buckets[i] = { label, fullLabel, showTick: true, penawaran: 0, loc: 0, won: 0 };
    }
    for (const r of rows) {
      const hr = toWibDate(r._ts).getUTCHours();
      const idx = Math.floor(hr / 2);
      if (idx >= 0 && idx < bucketCount) {
        if (r.letter_category === 'penawaran') buckets[idx].penawaran++;
        else if (r.letter_category === 'loc') buckets[idx].loc++;
        if (r.is_closed_won) buckets[idx].won++;
      }
    }
    return buckets;
  }

  if (range === 'last_week') {
    return buildDailySpanBuckets(rows, bounds.startMs, 7);
  }

  if (range === 'this_month') {
    const dayCount = Math.max(1, Math.floor((startTodayMs - bounds.startMs) / DAY_MS) + 1);
    return buildDailySpanBuckets(rows, bounds.startMs, dayCount);
  }

  // All-time grouped chronologically by month; if < 2 months, build full daily span from earliest record to today
  const monthMap = new Map();
  let earliestTs = nowMs;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    if (r._ts < earliestTs) earliestTs = r._ts;
    const dt = toWibDate(r._ts);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()).padStart(2, '0')}`;
    if (!monthMap.has(key)) {
      const label = formatWibMonthYear(dt);
      monthMap.set(key, { label, fullLabel: label, showTick: true, penawaran: 0, loc: 0, won: 0 });
    }
    const entry = monthMap.get(key);
    if (r.letter_category === 'penawaran') entry.penawaran++;
    else if (r.letter_category === 'loc') entry.loc++;
    if (r.is_closed_won) entry.won++;
  }

  if (monthMap.size >= 2) {
    return Array.from(monthMap.values());
  }

  if (rows.length === 0) {
    return buildDailySpanBuckets(rows, startTodayMs - 6 * DAY_MS, 7);
  }

  const earliestDayMs = getWibStartOfDayMs(toWibDate(earliestTs));
  const startMs = Math.min(earliestDayMs, startTodayMs - 6 * DAY_MS);
  const dayCount = Math.max(7, Math.floor((startTodayMs - startMs) / DAY_MS) + 1);
  return buildDailySpanBuckets(rows, startMs, dayCount);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get('range');
  const range = VALID_RANGES.has(rawRange) ? rawRange : 'this_month';
  const program = searchParams.get('program') || 'all';
  const historyPage = Math.max(1, Number(searchParams.get('historyPage')) || 1);
  const historyCategory = ['all', 'penawaran', 'loc'].includes(searchParams.get('historyCategory'))
    ? searchParams.get('historyCategory')
    : 'all';
  const historyWon = ['all', 'won', 'pending'].includes(searchParams.get('historyWon'))
    ? searchParams.get('historyWon')
    : 'all';
  const historySearch = (searchParams.get('historySearch') || '').trim().toLowerCase();
  const skipHistory = searchParams.get('skipHistory') === '1';

  const nowMs = Date.now();
  const bounds = getRangeBounds(range, nowMs);

  const { client, configured } = getSupabaseAdmin();
  if (!configured || !client) {
    return NextResponse.json(
      {
        configured: false,
        rangeLabel: bounds.rangeLabel,
        kpis: { total: 0, penawaran: 0, loc: 0, won: 0, avgLabel: '0 / hari', peakLabel: 'Puncak: belum ada data' },
        buckets: [],
        programBreakdown: [],
        distribution: { byProgram: [], byCompany: [] },
        history: { rows: [], total: 0, page: 1, totalPages: 1 },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let aggQuery = client
    .from('download_events')
    .select('id, letter_category, letter_type, company_name, is_closed_won, created_at')
    .order('created_at', { ascending: false })
    .limit(10000);

  if (bounds.startMs !== null) {
    aggQuery = aggQuery.gte('created_at', new Date(bounds.startMs).toISOString());
  }
  if (bounds.endExclusiveMs !== null) {
    aggQuery = aggQuery.lt('created_at', new Date(bounds.endExclusiveMs).toISOString());
  }

  let historyPromise = Promise.resolve({ skipped: true });
  if (!skipHistory) {
    let histQuery = client
      .from('download_events')
      .select('id, letter_category, letter_type, company_name, is_closed_won, closed_won_at, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    if (bounds.startMs !== null) {
      histQuery = histQuery.gte('created_at', new Date(bounds.startMs).toISOString());
    }
    if (bounds.endExclusiveMs !== null) {
      histQuery = histQuery.lt('created_at', new Date(bounds.endExclusiveMs).toISOString());
    }
    if (historyCategory !== 'all') {
      histQuery = histQuery.eq('letter_category', historyCategory);
    }
    if (historyWon === 'won') {
      histQuery = histQuery.eq('is_closed_won', true);
    } else if (historyWon === 'pending') {
      histQuery = histQuery.eq('is_closed_won', false);
    }

    if (historySearch) {
      const safeTerm = historySearch.replace(/[,()%*]/g, ' ').trim();
      const matchingTypeIds = Array.from(
        new Set(
          [...OFFERING_PROGRAMS, ...LOC_PROGRAMS]
            .filter(
              (p) =>
                p.name.toLowerCase().includes(historySearch) ||
                p.id.toLowerCase().includes(historySearch)
            )
            .map((p) => p.id)
        )
      );

      const orClauses = [];
      if (safeTerm) {
        orClauses.push(`company_name.ilike.%${safeTerm}%`);
        orClauses.push(`letter_type.ilike.%${safeTerm}%`);
      }
      if (matchingTypeIds.length > 0) {
        orClauses.push(`letter_type.in.(${matchingTypeIds.join(',')})`);
      }
      if (orClauses.length > 0) {
        histQuery = histQuery.or(orClauses.join(','));
      }
    }

    const from = (historyPage - 1) * HISTORY_PAGE_SIZE;
    const to = from + HISTORY_PAGE_SIZE - 1;
    historyPromise = histQuery.range(from, to).then(({ data, count, error }) => ({ data, count, error }));
  }

  const [aggResult, histResult] = await Promise.all([aggQuery, historyPromise]);
  if (aggResult.error) {
    console.error('Supabase analytics query error:', aggResult.error.message);
    return NextResponse.json({ ok: false, error: 'Gagal mengambil data analitik.' }, { status: 500 });
  }

  const rawAggRows = aggResult.data || [];
  let penawaran = 0;
  let loc = 0;
  let won = 0;
  let oldestTs = nowMs;

  const canonicalMap = new Map();
  const programDistMap = new Map();
  const companyDistMap = new Map();

  const aggRows = rawAggRows.map((r) => {
    const ts = new Date(r.created_at).getTime();
    if (ts < oldestTs) oldestTs = ts;

    const isPenawaran = r.letter_category === 'penawaran';
    const isLoc = r.letter_category === 'loc';
    const isWon = Boolean(r.is_closed_won);

    if (isPenawaran) penawaran++;
    else if (isLoc) loc++;
    if (isWon) won++;

    // 1. Canonical program breakdown (for Horizontal Stacked Bar Chart)
    const canonical = getCanonicalProgram(r.letter_category, r.letter_type);
    if (!canonicalMap.has(canonical.key)) {
      canonicalMap.set(canonical.key, {
        key: canonical.key,
        name: canonical.name,
        penawaran: 0,
        loc: 0,
        won: 0,
        pending: 0,
        total: 0,
      });
    }
    const cEntry = canonicalMap.get(canonical.key);
    if (isPenawaran) cEntry.penawaran++;
    else if (isLoc) cEntry.loc++;
    if (isWon) cEntry.won++;
    else cEntry.pending++;
    cEntry.total++;

    // 2. Distribution by (category, letter_type)
    const pKey = `${r.letter_category}::${r.letter_type}`;
    if (!programDistMap.has(pKey)) {
      programDistMap.set(pKey, {
        category: r.letter_category,
        type: r.letter_type,
        name: getProgramDisplayName(r.letter_category, r.letter_type),
        count: 0,
        won: 0,
      });
    }
    const pEntry = programDistMap.get(pKey);
    pEntry.count++;
    if (isWon) pEntry.won++;

    // 3. Distribution by company/institution (normalized trim + case-insensitive key)
    const rawCompany = (r.company_name || '-').trim() || '-';
    const companyKey = rawCompany.toLowerCase();
    if (!companyDistMap.has(companyKey)) {
      companyDistMap.set(companyKey, {
        companyName: rawCompany,
        penawaran: 0,
        loc: 0,
        total: 0,
        won: 0,
        lastCreatedAt: r.created_at,
      });
    }
    const coEntry = companyDistMap.get(companyKey);
    if (isPenawaran) coEntry.penawaran++;
    else if (isLoc) coEntry.loc++;
    coEntry.total++;
    if (isWon) coEntry.won++;

    return { ...r, _ts: ts };
  });

  const total = aggRows.length;
  const wibNow = toWibDate(nowMs);

  let avgLabel = '0 / hari';
  if (range === 'today') {
    const elapsedHours = Math.max(1, wibNow.getUTCHours() + 1);
    avgLabel = `${(total / elapsedHours).toFixed(1)} / jam`;
  } else if (range === 'yesterday') {
    avgLabel = `${(total / 24).toFixed(1)} / jam`;
  } else if (range === 'last_week') {
    avgLabel = `${(total / 7).toFixed(1)} / hari`;
  } else if (range === 'this_month') {
    const elapsedDays = Math.max(1, wibNow.getUTCDate());
    avgLabel = `${(total / elapsedDays).toFixed(1)} / hari`;
  } else {
    const spanDays = Math.max(1, Math.ceil((nowMs - oldestTs) / DAY_MS));
    avgLabel = `${(total / spanDays).toFixed(1)} / hari`;
  }

  const overallBuckets = buildBuckets(aggRows, range, bounds, nowMs);
  const peakBucket = overallBuckets.reduce((best, cur) => {
    const curSum = cur.penawaran + cur.loc;
    const bestSum = best ? best.penawaran + best.loc : -1;
    return curSum > bestSum ? cur : best;
  }, null);
  const peakSum = peakBucket ? peakBucket.penawaran + peakBucket.loc : 0;
  const peakLabel = peakSum > 0
    ? `Puncak: ${peakSum} surat (${peakBucket.fullLabel || peakBucket.label})`
    : 'Puncak: belum ada data';

  let buckets = overallBuckets;
  if (program !== 'all' && program.includes('::')) {
    const [pCat, pType] = program.split('::');
    const chartRows = aggRows.filter((r) => r.letter_category === pCat && r.letter_type === pType);
    buckets = buildBuckets(chartRows, range, bounds, nowMs);
  }

  const programBreakdown = Array.from(canonicalMap.values()).sort(
    (a, b) => b.total - a.total || b.won - a.won || a.name.localeCompare(b.name)
  );

  const byProgram = Array.from(programDistMap.values())
    .map((item) => ({
      ...item,
      convRate: item.count ? Math.round((item.won / item.count) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || b.won - a.won);

  const byCompany = Array.from(companyDistMap.values()).sort(
    (a, b) => b.total - a.total || b.won - a.won || a.companyName.localeCompare(b.companyName)
  );

  let historyPayload = null;
  if (!skipHistory) {
    if (histResult.error) {
      console.error('Supabase history query error:', histResult.error.message);
      return NextResponse.json({ ok: false, error: 'Gagal memuat history.' }, { status: 500 });
    }
    const historyRows = histResult.data || [];
    const historyTotal = histResult.count || 0;
    const totalPages = Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE_SIZE));
    historyPayload = {
      rows: historyRows.map((r) => ({
        id: r.id,
        letterCategory: r.letter_category,
        letterType: r.letter_type,
        programName: getProgramDisplayName(r.letter_category, r.letter_type),
        companyName: r.company_name || '-',
        isClosedWon: Boolean(r.is_closed_won),
        closedWonAt: r.closed_won_at,
        createdAt: r.created_at,
      })),
      total: historyTotal,
      page: Math.min(historyPage, totalPages),
      totalPages,
    };
  }

  return NextResponse.json(
    {
      configured: true,
      rangeLabel: bounds.rangeLabel,
      kpis: { total, penawaran, loc, won, avgLabel, peakLabel },
      buckets,
      programBreakdown,
      distribution: { byProgram, byCompany },
      ...(historyPayload ? { history: historyPayload } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
