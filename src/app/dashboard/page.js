'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { LazyMotion, MotionConfig, m, AnimatePresence } from 'motion/react';
import { MagicBentoBoard, MagicBentoCard, KpiSparkline } from '@/components/dashboard/MagicBentoBoard';
import styles from './dashboard.module.css';

const loadMotionFeatures = () => import('motion/react').then((res) => res.domMax);

const TrafficChart = dynamic(() => import('@/components/dashboard/TrafficChart'), {
  ssr: false,
  loading: () => (
    <MagicBentoCard as="section" className={styles.chartSkeleton}>
      <div>
        <h2 className={styles.sectionTitle}>Tren Traffic Unduhan &amp; Closed Won</h2>
        <p className={styles.mutedText}>Memuat grafik tren...</p>
      </div>
      <div className={styles.chartSkeletonBar} />
    </MagicBentoCard>
  ),
});

const SMOOTH_EASE = [0.65, 0, 0.35, 1];
const SMOOTH_TAB_TRANSITION = { duration: 0.32, ease: SMOOTH_EASE };
const CACHE_TTL_MS = 30_000;

function AnimatedNumber({ value }) {
  const spanRef = useRef(null);
  const prevRef = useRef(0);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    const startVal = prevRef.current;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || startVal === value) {
      el.textContent = String(value);
      prevRef.current = value;
      return;
    }

    let rafId = 0;
    const duration = 380;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - (1 - t) * (1 - t); // power2.out
      const current = startVal + (value - startVal) * eased;
      el.textContent = String(Math.round(current));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = value;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      prevRef.current = value;
    };
  }, [value]);

  return <span ref={spanRef}>{value}</span>;
}

const RANGE_TABS = [
  { id: 'today', label: 'Hari ini', fallbackDesc: 'Aktivitas hari ini (WIB)' },
  { id: 'yesterday', label: 'Kemarin', fallbackDesc: 'Aktivitas kemarin (WIB)' },
  { id: 'last_week', label: 'Minggu Lalu', fallbackDesc: 'Minggu kalender lalu Sen–Min (WIB)' },
  { id: 'this_month', label: 'Bulan Ini', fallbackDesc: 'Bulan berjalan (WIB)' },
  { id: 'all', label: 'Semua', fallbackDesc: 'Seluruh riwayat sejak awal (WIB)' },
];

function formatWibTimestamp(isoString) {
  try {
    return (
      new Date(isoString).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return isoString;
  }
}

export default function DashboardPage() {
  const [theme, setTheme] = useState('light');
  const [range, setRange] = useState('this_month');
  const [program, setProgram] = useState('all');

  // Interactive panel view states
  const [stackMode, setStackMode] = useState('category'); // 'category' | 'won'
  const [distTab, setDistTab] = useState('program'); // 'program' | 'company'

  // Detail table filters & pagination (synced with global range)
  const [historyPage, setHistoryPage] = useState(1);
  const [historyCategory, setHistoryCategory] = useState('all');
  const [historyWon, setHistoryWon] = useState('all');
  const [historySearch, setHistorySearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [data, setData] = useState({
    configured: true,
    rangeLabel: '',
    kpis: { total: 0, penawaran: 0, loc: 0, won: 0, avgLabel: '0 / hari', peakLabel: 'Puncak: belum ada data' },
    buckets: [],
    programBreakdown: [],
    distribution: { byProgram: [], byCompany: [] },
    history: { rows: [], total: 0, page: 1, totalPages: 1 },
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isChartTransitioning, setIsChartTransitioning] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [flashRowId, setFlashRowId] = useState(null);
  const [toast, setToast] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const rangeCacheRef = useRef(new Map());
  const inflightPrefetchRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const hasLoadedHistoryRef = useRef(false);
  const prevHistoryKeyRef = useRef('');

  const showToast = useCallback((payload) => {
    setToast(payload);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('revou-theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const initialTheme = savedTheme || (prefersDark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', initialTheme);
      requestAnimationFrame(() => setTheme(initialTheme));
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      document.documentElement.setAttribute('data-theme', nextTheme);
      localStorage.setItem('revou-theme', nextTheme);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (historySearch === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(historySearch);
      setHistoryPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [historySearch, debouncedSearch]);

  const handleRangeChange = (nextRange) => {
    if (nextRange === range) return;
    setRange(nextRange);
    setHistoryPage(1);
  };

  // On-hover / on-focus prefetch for quick filter tabs
  const prefetchRange = useCallback((targetRange) => {
    if (!data.configured || targetRange === range) return;
    const key = `${targetRange}::${program}`;
    const existing = rangeCacheRef.current.get(key);
    if (existing && Date.now() - existing.ts < CACHE_TTL_MS) return;
    if (inflightPrefetchRef.current.has(key)) return;

    inflightPrefetchRef.current.add(key);
    const params = new URLSearchParams({
      range: targetRange,
      program,
      skipHistory: '1',
    });
    fetch(`/api/analytics?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json && json.kpis) {
          rangeCacheRef.current.set(key, {
            ts: Date.now(),
            configured: json.configured,
            rangeLabel: json.rangeLabel,
            kpis: json.kpis,
            buckets: json.buckets,
            programBreakdown: json.programBreakdown || [],
            distribution: json.distribution || { byProgram: [], byCompany: [] },
          });
        }
      })
      .catch(() => {
        // Silently ignore background prefetch errors
      })
      .finally(() => {
        inflightPrefetchRef.current.delete(key);
      });
  }, [data.configured, range, program]);

  // Fetch KPIs, Chart, Stacked Program Breakdown, Distribution & Synced Detail Table
  const fetchSummary = useCallback(async (signal, { force = false, includeHistory = false } = {}) => {
    const cacheKey = `${range}::${program}`;
    const cached = rangeCacheRef.current.get(cacheKey);
    const isCacheFresh = Boolean(cached && Date.now() - cached.ts < CACHE_TTL_MS);

    if (!force && cached) {
      setData((prev) => ({
        ...prev,
        configured: cached.configured,
        rangeLabel: cached.rangeLabel,
        kpis: cached.kpis,
        buckets: cached.buckets,
        programBreakdown: cached.programBreakdown,
        distribution: cached.distribution,
      }));
      if (isCacheFresh && !includeHistory && hasLoadedHistoryRef.current) {
        setIsLoading(false);
        setIsChartTransitioning(false);
        return;
      }
    }

    setIsChartTransitioning(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams({
        range,
        program,
        historyPage: String(historyPage),
        historyCategory,
        historyWon,
        historySearch: debouncedSearch,
      });
      if (!includeHistory && hasLoadedHistoryRef.current) {
        params.set('skipHistory', '1');
      }
      const res = await fetch(`/api/analytics?${params.toString()}`, {
        cache: 'no-store',
        signal,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal memuat data dashboard.');
      }
      const nextProgramBreakdown = json.programBreakdown || [];
      const nextDistribution = json.distribution || { byProgram: [], byCompany: [] };

      rangeCacheRef.current.set(cacheKey, {
        ts: Date.now(),
        configured: json.configured,
        rangeLabel: json.rangeLabel,
        kpis: json.kpis,
        buckets: json.buckets,
        programBreakdown: nextProgramBreakdown,
        distribution: nextDistribution,
      });
      if (json.history) {
        hasLoadedHistoryRef.current = true;
      }
      setData((prev) => ({
        ...prev,
        configured: json.configured,
        rangeLabel: json.rangeLabel || '',
        kpis: json.kpis,
        buckets: json.buckets,
        programBreakdown: nextProgramBreakdown,
        distribution: nextDistribution,
        ...(json.history ? { history: json.history } : {}),
      }));
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Gagal memuat data dashboard.');
      }
    } finally {
      setIsLoading(false);
      setIsChartTransitioning(false);
    }
  }, [range, program, historyPage, historyCategory, historyWon, debouncedSearch]);

  // Unified effect: history now depends on global `range` so every panel stays in sync
  useEffect(() => {
    const controller = new AbortController();
    const historyKey = `${range}|${historyPage}|${historyCategory}|${historyWon}|${debouncedSearch}`;
    const historyChanged = !hasLoadedHistoryRef.current || prevHistoryKeyRef.current !== historyKey;
    prevHistoryKeyRef.current = historyKey;

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchSummary(controller.signal, {
          force: false,
          includeHistory: historyChanged,
        });
      }
    });
    return () => controller.abort();
  }, [range, program, historyPage, historyCategory, historyWon, debouncedSearch, fetchSummary]);

  const handleRefresh = () => {
    rangeCacheRef.current.clear();
    setIsLoading(true);
    fetchSummary(undefined, { force: true, includeHistory: true });
  };

  const handleToggleWon = async (row, { isUndo = false } = {}) => {
    if (updatingId === row.id) return;
    const nextWon = !row.isClosedWon;
    const delta = nextWon ? 1 : -1;
    setUpdatingId(row.id);

    if (nextWon) {
      setFlashRowId(row.id);
      setTimeout(() => setFlashRowId((cur) => (cur === row.id ? null : cur)), 950);
    }

    // Optimistic update on both History row and KPI card
    setData((prev) => ({
      ...prev,
      kpis: {
        ...prev.kpis,
        won: Math.max(0, (prev.kpis.won || 0) + delta),
      },
      history: {
        ...prev.history,
        rows: prev.history.rows.map((r) => (r.id === row.id ? { ...r, isClosedWon: nextWon } : r)),
      },
    }));

    try {
      const res = await fetch(`/api/track/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isClosedWon: nextWon }),
      });
      if (!res.ok) {
        throw new Error('Gagal menyimpan status Closed Won.');
      }
      rangeCacheRef.current.clear();
      if (!isUndo) {
        showToast({
          row: { ...row, isClosedWon: nextWon },
          message: nextWon
            ? `${row.companyName} ditandai Closed Won`
            : `Status Closed Won ${row.companyName} dibatalkan`,
        });
      } else {
        setToast(null);
      }
      // Silent background sync for chart, stacked bar & distribution without clearing table
      fetchSummary(undefined, { force: true, includeHistory: false });
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal memperbarui status.');
      setData((prev) => ({
        ...prev,
        kpis: {
          ...prev.kpis,
          won: Math.max(0, (prev.kpis.won || 0) - delta),
        },
        history: {
          ...prev.history,
          rows: prev.history.rows.map((r) => (r.id === row.id ? { ...r, isClosedWon: !nextWon } : r)),
        },
      }));
    } finally {
      setUpdatingId(null);
    }
  };

  const { kpis, buckets, programBreakdown, distribution, history, rangeLabel } = data;
  const pPct = kpis.total ? Math.round((kpis.penawaran / kpis.total) * 100) : 0;
  const lPct = kpis.total ? 100 - pPct : 0;
  const wonPct = kpis.total ? Math.round((kpis.won / kpis.total) * 100) : 0;
  const maxProgTotal = programBreakdown[0]?.total || 1;
  const activeRangeDesc = rangeLabel || RANGE_TABS.find((t) => t.id === range)?.fallbackDesc || '';
  const showFrom = history.total ? (history.page - 1) * 10 + 1 : 0;
  const showTo = Math.min(history.total, history.page * 10);

  const sparkTotal = buckets.map((b) => (b.penawaran || 0) + (b.loc || 0));
  const sparkPenawaran = buckets.map((b) => b.penawaran || 0);
  const sparkLoc = buckets.map((b) => b.loc || 0);
  const sparkWon = buckets.map((b) => b.won || 0);

  const handleWonMouseMove = (e) => {
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
    btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  };

  const handleWonMouseLeave = (e) => {
    e.currentTarget.style.transform = 'translate(0px, 0px)';
  };

  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
      <div className={styles.page}>
      <header className="app-header">
        <div className="brand-wrapper">
          <Image
            src="/revou-logo.png"
            alt="Logo RevoU"
            width={40}
            height={40}
            style={{ borderRadius: '50%', objectFit: 'contain', boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }}
            priority
          />
          <div className="brand-title-group">
            <h1>Dashboard Tracking Surat</h1>
            <p>Rekap unduhan .DOCX &amp; Google Docs · Zona Waktu WIB</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            aria-pressed={theme === 'dark'}
          >
            <span className="theme-toggle-icon" aria-hidden="true">
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </span>
            <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRefresh}
            disabled={isLoading}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
            <span>{isLoading ? 'Memuat...' : 'Refresh'}</span>
          </button>

          <Link href="/" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Generator Surat</span>
          </Link>
        </div>
      </header>

      <MagicBentoBoard theme={theme}>
      <main className={styles.main}>
        {!data.configured && (
          <div className={styles.setupBanner}>
            <strong>Supabase belum dikonfigurasi.</strong> Tambahkan <code>SUPABASE_URL</code> dan{' '}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> pada <code>.env.local</code> (atau Environment Variables di Vercel),
            lalu jalankan query pada <code>supabase/schema.sql</code> di Supabase SQL Editor.
          </div>
        )}

        {errorMsg && (
          <div className={styles.setupBanner} role="alert">
            {errorMsg}
          </div>
        )}

        {/* Global Quick Date Filter Bar (Auto-syncs KPIs, Chart, Stacked Bar, Distribution & Detail Table) */}
        <section className={`${styles.toolbarRow} ${styles.stagger}`} style={{ '--stagger-i': 0 }}>
          <div className={styles.segmented} role="tablist" aria-label="Filter Tanggal Global">
            {RANGE_TABS.map((t) => {
              const isActive = range === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleRangeChange(t.id)}
                  onMouseEnter={() => prefetchRange(t.id)}
                  onFocus={() => prefetchRange(t.id)}
                  className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                >
                  {isActive && (
                    <m.span
                      layoutId="dashboardRangePill"
                      className={styles.tabPillBg}
                      transition={SMOOTH_TAB_TRANSITION}
                    />
                  )}
                  <span className={styles.tabBtnLabel}>{t.label}</span>
                </button>
              );
            })}
          </div>
          <span className={styles.rangeBadge}>{activeRangeDesc}</span>
        </section>

        {/* 4 KPI Cards (MagicBento + Uniform Sparklines) */}
        <section className={styles.kpiGrid}>
          <MagicBentoCard hoverLift className={styles.stagger} style={{ '--stagger-i': 1 }}>
            <div className={styles.kpiLabel}>Total Surat Didownload</div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}><AnimatedNumber value={kpis.total} /></span>
              <span className={`${styles.kpiPill} mb-tile`}>{kpis.avgLabel}</span>
            </div>
            <KpiSparkline values={sparkTotal} colorVar="--c-total" gradientId="kpi-total" />
            <div className={styles.kpiSub}>{kpis.peakLabel}</div>
          </MagicBentoCard>

          <MagicBentoCard hoverLift className={styles.stagger} style={{ '--stagger-i': 2 }}>
            <div className={styles.kpiLabel}>
              <span style={{ width: 10, height: 10, borderRadius: '9999px', background: 'var(--c-penawaran)', display: 'inline-block' }} />
              Surat Penawaran
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}><AnimatedNumber value={kpis.penawaran} /></span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--c-penawaran)' }}>{pPct}%</span>
            </div>
            <KpiSparkline values={sparkPenawaran} colorVar="--c-penawaran" gradientId="kpi-penawaran" />
            <div className={styles.kpiSub}>9 template offering</div>
          </MagicBentoCard>

          <MagicBentoCard hoverLift className={styles.stagger} style={{ '--stagger-i': 3 }}>
            <div className={styles.kpiLabel}>
              <span style={{ width: 10, height: 10, borderRadius: '2px', background: 'var(--c-loc)', display: 'inline-block' }} />
              Surat LoC
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}><AnimatedNumber value={kpis.loc} /></span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--c-loc)' }}>{lPct}%</span>
            </div>
            <KpiSparkline values={sparkLoc} colorVar="--c-loc" gradientId="kpi-loc" />
            <div className={styles.kpiSub}>10 program LoC</div>
          </MagicBentoCard>

          <MagicBentoCard hoverLift className={styles.stagger} style={{ '--stagger-i': 4 }}>
            <div className={styles.kpiLabel}>
              <span style={{ width: 10, height: 10, borderRadius: '9999px', background: 'var(--c-won)', display: 'inline-block' }} />
              Closed Won
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}><AnimatedNumber value={kpis.won} /></span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--c-won)' }}>{wonPct}% conv.</span>
            </div>
            <KpiSparkline values={sparkWon} colorVar="--c-won" gradientId="kpi-won" />
            <div className={styles.kpiSub}>Dari bookmark history</div>
          </MagicBentoCard>
        </section>

        {/* Traffic Trend Chart */}
        <TrafficChart
          buckets={buckets}
          program={program}
          onProgramChange={setProgram}
          isTransitioning={isChartTransitioning}
        />

        {/* Horizontal Stacked Bar Chart: Distribusi Program yang Diunduh */}
        <MagicBentoCard as="section" className={styles.stagger} style={{ '--stagger-i': 6 }}>
          <div className={styles.stackedHeader}>
            <div className={styles.stackedTitleGroup}>
              <svg
                className={styles.stackedTitleIcon}
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="6" />
                <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
              </svg>
              <h2 className={styles.sectionTitle}>Distribusi Program yang Diunduh</h2>
            </div>

            <div className={styles.stackedHeaderRight}>
              <div className={styles.segmentedSurface} role="tablist" aria-label="Mode Stacked Bar Program">
                {[
                  { id: 'category', label: 'Penawaran vs LoC' },
                  { id: 'won', label: 'Won vs Belum Won' },
                ].map((mode) => {
                  const isActive = stackMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setStackMode(mode.id)}
                      className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                    >
                      {isActive && (
                        <m.span
                          layoutId="programStackModePill"
                          className={styles.tabPillBg}
                          transition={SMOOTH_TAB_TRANSITION}
                        />
                      )}
                      <span className={styles.tabBtnLabel}>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className={styles.stackedCountPill}>{kpis.total} unduhan</span>
            </div>
          </div>

          <div className={styles.stackedLegendRow}>
            <div className={styles.stackedLegendItems}>
              {stackMode === 'category' ? (
                <>
                  <span className={styles.stackedLegendItem}>
                    <span className={styles.stackedLegendSwatch} style={{ background: 'var(--c-penawaran)' }} />
                    Surat Penawaran
                  </span>
                  <span className={styles.stackedLegendItem}>
                    <span className={styles.stackedLegendSwatch} style={{ background: 'var(--c-loc)' }} />
                    Surat LoC
                  </span>
                </>
              ) : (
                <>
                  <span className={styles.stackedLegendItem}>
                    <span className={styles.stackedLegendSwatch} style={{ background: 'var(--c-won)' }} />
                    Closed Won
                  </span>
                  <span className={styles.stackedLegendItem}>
                    <span className={styles.stackedLegendSwatch} style={{ background: 'rgba(148, 163, 184, 0.45)' }} />
                    Belum Won
                  </span>
                </>
              )}
            </div>
          </div>

          <div className={styles.stackedList}>
            {programBreakdown.length === 0 ? (
              <div className={styles.emptyWell}>
                {isLoading ? 'Memuat distribusi program...' : 'Belum ada program yang diunduh pada periode ini.'}
              </div>
            ) : (
              programBreakdown.map((item, idx) => {
                const barWidthPct = Math.max(8, Math.round((item.total / maxProgTotal) * 100));
                const shareOfTotal = kpis.total ? Math.round((item.total / kpis.total) * 100) : 0;
                const seg1Val = stackMode === 'category' ? item.penawaran : item.won;
                const seg2Val = stackMode === 'category' ? item.loc : item.pending;
                const seg1Pct = item.total ? Math.round((seg1Val / item.total) * 100) : 0;
                const seg2Pct = 100 - seg1Pct;
                const seg1Label = stackMode === 'category' ? 'Surat Penawaran' : 'Closed Won';
                const seg2Label = stackMode === 'category' ? 'Surat LoC' : 'Belum Won';
                const hasBothSegs = seg1Val > 0 && seg2Val > 0;

                return (
                  <div key={item.key} className={styles.stackedRow}>
                    <div className={idx === 0 ? styles.stackedRankTop : styles.stackedRankMuted}>
                      {idx + 1}
                    </div>

                    <div className={styles.stackedMainCol}>
                      <div className={styles.stackedProgramName} title={item.name}>
                        {item.name}
                      </div>
                      <div className={styles.stackedBarTrack} style={{ width: `${barWidthPct}%` }}>
                        {seg1Val > 0 && (
                          <div
                            className={`${styles.stackedSeg} ${stackMode === 'category' ? styles.stackedSegPenawaran : styles.stackedSegWon} ${hasBothSegs ? styles.stackedSegStart : styles.stackedSegSingle}`}
                            style={{ width: `${seg1Pct}%` }}
                            title={`${item.name} — ${seg1Label}: ${seg1Val} (${seg1Pct}%)`}
                          />
                        )}
                        {seg2Val > 0 && (
                          <div
                            className={`${styles.stackedSeg} ${stackMode === 'category' ? styles.stackedSegLoc : styles.stackedSegPending} ${hasBothSegs ? styles.stackedSegEnd : styles.stackedSegSingle}`}
                            style={{ width: `${seg2Pct}%` }}
                            title={`${item.name} — ${seg2Label}: ${seg2Val} (${seg2Pct}%)`}
                          />
                        )}
                      </div>
                    </div>

                    <div className={styles.stackedTotalCell}>
                      <span className={styles.stackedTotalNum}>{item.total}</span>
                      <span className={styles.stackedTotalPct}>{shareOfTotal}%</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </MagicBentoCard>

        {/* Rincian Distribusi — Tabel Ringkasan */}
        <MagicBentoCard as="section" className={styles.stagger} style={{ '--stagger-i': 7 }}>
          <div className={styles.toolbarRow}>
            <div>
              <h2 className={styles.sectionTitle}>Rincian Distribusi Surat</h2>
              <p className={styles.mutedText}>
                Ringkasan jumlah surat, porsi, dan konversi Closed Won sesuai periode tanggal aktif
              </p>
            </div>

            <div className={styles.segmentedSurface} role="tablist" aria-label="Tab Rincian Distribusi">
              {[
                { id: 'program', label: 'Per Kategori Program' },
                { id: 'company', label: 'Per Instansi Tujuan' },
              ].map((tab) => {
                const isActive = distTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setDistTab(tab.id)}
                    className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                  >
                    {isActive && (
                      <m.span
                        layoutId="distSummaryTabPill"
                        className={styles.tabPillBg}
                        transition={SMOOTH_TAB_TRANSITION}
                      />
                    )}
                    <span className={styles.tabBtnLabel}>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.tableWrap}>
            {distTab === 'program' ? (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Kategori / Program</th>
                    <th style={{ textAlign: 'right' }}>Jumlah Surat</th>
                    <th style={{ textAlign: 'right' }}>Closed Won</th>
                    <th style={{ textAlign: 'right' }}>Conv. Rate</th>
                    <th style={{ width: '175px' }}>Porsi</th>
                  </tr>
                </thead>
                <tbody>
                  {distribution.byProgram.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '1.75rem 1rem', color: 'var(--revou-muted)' }}>
                        {isLoading ? 'Memuat ringkasan distribusi...' : 'Belum ada data distribusi pada periode ini.'}
                      </td>
                    </tr>
                  ) : (
                    distribution.byProgram.map((item) => {
                      const isPenawaran = item.category === 'penawaran';
                      const sharePct = kpis.total ? Math.round((item.count / kpis.total) * 100) : 0;
                      const colorVar = isPenawaran ? 'var(--c-penawaran)' : 'var(--c-loc)';
                      return (
                        <tr key={`${item.category}::${item.type}`}>
                          <td style={{ fontWeight: 600 }}>
                            <span
                              className={`${styles.distTypePill} ${isPenawaran ? styles.distTypePenawaran : styles.distTypeLoc}`}
                            >
                              {isPenawaran ? 'Penawaran' : 'LoC'}
                            </span>
                            {item.name}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                            {item.count}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--c-won)', fontVariantNumeric: 'tabular-nums' }}>
                            {item.won}
                          </td>
                          <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                            {item.convRate}%
                          </td>
                          <td>
                            <div className={styles.distShareCell}>
                              <div className={styles.distShareTrack}>
                                <div
                                  style={{
                                    width: `${sharePct}%`,
                                    height: '100%',
                                    background: colorVar,
                                    borderRadius: 9999,
                                    transition: 'width 0.3s ease',
                                  }}
                                />
                              </div>
                              <span className={styles.distShareVal}>{sharePct}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Instansi / Perusahaan Tujuan</th>
                    <th style={{ textAlign: 'right' }}>Penawaran</th>
                    <th style={{ textAlign: 'right' }}>LoC</th>
                    <th style={{ textAlign: 'right' }}>Total Surat</th>
                    <th style={{ textAlign: 'right' }}>Closed Won</th>
                  </tr>
                </thead>
                <tbody>
                  {distribution.byCompany.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '1.75rem 1rem', color: 'var(--revou-muted)' }}>
                        {isLoading ? 'Memuat ringkasan instansi...' : 'Belum ada data instansi pada periode ini.'}
                      </td>
                    </tr>
                  ) : (
                    distribution.byCompany.map((item) => (
                      <tr key={item.companyName.toLowerCase()}>
                        <td style={{ fontWeight: 600 }}>{item.companyName}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--c-penawaran)', fontVariantNumeric: 'tabular-nums' }}>
                          {item.penawaran}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--c-loc)', fontVariantNumeric: 'tabular-nums' }}>
                          {item.loc}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                          {item.total}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--c-won)', fontVariantNumeric: 'tabular-nums' }}>
                          {item.won}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </MagicBentoCard>

        {/* Tabel Detail Daftar Surat (Otomatis sinkron dengan Filter Tanggal Global) */}
        <MagicBentoCard as="section" className={styles.stagger} style={{ '--stagger-i': 8 }}>
          <div className={styles.toolbarRow}>
            <div>
              <h2 className={styles.sectionTitle}>Daftar Detail Surat</h2>
              <p className={styles.mutedText}>
                Otomatis mengikuti Filter Tanggal Global · 10 surat per halaman — klik status untuk toggle Closed Won
              </p>
            </div>

            <div className={styles.historyFilters}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Cari penerima / program..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                aria-label="Cari daftar surat"
              />
              <select
                className={styles.selectInput}
                value={historyCategory}
                onChange={(e) => {
                  setHistoryCategory(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="Filter Kategori"
              >
                <option value="all">Semua Kategori</option>
                <option value="penawaran">Surat Penawaran</option>
                <option value="loc">Surat LoC</option>
              </select>
              <select
                className={styles.selectInput}
                value={historyWon}
                onChange={(e) => {
                  setHistoryWon(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="Filter Status Closed Won"
              >
                <option value="all">Semua Status</option>
                <option value="won">Closed Won</option>
                <option value="pending">Belum Won</option>
              </select>
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Tanggal Dibuat</th>
                  <th>Nama Penerima / Lead</th>
                  <th>Tujuan / Kategori</th>
                  <th style={{ textAlign: 'right' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--revou-muted)' }}>
                      {isLoading ? 'Memuat daftar surat...' : 'Belum ada surat yang cocok pada periode ini.'}
                    </td>
                  </tr>
                ) : (
                  history.rows.map((row) => {
                    const isPenawaran = row.letterCategory === 'penawaran';
                    const colorVar = isPenawaran ? 'var(--c-penawaran)' : 'var(--c-loc)';
                    return (
                      <tr key={row.id} className={flashRowId === row.id ? styles.rowFlashWon : undefined}>
                        <td style={{ color: 'var(--revou-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {formatWibTimestamp(row.createdAt)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{row.companyName}</td>
                        <td>
                          <div className={styles.detailTargetWrap}>
                            <span className={styles.catBadge}>
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: isPenawaran ? '9999px' : '2px',
                                  background: colorVar,
                                  display: 'inline-block',
                                }}
                              />
                              {isPenawaran ? 'Penawaran' : 'LoC'}
                            </span>
                            <span style={{ color: 'var(--revou-muted)' }}>{row.programName}</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <m.button
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onMouseMove={handleWonMouseMove}
                            onMouseLeave={handleWonMouseLeave}
                            onClick={() => handleToggleWon(row)}
                            disabled={updatingId === row.id}
                            aria-pressed={row.isClosedWon}
                            className={`${styles.wonBtn} ${row.isClosedWon ? styles.wonBtnActive : ''} ${updatingId === row.id ? styles.wonBtnLoading : ''} ${flashRowId === row.id && row.isClosedWon ? styles.wonBtnJustWon : ''}`}
                          >
                            <m.span
                              key={updatingId === row.id ? 'spin-icon' : row.isClosedWon ? 'won-icon' : 'pending-icon'}
                              initial={{ scale: 0.7, opacity: 0.5 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ duration: 0.35, ease: SMOOTH_EASE }}
                              style={{ display: 'inline-flex', alignItems: 'center' }}
                            >
                              {updatingId === row.id ? (
                                <svg className={styles.neonSpinner} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                                  <circle cx="12" cy="12" r="9" opacity="0.25" />
                                  <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
                                </svg>
                              ) : row.isClosedWon ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                  <path d="M5 3a2 2 0 0 0-2 2v16l9-4 9 4V5a2 2 0 0 0-2-2H5zm5.293 9.707 4.5-4.5 1.414 1.414-5.914 5.914-3.207-3.207 1.414-1.414 1.793 1.793z" />
                                </svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                </svg>
                              )}
                            </m.span>
                            <span>{updatingId === row.id ? 'Menyimpan...' : row.isClosedWon ? 'Closed Won' : 'Tandai Won'}</span>
                          </m.button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className={styles.pagination}>
            <div>
              Menampilkan {showFrom}–{showTo} dari {history.total} surat
            </div>
            <div className={styles.pageBtns}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.76rem' }}
                disabled={history.page <= 1 || isLoading}
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </button>
              <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                Hal {history.page} / {history.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.76rem' }}
                disabled={history.page >= history.totalPages || isLoading}
                onClick={() => setHistoryPage((p) => p + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </MagicBentoCard>
      </main>
      </MagicBentoBoard>

      <AnimatePresence>
        {toast && (
          <m.div
            className={styles.toast}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.32, ease: SMOOTH_EASE }}
          >
            <span className={styles.toastDot} aria-hidden="true" />
            <span>{toast.message}</span>
            <button
              type="button"
              className={styles.toastUndoBtn}
              onClick={() => handleToggleWon(toast.row, { isUndo: true })}
            >
              Batalkan
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
    </LazyMotion>
  );
}
