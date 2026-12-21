import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getProgramDisplayName } from '@/lib/supabase-server';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_PAGE_SIZE = 10;

function toWibDate(isoOrDate) {
  const ms = typeof isoOrDate === 'number' ? isoOrDate : new Date(isoOrDate).getTime();
  return new Date(ms + WIB_OFFSET_MS);
}

function getWibStartOfDayMs(wibDate) {
  return Date.UTC(wibDate.getUTCFullYear(), wibDate.getUTCMonth(), wibDate.getUTCDate()) - WIB_OFFSET_MS;
}

function getRangeStartMs(range, nowMs) {
  const wibNow = toWibDate(nowMs);
  const startTodayMs = getWibStartOfDayMs(wibNow);
  if (range === 'daily') return startTodayMs;
  if (range === 'weekly') return startTodayMs - 6 * DAY_MS;
  if (range === 'monthly') return startTodayMs - 29 * DAY_MS;
  return null;
}

function formatWibShortDate(wibDate) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${wibDate.getUTCDate()} ${months[wibDate.getUTCMonth()]}`;
}

function formatWibWeekdayDate(wibDate) {
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  return `${days[wibDate.getUTCDay()]}, ${wibDate.getUTCDate()}`;
}

function formatWibMonthYear(wibDate) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${months[wibDate.getUTCMonth()]} ${String(wibDate.getUTCFullYear()).slice(-2)}`;
}

function buildBuckets(rows, range, nowMs) {
  const wibNow = toWibDate(nowMs);
  const startTodayMs = getWibStartOfDayMs(wibNow);

  if (range === 'daily') {
    const currentHour = wibNow.getUTCHours();
    const maxBucketStart = Math.max(2, Math.floor(currentHour / 2) * 2);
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

  if (range === 'weekly') {
    const startMs = startTodayMs - 6 * DAY_MS;
    const buckets = new Array(7);
    for (let i = 0; i < 7; i++) {
      const bucketStart = startMs + i * DAY_MS;
      const dt = toWibDate(bucketStart);
      const label = formatWibWeekdayDate(dt);
      const fullLabel = `${label} ${formatWibShortDate(dt).split(' ')[1]}`;
      buckets[i] = { label, fullLabel, showTick: true, penawaran: 0, loc: 0, won: 0 };
    }
    for (const r of rows) {
      const idx = Math.floor((r._ts - startMs) / DAY_MS);
      if (idx >= 0 && idx < 7) {
        if (r.letter_category === 'penawaran') buckets[idx].penawaran++;
        else if (r.letter_category === 'loc') buckets[idx].loc++;
        if (r.is_closed_won) buckets[idx].won++;
      }
    }
    return buckets;
  }

  if (range === 'monthly') {
    const startMs = startTodayMs - 29 * DAY_MS;
    const buckets = new Array(30);
    for (let i = 0; i < 30; i++) {
      const d = 29 - i;
      const bucketStart = startMs + i * DAY_MS;
      const dt = toWibDate(bucketStart);
      const label = formatWibShortDate(dt);
      buckets[i] = { label, fullLabel: label, showTick: d % 5 === 0 || d === 0, penawaran: 0, loc: 0, won: 0 };
    }
    for (const r of rows) {
      const idx = Math.floor((r._ts - startMs) / DAY_MS);
      if (idx >= 0 && idx < 30) {
        if (r.letter_category === 'penawaran') buckets[idx].penawaran++;
        else if (r.letter_category === 'loc') buckets[idx].loc++;
        if (r.is_closed_won) buckets[idx].won++;
      }
    }
    return buckets;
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
    return buildBuckets(rows, 'weekly', nowMs);
  }

  const earliestDayMs = getWibStartOfDayMs(toWibDate(earliestTs));
  const startMs = Math.min(earliestDayMs, startTodayMs - 6 * DAY_MS);
  const dayCount = Math.max(7, Math.floor((startTodayMs - startMs) / DAY_MS) + 1);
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

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const range = ['daily', 'weekly', 'monthly', 'all'].includes(searchParams.get('range'))
    ? searchParams.get('range')
    : 'weekly';
  const program = searchParams.get('program') || 'all';
  const historyPage = Math.max(1, Number(searchParams.get('historyPage')) || 1);
  const historyCategory = ['all', 'penawaran', 'loc'].includes(searchParams.get('historyCategory'))
    ? searchParams.get('historyCategory')
    : 'all';
  const historyWon = ['all', 'won', 'pending'].includes(searchParams.get('historyWon'))
    ? searchParams.get('historyWon')
    : 'all';
  const historyPeriod = ['all', 'daily', 'weekly', 'monthly'].includes(searchParams.get('historyPeriod'))
    ? searchParams.get('historyPeriod')
    : 'all';
  const historySearch = (searchParams.get('historySearch') || '').trim().toLowerCase();
  const skipHistory = searchParams.get('skipHistory') === '1';

  const { client, configured } = getSupabaseAdmin();
  if (!configured || !client) {
    return NextResponse.json(
      {
        configured: false,
        kpis: { total: 0, penawaran: 0, loc: 0, won: 0, avgLabel: '0 / hari', peakLabel: 'Puncak: belum ada data' },
        buckets: [],
        topLetters: [],
        history: { rows: [], total: 0, page: 1, totalPages: 1 },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const nowMs = Date.now();
  const rangeStartMs = getRangeStartMs(range, nowMs);

  let aggQuery = client
    .from('download_events')
    .select('id, letter_category, letter_type, is_closed_won, created_at')
    .order('created_at', { ascending: false })
    .limit(10000);

  if (rangeStartMs !== null) {
    aggQuery = aggQuery.gte('created_at', new Date(rangeStartMs).toISOString());
  }

  let historyPromise = Promise.resolve({ skipped: true });
  if (!skipHistory) {
    const historyStartMs = getRangeStartMs(historyPeriod, nowMs);
    let histQuery = client
      .from('download_events')
      .select('id, letter_category, letter_type, company_name, is_closed_won, closed_won_at, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    if (historyStartMs !== null) {
      histQuery = histQuery.gte('created_at', new Date(historyStartMs).toISOString());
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
      // Sanitize PostgREST filter delimiters while preserving normal search text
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
  // Pre-parse timestamps once (O(N)) and compute KPIs + oldest timestamp in a single pass
  let penawaran = 0;
  let loc = 0;
  let won = 0;
  let oldestTs = nowMs;
  const aggRows = rawAggRows.map((r) => {
    const ts = new Date(r.created_at).getTime();
    if (ts < oldestTs) oldestTs = ts;
    if (r.letter_category === 'penawaran') penawaran++;
    else if (r.letter_category === 'loc') loc++;
    if (r.is_closed_won) won++;
    return { ...r, _ts: ts };
  });
  const total = aggRows.length;

  let avgLabel = '0 / hari';
  if (range === 'daily') {
    const elapsedHours = Math.max(1, toWibDate(nowMs).getUTCHours() + 1);
    avgLabel = `${(total / elapsedHours).toFixed(1)} / jam`;
  } else if (range === 'weekly') {
    avgLabel = `${(total / 7).toFixed(1)} / hari`;
  } else if (range === 'monthly') {
    avgLabel = `${(total / 30).toFixed(1)} / hari`;
  } else {
    const spanDays = Math.max(1, Math.ceil((nowMs - oldestTs) / DAY_MS));
    avgLabel = `${(total / spanDays).toFixed(1)} / hari`;
  }

  const overallBuckets = buildBuckets(aggRows, range, nowMs);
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
    buckets = buildBuckets(chartRows, range, nowMs);
  }

  const rankMap = new Map();
  for (const r of aggRows) {
    const key = `${r.letter_category}::${r.letter_type}`;
    if (!rankMap.has(key)) {
      rankMap.set(key, {
        category: r.letter_category,
        type: r.letter_type,
        name: getProgramDisplayName(r.letter_category, r.letter_type),
        count: 0,
      });
    }
    rankMap.get(key).count += 1;
  }
  const topLetters = Array.from(rankMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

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
      kpis: { total, penawaran, loc, won, avgLabel, peakLabel },
      buckets,
      topLetters,
      ...(historyPayload ? { history: historyPayload } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
