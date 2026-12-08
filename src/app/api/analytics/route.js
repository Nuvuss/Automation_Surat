import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getProgramDisplayName } from '@/lib/supabase-server';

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
  const buckets = [];
  const wibNow = toWibDate(nowMs);

  if (range === 'daily') {
    const currentHour = wibNow.getUTCHours();
    const maxBucketStart = Math.max(2, Math.floor(currentHour / 2) * 2);
    for (let h = 0; h <= maxBucketStart; h += 2) {
      const label = `${String(h).padStart(2, '0')}:00`;
      const fullLabel = `${label}–${String(Math.min(23, h + 1)).padStart(2, '0')}:59 WIB`;
      let penawaran = 0;
      let loc = 0;
      let won = 0;
      for (const r of rows) {
        const hr = toWibDate(r.created_at).getUTCHours();
        if (hr >= h && hr < h + 2) {
          if (r.letter_category === 'penawaran') penawaran++;
          else if (r.letter_category === 'loc') loc++;
          if (r.is_closed_won) won++;
        }
      }
      buckets.push({ label, fullLabel, showTick: true, penawaran, loc, won });
    }
    return buckets;
  }

  if (range === 'weekly') {
    const startTodayMs = getWibStartOfDayMs(wibNow);
    for (let d = 6; d >= 0; d--) {
      const bucketStart = startTodayMs - d * DAY_MS;
      const bucketEnd = bucketStart + DAY_MS;
      const dt = toWibDate(bucketStart);
      const label = formatWibWeekdayDate(dt);
      const fullLabel = `${label} ${formatWibShortDate(dt).split(' ')[1]}`;
      let penawaran = 0;
      let loc = 0;
      let won = 0;
      for (const r of rows) {
        const t = new Date(r.created_at).getTime();
        if (t >= bucketStart && t < bucketEnd) {
          if (r.letter_category === 'penawaran') penawaran++;
          else if (r.letter_category === 'loc') loc++;
          if (r.is_closed_won) won++;
        }
      }
      buckets.push({ label, fullLabel, showTick: true, penawaran, loc, won });
    }
    return buckets;
  }

  if (range === 'monthly') {
    const startTodayMs = getWibStartOfDayMs(wibNow);
    for (let d = 29; d >= 0; d--) {
      const bucketStart = startTodayMs - d * DAY_MS;
      const bucketEnd = bucketStart + DAY_MS;
      const dt = toWibDate(bucketStart);
      const label = formatWibShortDate(dt);
      let penawaran = 0;
      let loc = 0;
      let won = 0;
      for (const r of rows) {
        const t = new Date(r.created_at).getTime();
        if (t >= bucketStart && t < bucketEnd) {
          if (r.letter_category === 'penawaran') penawaran++;
          else if (r.letter_category === 'loc') loc++;
          if (r.is_closed_won) won++;
        }
      }
      buckets.push({ label, fullLabel: label, showTick: d % 5 === 0 || d === 0, penawaran, loc, won });
    }
    return buckets;
  }

  // All-time grouped chronologically by month; fall back to weekly buckets if < 2 months
  const monthMap = new Map();
  const sortedAsc = [...rows].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  for (const r of sortedAsc) {
    const dt = toWibDate(r.created_at);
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
  return buildBuckets(rows, 'weekly', nowMs);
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
      historyPromise = histQuery.limit(1000).then(({ data, error }) => ({ data, error, isSearch: true }));
    } else {
      const from = (historyPage - 1) * HISTORY_PAGE_SIZE;
      const to = from + HISTORY_PAGE_SIZE - 1;
      historyPromise = histQuery.range(from, to).then(({ data, count, error }) => ({ data, count, error, isSearch: false }));
    }
  }

  const [aggResult, histResult] = await Promise.all([aggQuery, historyPromise]);
  if (aggResult.error) {
    console.error('Supabase analytics query error:', aggResult.error.message);
    return NextResponse.json({ ok: false, error: 'Gagal mengambil data analitik.' }, { status: 500 });
  }

  const aggRows = aggResult.data || [];
  const total = aggRows.length;
  const penawaran = aggRows.filter((r) => r.letter_category === 'penawaran').length;
  const loc = aggRows.filter((r) => r.letter_category === 'loc').length;
  const won = aggRows.filter((r) => r.is_closed_won).length;

  let avgLabel = '0 / hari';
  if (range === 'daily') {
    const elapsedHours = Math.max(1, toWibDate(nowMs).getUTCHours() + 1);
    avgLabel = `${(total / elapsedHours).toFixed(1)} / jam`;
  } else if (range === 'weekly') {
    avgLabel = `${(total / 7).toFixed(1)} / hari`;
  } else if (range === 'monthly') {
    avgLabel = `${(total / 30).toFixed(1)} / hari`;
  } else {
    const oldest = aggRows.length
      ? Math.min(...aggRows.map((r) => new Date(r.created_at).getTime()))
      : nowMs;
    const spanDays = Math.max(1, Math.ceil((nowMs - oldest) / DAY_MS));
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

  let chartRows = aggRows;
  if (program !== 'all' && program.includes('::')) {
    const [pCat, pType] = program.split('::');
    chartRows = aggRows.filter((r) => r.letter_category === pCat && r.letter_type === pType);
  }
  const buckets = buildBuckets(chartRows, range, nowMs);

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
    let historyRows = [];
    let historyTotal = 0;
    if (histResult.isSearch) {
      const matched = (histResult.data || []).filter((r) => {
        const progName = getProgramDisplayName(r.letter_category, r.letter_type).toLowerCase();
        return (
          (r.company_name || '').toLowerCase().includes(historySearch) ||
          progName.includes(historySearch) ||
          r.letter_type.toLowerCase().includes(historySearch)
        );
      });
      historyTotal = matched.length;
      const startIdx = (historyPage - 1) * HISTORY_PAGE_SIZE;
      historyRows = matched.slice(startIdx, startIdx + HISTORY_PAGE_SIZE);
    } else {
      historyRows = histResult.data || [];
      historyTotal = histResult.count || 0;
    }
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
