'use client';

import React, { useState, useRef, useEffect } from 'react';
import gsap from 'gsap';
import { motion, AnimatePresence } from 'motion/react';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';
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

export default function TrafficChart({ buckets = [], program, onProgramChange }) {
  const [visibleSeries, setVisibleSeries] = useState({
    penawaran: true,
    loc: true,
    won: true,
  });
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [tooltipLeft, setTooltipLeft] = useState(12);
  const [comboOpen, setComboOpen] = useState(false);
  const [comboCategory, setComboCategory] = useState(null); // null | 'penawaran' | 'loc'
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

  const activeValues = [];
  for (const b of buckets) {
    if (visibleSeries.penawaran) activeValues.push(b.penawaran);
    if (visibleSeries.loc) activeValues.push(b.loc);
    if (visibleSeries.won) activeValues.push(b.won);
  }
  const rawMax = Math.max(1, ...activeValues);
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const maxVal = step * 4;

  const width = Math.max(540, containerWidth, buckets.length > 15 ? 760 : 540);
  const height = 240;

  useEffect(() => {
    const rect = clipRectRef.current;
    const svg = svgRef.current;
    if (!rect || buckets.length < 2) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      rect.setAttribute('width', String(width));
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        rect,
        { attr: { width: 0 } },
        { attr: { width }, duration: 0.7, ease: 'power2.out' }
      );
      const dots = svg ? svg.querySelectorAll('[data-chart-dot]') : [];
      if (dots.length) {
        gsap.fromTo(
          dots,
          { scale: 0, opacity: 0, transformOrigin: 'center center' },
          {
            scale: 1,
            opacity: 1,
            duration: 0.35,
            stagger: 0.025,
            delay: 0.12,
            ease: 'back.out(1.7)',
            clearProps: 'transform,opacity',
          }
        );
      }
    }, svgRef);
    return () => ctx.revert();
  }, [buckets, program, width, visibleSeries]);
  const padLeft = 36;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baseY = padTop + chartH;
  const denom = Math.max(1, buckets.length - 1);

  const ptsP = buckets.map((b, i) => ({
    x: padLeft + (chartW / denom) * i,
    y: padTop + chartH - (b.penawaran / maxVal) * chartH,
  }));
  const ptsL = buckets.map((b, i) => ({
    x: padLeft + (chartW / denom) * i,
    y: padTop + chartH - (b.loc / maxVal) * chartH,
  }));
  const ptsW = buckets.map((b, i) => ({
    x: padLeft + (chartW / denom) * i,
    y: padTop + chartH - (b.won / maxVal) * chartH,
  }));

  const linePath = (pts) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = (pts) =>
    `${linePath(pts)} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;

  const hitWidth = Math.max(18, chartW / Math.max(1, buckets.length));
  const dotRadius = buckets.length > 15 ? 3 : 4.2;
  const hoveredBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  const handleHover = (idx, event) => {
    setHoveredIdx(idx);
    if (wrapRef.current && event?.currentTarget) {
      const wrapRect = wrapRef.current.getBoundingClientRect();
      const targetRect = event.currentTarget.getBoundingClientRect();
      const nextLeft = Math.min(
        Math.max(42, wrapRect.width - 175),
        Math.max(42, targetRect.left - wrapRect.left - 55)
      );
      setTooltipLeft(nextLeft);
    }
  };

  return (
    <section className={`${styles.card} ${styles.stagger}`} data-gsap-reveal>
      <div className={styles.chartHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Tren Traffic Unduhan &amp; Closed Won</h2>
          <p className={styles.mutedText}>Line/Area Chart (WIB, berdasarkan tanggal surat dibuat)</p>
        </div>

        <div className={styles.chartControls}>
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
                <motion.div
                  className={styles.comboMenu}
                  data-lenis-prevent
                  role="listbox"
                  aria-label="Pilih Jenis Surat dan Program"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {comboCategory === null ? (
                      <motion.div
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
                      </motion.div>
                    ) : (
                      <motion.div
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
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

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
                    <motion.span
                      layoutId="trafficSeriesPill"
                      className={styles.tabPillBg}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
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
        <span className={styles.mutedText}>Klik legend untuk kustomisasi 1 atau 2 garis:</span>
        <div className={styles.legendGroup}>
          <button
            type="button"
            onClick={() => toggleSeries('penawaran')}
            className={`${styles.legendPill} ${!visibleSeries.penawaran ? styles.legendPillMuted : ''}`}
          >
            <span style={{ width: 14, height: 2.5, background: 'var(--c-penawaran)', display: 'inline-block' }} />
            <span>Penawaran</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSeries('loc')}
            className={`${styles.legendPill} ${!visibleSeries.loc ? styles.legendPillMuted : ''}`}
          >
            <span style={{ width: 14, height: 0, borderTop: '2.5px dashed var(--c-loc)', display: 'inline-block' }} />
            <span>LoC</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSeries('won')}
            className={`${styles.legendPill} ${!visibleSeries.won ? styles.legendPillMuted : ''}`}
          >
            <span style={{ width: 14, height: 0, borderTop: '2.5px dotted var(--c-won)', display: 'inline-block' }} />
            <span>Closed Won</span>
          </button>
        </div>
      </div>

      <div className={styles.chartWrap} ref={wrapRef}>
        {buckets.length < 2 ? (
          <div className={styles.mutedText} style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            Belum cukup titik waktu untuk menggambar grafik tren.
          </div>
        ) : (
          <div className={styles.chartScroll} data-lenis-prevent>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              style={{ width: '100%', height: `${height}px`, minWidth: `${Math.min(width, 540)}px`, display: 'block' }}
              role="img"
              aria-label="Grafik Tren Traffic Unduhan dan Closed Won"
            >
              <defs>
                <clipPath id="chartRevealClip">
                  <rect ref={clipRectRef} x="0" y="0" width={width} height={height} />
                </clipPath>
                <linearGradient id="gradPenawaran" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c-penawaran)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--c-penawaran)" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="gradLoc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c-loc)" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="var(--c-loc)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 1, 2, 3, 4].map((i) => {
                const y = padTop + (chartH / 4) * i;
                const val = maxVal - step * i;
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="var(--card-border)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 8}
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

              {hoveredIdx !== null && ptsP[hoveredIdx] && (
                <line
                  x1={ptsP[hoveredIdx].x}
                  y1={padTop}
                  x2={ptsP[hoveredIdx].x}
                  y2={baseY}
                  stroke="var(--revou-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
              )}

              <g clipPath="url(#chartRevealClip)">
                {visibleSeries.penawaran && (
                  <>
                    <path d={areaPath(ptsP)} fill="url(#gradPenawaran)" />
                    <path
                      d={linePath(ptsP)}
                      fill="none"
                      stroke="var(--c-penawaran)"
                      strokeWidth="2.5"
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
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {visibleSeries.won && (
                  <path
                    d={linePath(ptsW)}
                    fill="none"
                    stroke="var(--c-won)"
                    strokeWidth="2.5"
                    strokeDasharray="2 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>

              {buckets.map((b, i) => {
                const p = ptsP[i];
                const l = ptsL[i];
                const w = ptsW[i];
                const isHovered = hoveredIdx === i;
                const activeR = isHovered ? dotRadius + 2.2 : dotRadius;
                const s = activeR * 1.75;
                return (
                  <g key={`${b.label}-${i}`}>
                    {b.showTick && (
                      <text
                        x={p.x}
                        y={height - 8}
                        textAnchor="middle"
                        fill={isHovered ? 'var(--revou-dark)' : 'var(--revou-muted)'}
                        fontWeight={isHovered ? '700' : '400'}
                        fontSize="12"
                      >
                        {b.label}
                      </text>
                    )}
                    {visibleSeries.penawaran && (
                      <circle
                        data-chart-dot
                        cx={p.x}
                        cy={p.y}
                        r={activeR}
                        fill="var(--c-penawaran)"
                        stroke="var(--card-bg)"
                        strokeWidth={isHovered ? '2.2' : '1.5'}
                        style={{ transition: 'r 0.15s ease' }}
                      />
                    )}
                    {visibleSeries.loc && (
                      <rect
                        data-chart-dot
                        x={l.x - s / 2}
                        y={l.y - s / 2}
                        width={s}
                        height={s}
                        rx="1.5"
                        fill="var(--c-loc)"
                        stroke="var(--card-bg)"
                        strokeWidth={isHovered ? '2.2' : '1.5'}
                      />
                    )}
                    {visibleSeries.won && (
                      <polygon
                        data-chart-dot
                        points={
                          isHovered
                            ? `${w.x},${w.y - 6.5} ${w.x + 6.5},${w.y + 5} ${w.x - 6.5},${w.y + 5}`
                            : `${w.x},${w.y - 4.5} ${w.x + 4.5},${w.y + 3.5} ${w.x - 4.5},${w.y + 3.5}`
                        }
                        fill="var(--c-won)"
                        stroke="var(--card-bg)"
                        strokeWidth={isHovered ? '1.8' : '1.2'}
                      />
                    )}
                    <rect
                      x={p.x - hitWidth / 2}
                      y={padTop}
                      width={hitWidth}
                      height={chartH}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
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

        <AnimatePresence>
          {hoveredBucket && (
            <motion.div
              className={styles.tooltip}
              initial={{ opacity: 0, y: 6, left: tooltipLeft }}
              animate={{ opacity: 1, y: 0, left: tooltipLeft }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            >
              <div style={{ fontWeight: 700 }}>{hoveredBucket.fullLabel || hoveredBucket.label}</div>
              {visibleSeries.penawaran && (
                <div className={styles.tooltipRow}>
                  <span style={{ color: 'var(--c-penawaran)' }}>Penawaran</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.penawaran}</strong>
                </div>
              )}
              {visibleSeries.loc && (
                <div className={styles.tooltipRow}>
                  <span style={{ color: 'var(--c-loc)' }}>LoC</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.loc}</strong>
                </div>
              )}
              {visibleSeries.won && (
                <div className={styles.tooltipRow}>
                  <span style={{ color: 'var(--c-won)' }}>Closed Won</span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hoveredBucket.won}</strong>
                </div>
              )}
              <div
                className={styles.tooltipRow}
                style={{ borderTop: '1px solid var(--card-border)', paddingTop: '0.25rem', color: 'var(--revou-muted)' }}
              >
                <span>Total Unduhan</span>
                <strong style={{ color: 'var(--revou-dark)', fontVariantNumeric: 'tabular-nums' }}>
                  {hoveredBucket.penawaran + hoveredBucket.loc}
                </strong>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
