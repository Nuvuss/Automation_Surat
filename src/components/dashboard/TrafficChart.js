'use client';

import React, { useState, useRef, useEffect } from 'react';
import { m, AnimatePresence } from 'motion/react';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';
import { MagicBentoCard } from '@/components/dashboard/MagicBentoBoard';
import styles from '@/app/dashboard/dashboard.module.css';

const SERIES_PRESETS = [
  { id: 'all', label: 'Semua (3)', state: { penawaran: true, loc: true, won: true } },
  { id: 'downloads', label: 'Penawaran + LoC', state: { penawaran: true, loc: true, won: false } },
  { id: 'penawaran', label: 'Penawaran', state: { penawaran: true, loc: false, won: false } },
  { id: 'loc', label: 'LoC', state: { penawaran: false, loc: true, won: false } },
  { id: 'won', label: 'Closed Won', state: { penawaran: false, loc: false, won: true } },
];

function getProgramButtonLabel(program) {
  if (!program || program === 'all' || !program.includes('::')) {
    return 'Semua Program';
  }
  const [cat, id] = program.split('::');
  const list = cat === 'penawaran' ? OFFERING_PROGRAMS : LOC_PROGRAMS;
  const found = list.find((p) => p.id === id);
  const prefix = cat === 'penawaran' ? 'Penawaran' : 'LoC';
  return found ? `${prefix} · ${found.name}` : 'Semua Program';
}

const SMOOTH_EASE = [0.65, 0, 0.35, 1];
const SMOOTH_TAB_TRANSITION = { duration: 0.32, ease: SMOOTH_EASE };

export default function TrafficChart({ buckets = [], program, onProgramChange, isTransitioning = false }) {
  const [chartType, setChartType] = useState('line'); // 'line' | 'stacked-bar'
  const [visibleSeries, setVisibleSeries] = useState({
    penawaran: true,
    loc: true,
    won: true,
  });
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [tooltipLeft, setTooltipLeft] = useState(48);
  const [comboOpen, setComboOpen] = useState(false);
  const [comboCategory, setComboCategory] = useState(null);
  const [containerWidth, setContainerWidth] = useState(1040);
  const wrapRef = useRef(null);
  const comboRef = useRef(null);
  const clipRectRef = useRef(null);
  const svgRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const nextW = Math.round(el.getBoundingClientRect().width);
      if (nextW > 0) setContainerWidth(nextW);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!comboOpen) return;
    const handleOutside = (e) => {
      if (comboRef.current && !comboRef.current.contains(e.target)) {
        setComboOpen(false);
        setComboCategory(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setComboOpen(false);
        setComboCategory(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [comboOpen]);

  const toggleSeries = (key) => {
    setVisibleSeries((prev) => {
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && activeCount === 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const applyPreset = (presetState) => {
    setVisibleSeries(presetState);
  };

  // Compute Y-axis max cleanly (for stacked-bar, Penawaran + LoC stack together)
  const activeValues = [];
  for (const b of buckets) {
    if (chartType === 'stacked-bar') {
      const stackedDownload =
        (visibleSeries.penawaran ? b.penawaran : 0) + (visibleSeries.loc ? b.loc : 0);
      activeValues.push(stackedDownload);
      if (visibleSeries.won) activeValues.push(b.won);
    } else {
      if (visibleSeries.penawaran) activeValues.push(b.penawaran);
      if (visibleSeries.loc) activeValues.push(b.loc);
      if (visibleSeries.won) activeValues.push(b.won);
    }
  }
  const rawMax = Math.max(1, ...activeValues);
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const maxVal = step * 4;

  const width = Math.max(540, containerWidth, buckets.length > 15 ? 760 : 540);
  const height = 250;
  const padLeft = 38;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baseY = padTop + chartH;

  const widthRef = useRef(width);
  useEffect(() => {
    widthRef.current = width;
    if (clipRectRef.current) {
      clipRectRef.current.setAttribute('width', String(width));
    }
  }, [width]);

  const bucketsKey = buckets
    .map((b) => `${b.label}:${b.penawaran}:${b.loc}:${b.won}`)
    .join('|');
  const seriesKey = `${visibleSeries.penawaran ? 1 : 0}-${visibleSeries.loc ? 1 : 0}-${visibleSeries.won ? 1 : 0}`;
  const hasEnoughBuckets = buckets.length >= 2;

  useEffect(() => {
    if (!hasEnoughBuckets || chartType !== 'line') return;
    const rect = clipRectRef.current;
    if (!rect) return;
    const targetWidth = widthRef.current;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      rect.setAttribute('width', String(targetWidth));
      return;
    }

    let rafId = 0;
    const duration = 420;
    const startTime = performance.now();
    rect.setAttribute('width', '0');

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - (1 - t) * (1 - t); // power2.out
      rect.setAttribute('width', String(Math.round(targetWidth * eased)));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [bucketsKey, hasEnoughBuckets, seriesKey, chartType]);

  // Coordinates for Line mode vs Bar mode
  const denom = Math.max(1, buckets.length - 1);
  const slotW = chartW / Math.max(1, buckets.length);

  const getX = (i) =>
    chartType === 'stacked-bar'
      ? padLeft + slotW * i + slotW / 2
      : padLeft + (chartW / denom) * i;

  const ptsP = buckets.map((b, i) => ({
    x: getX(i),
    y: padTop + chartH - (b.penawaran / maxVal) * chartH,
  }));
  const ptsL = buckets.map((b, i) => ({
    x: getX(i),
    y: padTop + chartH - (b.loc / maxVal) * chartH,
  }));
  const ptsW = buckets.map((b, i) => ({
    x: getX(i),
    y: padTop + chartH - (b.won / maxVal) * chartH,
  }));

  // Fritsch-Carlson Monotone Cubic Spline (smooth curve with zero overshoot below 0)
  const linePath = (pts) => {
    const n = pts.length;
    if (n === 0) return '';
    if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;

    const slopes = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x || 1;
      slopes.push((pts[i + 1].y - pts[i].y) / dx);
    }

    const tangents = pts.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === n - 1) return slopes[n - 2];
      return slopes[i - 1] * slopes[i] > 0 ? (slopes[i - 1] + slopes[i]) / 2 : 0;
    });

    for (let i = 0; i < n - 1; i++) {
      if (slopes[i] === 0) {
        tangents[i] = 0;
        tangents[i + 1] = 0;
        continue;
      }
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const len = a * a + b * b;
      if (len > 9) {
        const scale = 3 / Math.sqrt(len);
        tangents[i] = scale * a * slopes[i];
        tangents[i + 1] = scale * b * slopes[i];
      }
    }

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const third = (p1.x - p0.x) / 3;
      const c1x = p0.x + third;
      const c1y = Math.min(baseY, Math.max(padTop, p0.y + tangents[i] * third));
      const c2x = p1.x - third;
      const c2y = Math.min(baseY, Math.max(padTop, p1.y - tangents[i + 1] * third));
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };
  const areaPath = (pts) =>
    `${linePath(pts)} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;

  const hitWidth = Math.max(18, chartW / Math.max(1, buckets.length));
  const hoveredBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  const handleHover = (idx, event) => {
    setHoveredIdx(idx);
    if (wrapRef.current && event?.currentTarget) {
      const wrapRect = wrapRef.current.getBoundingClientRect();
      const targetRect = event.currentTarget.getBoundingClientRect();
      const anchorX = targetRect.left - wrapRect.left + targetRect.width / 2;
      // Place tooltip cleanly to the left of crosshair when near right edge, else to the right
      const tooltipW = 195;
      const preferLeft = anchorX > wrapRect.width * 0.62;
      const rawLeft = preferLeft ? anchorX - tooltipW - 14 : anchorX + 14;
      const clampedLeft = Math.min(Math.max(44, wrapRect.width - tooltipW - 10), Math.max(44, rawLeft));
      setTooltipLeft(clampedLeft);
    }
  };

  return (
    <MagicBentoCard as="section" allowOverflow className={styles.stagger} style={{ '--stagger-i': 5 }}>
      {isTransitioning && (
        <div className={styles.chartLoadingTrack} aria-hidden="true">
          <div className={styles.chartLoadingBar} />
        </div>
      )}
      <div className={styles.chartHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Tren Traffic Unduhan &amp; Closed Won</h2>
          <p className={styles.mutedText}>
            {chartType === 'line'
              ? 'Neon Line Chart (WIB, berdasarkan tanggal surat dibuat)'
              : 'Neon Stacked Bar (Penawaran + LoC ditumpuk, Closed Won pendamping)'}
          </p>
        </div>

        <div className={styles.chartControls}>
          {/* Chart Type Switcher: Line vs Stacked Bar */}
          <div className={styles.segmentedSurface} role="tablist" aria-label="Pilih Tipe Grafik">
            <button
              type="button"
              role="tab"
              aria-selected={chartType === 'line'}
              onClick={() => setChartType('line')}
              className={`${styles.tabBtn} ${chartType === 'line' ? styles.tabBtnActive : ''}`}
            >
              {chartType === 'line' && (
                <m.span
                  layoutId="trafficChartTypePill"
                  className={styles.tabPillBg}
                  transition={SMOOTH_TAB_TRANSITION}
                />
              )}
              <span className={styles.tabBtnLabel}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                  <polyline points="16 7 22 7 22 13" />
                </svg>
                Line
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartType === 'stacked-bar'}
              onClick={() => setChartType('stacked-bar')}
              className={`${styles.tabBtn} ${chartType === 'stacked-bar' ? styles.tabBtnActive : ''}`}
            >
              {chartType === 'stacked-bar' && (
                <m.span
                  layoutId="trafficChartTypePill"
                  className={styles.tabPillBg}
                  transition={SMOOTH_TAB_TRANSITION}
                />
              )}
              <span className={styles.tabBtnLabel}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="10" width="4" height="11" rx="1" />
                  <rect x="10" y="5" width="4" height="16" rx="1" />
                  <rect x="17" y="13" width="4" height="8" rx="1" />
                </svg>
                Stacked Bar
              </span>
            </button>
          </div>

          {/* 2-Level Combo Program Dropdown */}
          <div className={styles.comboWrap} ref={comboRef}>
            <button
              type="button"
              className={styles.comboTrigger}
              aria-haspopup="listbox"
              aria-expanded={comboOpen}
              aria-label="Filter Program pada Tren Traffic"
              onClick={() => {
                setComboOpen((prev) => {
                  const next = !prev;
                  if (next) setComboCategory(null);
                  return next;
                });
              }}
            >
              <span className={styles.comboTriggerText}>{getProgramButtonLabel(program)}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <AnimatePresence>
              {comboOpen && (
                <m.div
                  className={styles.comboMenu}
                  role="listbox"
                  aria-label="Pilih Jenis Surat dan Program"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {comboCategory === null ? (
                      <m.div
                        key="combo-level-1"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        transition={{ duration: 0.14 }}
                      >
                        <button
                          type="button"
                          className={`${styles.comboItem} ${program === 'all' ? styles.comboItemActive : ''}`}
                          onClick={() => {
                            onProgramChange('all');
                            setComboOpen(false);
                            setComboCategory(null);
                          }}
                        >
                          <span>Semua Program</span>
                          {program === 'all' && <span style={{ color: 'var(--c-won)' }}>✓</span>}
                        </button>

                        <div className={styles.comboDivider} />

                        <button
                          type="button"
                          className={`${styles.comboItem} ${program.startsWith('penawaran::') ? styles.comboItemActive : ''}`}
                          onClick={() => setComboCategory('penawaran')}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ width: 8, height: 8, borderRadius: '9999px', background: 'var(--c-penawaran)', display: 'inline-block' }} />
                            Surat Penawaran
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--revou-muted)', fontSize: '0.72rem' }}>
                            {OFFERING_PROGRAMS.length} program
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </span>
                        </button>

                        <button
                          type="button"
                          className={`${styles.comboItem} ${program.startsWith('loc::') ? styles.comboItemActive : ''}`}
                          onClick={() => setComboCategory('loc')}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ width: 8, height: 8, borderRadius: '2px', background: 'var(--c-loc)', display: 'inline-block' }} />
                            Surat LoC
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--revou-muted)', fontSize: '0.72rem' }}>
                            {LOC_PROGRAMS.length} program
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </span>
                        </button>
                      </m.div>
                    ) : (
                      <m.div
                        key={`combo-level-2-${comboCategory}`}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        transition={{ duration: 0.14 }}
                      >
                        <button
                          type="button"
                          className={styles.comboBackBtn}
                          onClick={() => setComboCategory(null)}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="15 18 9 12 15 6" />
                          </svg>
                          <span>{comboCategory === 'penawaran' ? 'Kembali · Surat Penawaran' : 'Kembali · Surat LoC'}</span>
                        </button>

                        {(comboCategory === 'penawaran' ? OFFERING_PROGRAMS : LOC_PROGRAMS).map((item) => {
                          const value = `${comboCategory}::${item.id}`;
                          const isSelected = program === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              className={`${styles.comboItem} ${isSelected ? styles.comboItemActive : ''}`}
                              onClick={() => {
                                onProgramChange(value);
                                setComboOpen(false);
                                setComboCategory(null);
                              }}
                            >
                              <span style={{ lineHeight: 1.35 }}>{item.name}</span>
                              {isSelected && <span style={{ color: 'var(--c-won)', flexShrink: 0 }}>✓</span>}
                            </button>
                          );
                        })}
                      </m.div>
                    )}
                  </AnimatePresence>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          {/* Series Preset Slide Tabs */}
          <div className={styles.segmentedSurface} role="tablist" aria-label="Filter Garis Tren Traffic">
            {SERIES_PRESETS.map((preset) => {
              const isMatch =
                preset.state.penawaran === visibleSeries.penawaran &&
                preset.state.loc === visibleSeries.loc &&
                preset.state.won === visibleSeries.won;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={isMatch}
                  onClick={() => applyPreset(preset.state)}
                  className={`${styles.tabBtn} ${isMatch ? styles.tabBtnActive : ''}`}
                >
                  {isMatch && (
                    <m.span
                      layoutId="trafficSeriesPill"
                      className={styles.tabPillBg}
                      transition={SMOOTH_TAB_TRANSITION}
                    />
                  )}
                  <span className={styles.tabBtnLabel}>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className={styles.legendBar} style={{ marginTop: '0.75rem' }}>
        <span className={styles.mutedText}>Klik legend untuk kustomisasi 1 atau 2 seri:</span>
        <div className={styles.legendGroup}>
          <button
            type="button"
            onClick={() => toggleSeries('penawaran')}
            className={`${styles.legendPill} ${!visibleSeries.penawaran ? styles.legendPillMuted : ''}`}
          >
            <span className={styles.tooltipSwatch} style={{ background: 'var(--c-penawaran)', boxShadow: '0 0 6px var(--glow-penawaran)' }} />
            <span>Penawaran</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSeries('loc')}
            className={`${styles.legendPill} ${!visibleSeries.loc ? styles.legendPillMuted : ''}`}
          >
            <span className={styles.tooltipSwatch} style={{ background: 'var(--c-loc)', boxShadow: '0 0 6px var(--glow-loc)' }} />
            <span>LoC</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSeries('won')}
            className={`${styles.legendPill} ${!visibleSeries.won ? styles.legendPillMuted : ''}`}
          >
            <span className={styles.tooltipSwatch} style={{ background: 'var(--c-won)', boxShadow: '0 0 6px var(--glow-won)' }} />
            <span>Closed Won</span>
          </button>
        </div>
      </div>

      <div className={`${styles.chartWrap} mb-well`} ref={wrapRef}>
        {buckets.length < 2 ? (
          <div className={styles.mutedText} style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            Belum cukup titik waktu untuk menggambar grafik tren.
          </div>
        ) : (
          <div className={styles.chartScroll}>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              style={{ width: '100%', height: `${height}px`, minWidth: `${Math.min(width, 540)}px`, display: 'block', cursor: 'crosshair' }}
              role="img"
              aria-label="Grafik Tren Traffic Unduhan dan Closed Won"
            >
              <defs>
                <clipPath id="chartRevealClip">
                  <rect ref={clipRectRef} x="0" y="0" width={width} height={height} />
                </clipPath>
                <linearGradient id="gradPenawaran" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c-penawaran)" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="var(--c-penawaran)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="gradLoc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c-loc)" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="var(--c-loc)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="gradWon" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c-won)" stopOpacity="0.17" />
                  <stop offset="100%" stopColor="var(--c-won)" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Subtle horizontal gridlines */}
              {[0, 1, 2, 3, 4].map((i) => {
                const y = padTop + (chartH / 4) * i;
                const val = maxVal - step * i;
                return (
                  <g key={`hgrid-${i}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="var(--grid-stroke)"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--revou-muted)"
                      fontSize="12"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Subtle vertical gridlines (reference style) */}
              {buckets.map((b, i) => {
                if (!b.showTick) return null;
                const x = getX(i);
                return (
                  <line
                    key={`vgrid-${i}`}
                    x1={x}
                    y1={padTop}
                    x2={x}
                    y2={baseY}
                    stroke="var(--grid-stroke)"
                    strokeDasharray="3 4"
                  />
                );
              })}

              {/* Active vertical neon crosshair */}
              {hoveredIdx !== null && (
                <line
                  className={styles.chartLineGlowP}
                  x1={getX(hoveredIdx)}
                  y1={padTop}
                  x2={getX(hoveredIdx)}
                  y2={baseY}
                  stroke="var(--c-penawaran)"
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                  opacity="0.85"
                />
              )}

              {chartType === 'line' ? (
                <>
                  {/* Clean glowing solid lines (SVG under-stroke glow — zero GPU Gaussian blur cost) */}
                  <g clipPath="url(#chartRevealClip)">
                    {visibleSeries.penawaran && (
                      <>
                        <path d={areaPath(ptsP)} fill="url(#gradPenawaran)" />
                        <path
                          d={linePath(ptsP)}
                          fill="none"
                          stroke="var(--c-penawaran)"
                          strokeWidth="6"
                          strokeOpacity="0.18"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={linePath(ptsP)}
                          fill="none"
                          stroke="var(--c-penawaran)"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    )}

                    {visibleSeries.loc && (
                      <>
                        <path d={areaPath(ptsL)} fill="url(#gradLoc)" />
                        <path
                          d={linePath(ptsL)}
                          fill="none"
                          stroke="var(--c-loc)"
                          strokeWidth="6"
                          strokeOpacity="0.18"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={linePath(ptsL)}
                          fill="none"
                          stroke="var(--c-loc)"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    )}

                    {visibleSeries.won && (
                      <>
                        <path d={areaPath(ptsW)} fill="url(#gradWon)" />
                        <path
                          d={linePath(ptsW)}
                          fill="none"
                          stroke="var(--c-won)"
                          strokeWidth="6"
                          strokeOpacity="0.18"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={linePath(ptsW)}
                          fill="none"
                          stroke="var(--c-won)"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    )}
                  </g>

                  {/* Hover-only active glowing dots with pulsing neon halo */}
                  {hoveredIdx !== null && (
                    <g>
                      {visibleSeries.penawaran && ptsP[hoveredIdx] && (
                        <>
                          <circle
                            className={styles.haloRing}
                            cx={ptsP[hoveredIdx].x}
                            cy={ptsP[hoveredIdx].y}
                            r="6"
                            fill="none"
                            stroke="var(--c-penawaran)"
                            strokeWidth="2"
                          />
                          <circle
                            className={styles.chartLineGlowP}
                            cx={ptsP[hoveredIdx].x}
                            cy={ptsP[hoveredIdx].y}
                            r="5"
                            fill="var(--c-penawaran)"
                            stroke="var(--card-bg)"
                            strokeWidth="2.5"
                          />
                        </>
                      )}
                      {visibleSeries.loc && ptsL[hoveredIdx] && (
                        <>
                          <circle
                            className={styles.haloRing}
                            cx={ptsL[hoveredIdx].x}
                            cy={ptsL[hoveredIdx].y}
                            r="6"
                            fill="none"
                            stroke="var(--c-loc)"
                            strokeWidth="2"
                          />
                          <circle
                            className={styles.chartLineGlowL}
                            cx={ptsL[hoveredIdx].x}
                            cy={ptsL[hoveredIdx].y}
                            r="5"
                            fill="var(--c-loc)"
                            stroke="var(--card-bg)"
                            strokeWidth="2.5"
                          />
                        </>
                      )}
                      {visibleSeries.won && ptsW[hoveredIdx] && (
                        <>
                          <circle
                            className={styles.haloRing}
                            cx={ptsW[hoveredIdx].x}
                            cy={ptsW[hoveredIdx].y}
                            r="6"
                            fill="none"
                            stroke="var(--c-won)"
                            strokeWidth="2"
                          />
                          <circle
                            className={styles.chartLineGlowW}
                            cx={ptsW[hoveredIdx].x}
                            cy={ptsW[hoveredIdx].y}
                            r="5"
                            fill="var(--c-won)"
                            stroke="var(--card-bg)"
                            strokeWidth="2.5"
                          />
                        </>
                      )}
                    </g>
                  )}
                </>
              ) : (
                /* Stacked Bar Mode: Penawaran + LoC stacked, Closed Won companion thin bar */
                <g key={`bars-${bucketsKey}-${seriesKey}`}>
                  {buckets.map((b, i) => {
                    const cx = getX(i);
                    const isHovered = hoveredIdx === i;
                    const showDownloads = visibleSeries.penawaran || visibleSeries.loc;
                    const showWon = visibleSeries.won;
                    const mainBarW = Math.min(34, Math.max(10, slotW * (showWon && showDownloads ? 0.44 : 0.56)));
                    const wonBarW = Math.min(12, Math.max(6, slotW * 0.16));
                    const gap = showDownloads && showWon ? 3 : 0;
                    const totalGroupW = (showDownloads ? mainBarW : 0) + gap + (showWon ? wonBarW : 0);
                    const groupStartX = cx - totalGroupW / 2;

                    const locH = visibleSeries.loc ? (b.loc / maxVal) * chartH : 0;
                    const penH = visibleSeries.penawaran ? (b.penawaran / maxVal) * chartH : 0;
                    const wonH = showWon ? (b.won / maxVal) * chartH : 0;

                    const locY = baseY - locH;
                    const penY = locY - penH;
                    const wonY = baseY - wonH;
                    const wonX = showDownloads ? groupStartX + mainBarW + gap : cx - wonBarW / 2;

                    return (
                      <g key={`bar-${i}`} opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1} style={{ transition: 'opacity 0.15s ease' }}>
                        {locH > 0 && (
                          <rect
                            className={`${styles.barGrow} ${isHovered ? styles.chartLineGlowL : ''}`}
                            style={{ '--bar-i': i }}
                            x={groupStartX}
                            y={locY}
                            width={mainBarW}
                            height={locH}
                            rx={penH > 0 ? 0 : 4}
                            fill="var(--c-loc)"
                          />
                        )}
                        {penH > 0 && (
                          <rect
                            className={`${styles.barGrow} ${isHovered ? styles.chartLineGlowP : ''}`}
                            style={{ '--bar-i': i }}
                            x={groupStartX}
                            y={penY}
                            width={mainBarW}
                            height={penH}
                            rx="4"
                            fill="var(--c-penawaran)"
                          />
                        )}
                        {wonH > 0 && (
                          <rect
                            className={`${styles.barGrow} ${isHovered ? styles.chartLineGlowW : ''}`}
                            style={{ '--bar-i': i }}
                            x={wonX}
                            y={wonY}
                            width={wonBarW}
                            height={wonH}
                            rx="3"
                            fill="var(--c-won)"
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* X-axis labels & interactive hover hit columns */}
              {buckets.map((b, i) => {
                const x = getX(i);
                const isHovered = hoveredIdx === i;
                return (
                  <g key={`xcol-${b.label}-${i}`}>
                    {b.showTick && (
                      <text
                        x={x}
                        y={height - 8}
                        textAnchor="middle"
                        fill={isHovered ? 'var(--revou-dark)' : 'var(--revou-muted)'}
                        fontWeight={isHovered ? '700' : '400'}
                        fontSize="12"
                      >
                        {b.label}
                      </text>
                    )}
                    <rect
                      x={x - hitWidth / 2}
                      y={padTop}
                      width={hitWidth}
                      height={chartH}
                      fill="transparent"
                      style={{ cursor: 'crosshair' }}
                      tabIndex={0}
                      aria-label={`${b.fullLabel}: Penawaran ${b.penawaran}, LoC ${b.loc}, Closed Won ${b.won}`}
                      onMouseEnter={(e) => handleHover(i, e)}
                      onFocus={(e) => handleHover(i, e)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onBlur={() => setHoveredIdx(null)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Frosted Elevated Tooltip (Reference Style) */}
        <AnimatePresence>
          {hoveredBucket && (
            <m.div
              className={styles.tooltip}
              initial={{ opacity: 0, y: 6, left: tooltipLeft }}
              animate={{ opacity: 1, y: 0, left: tooltipLeft }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            >
              <div className={styles.tooltipDate}>{hoveredBucket.fullLabel || hoveredBucket.label}</div>
              {visibleSeries.penawaran && (
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipSeriesLabel}>
                    <span className={styles.tooltipSwatch} style={{ background: 'var(--c-penawaran)' }} />
                    Penawaran
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.penawaran}</strong>
                </div>
              )}
              {visibleSeries.loc && (
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipSeriesLabel}>
                    <span className={styles.tooltipSwatch} style={{ background: 'var(--c-loc)' }} />
                    LoC
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.loc}</strong>
                </div>
              )}
              {visibleSeries.won && (
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipSeriesLabel}>
                    <span className={styles.tooltipSwatch} style={{ background: 'var(--c-won)' }} />
                    Closed Won
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.won}</strong>
                </div>
              )}
              <div
                className={styles.tooltipRow}
                style={{ borderTop: '1px solid var(--card-border)', paddingTop: '0.3rem', marginTop: '0.1rem', color: 'var(--revou-muted)' }}
              >
                <span>Total Unduhan</span>
                <strong style={{ color: 'var(--revou-dark)', fontVariantNumeric: 'tabular-nums' }}>
                  {hoveredBucket.penawaran + hoveredBucket.loc}
                </strong>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </MagicBentoCard>
  );
}
