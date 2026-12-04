'use client';

import React, { useState, useRef } from 'react';
import { OFFERING_PROGRAMS, LOC_PROGRAMS } from '@/config/templates';
import styles from '@/app/dashboard/dashboard.module.css';

const SERIES_PRESETS = [
  { id: 'all', label: 'Semua (3)', state: { penawaran: true, loc: true, won: true } },
  { id: 'downloads', label: 'Penawaran + LoC', state: { penawaran: true, loc: true, won: false } },
  { id: 'penawaran', label: 'Penawaran', state: { penawaran: true, loc: false, won: false } },
  { id: 'loc', label: 'LoC', state: { penawaran: false, loc: true, won: false } },
  { id: 'won', label: 'Closed Won', state: { penawaran: false, loc: false, won: true } },
];

export default function TrafficChart({ buckets = [], program, onProgramChange }) {
  const [visibleSeries, setVisibleSeries] = useState({
    penawaran: true,
    loc: true,
    won: true,
  });
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [tooltipLeft, setTooltipLeft] = useState(12);
  const wrapRef = useRef(null);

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

  const width = Math.max(560, buckets.length > 15 ? 760 : Math.max(2, buckets.length) * 88);
  const height = 235;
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
        Math.max(8, wrapRect.width - 175),
        Math.max(8, targetRect.left - wrapRect.left - 55)
      );
      setTooltipLeft(nextLeft);
    }
  };

  return (
    <section className={`${styles.card} ${styles.stagger}`} style={{ animationDelay: '160ms' }}>
      <div className={styles.chartHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Tren Traffic Unduhan &amp; Closed Won</h2>
          <p className={styles.mutedText}>Line/Area Chart (WIB, berdasarkan tanggal surat dibuat)</p>
        </div>

        <div className={styles.chartControls}>
          <select
            className={styles.selectInput}
            value={program}
            onChange={(e) => onProgramChange(e.target.value)}
            aria-label="Filter Program pada Tren Traffic"
            style={{ maxWidth: '235px' }}
          >
            <option value="all">Semua Program</option>
            <optgroup label="Surat Penawaran">
              {OFFERING_PROGRAMS.map((p) => (
                <option key={`penawaran::${p.id}`} value={`penawaran::${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Surat LoC">
              {LOC_PROGRAMS.map((p) => (
                <option key={`loc::${p.id}`} value={`loc::${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>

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
                  {preset.label}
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
          <div className={styles.chartScroll}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              style={{ width: '100%', height: '225px', minWidth: '540px', display: 'block' }}
              role="img"
              aria-label="Grafik Tren Traffic Unduhan dan Closed Won"
            >
              <defs>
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

              {buckets.map((b, i) => {
                const p = ptsP[i];
                const l = ptsL[i];
                const w = ptsW[i];
                const s = dotRadius * 1.75;
                return (
                  <g key={`${b.label}-${i}`}>
                    {b.showTick && (
                      <text
                        x={p.x}
                        y={height - 8}
                        textAnchor="middle"
                        fill="var(--revou-muted)"
                        fontSize="12"
                      >
                        {b.label}
                      </text>
                    )}
                    {visibleSeries.penawaran && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={dotRadius}
                        fill="var(--c-penawaran)"
                        stroke="var(--card-bg)"
                        strokeWidth="1.5"
                      />
                    )}
                    {visibleSeries.loc && (
                      <rect
                        x={l.x - s / 2}
                        y={l.y - s / 2}
                        width={s}
                        height={s}
                        rx="1.5"
                        fill="var(--c-loc)"
                        stroke="var(--card-bg)"
                        strokeWidth="1.5"
                      />
                    )}
                    {visibleSeries.won && (
                      <polygon
                        points={`${w.x},${w.y - 4.5} ${w.x + 4.5},${w.y + 3.5} ${w.x - 4.5},${w.y + 3.5}`}
                        fill="var(--c-won)"
                        stroke="var(--card-bg)"
                        strokeWidth="1.2"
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

        {hoveredBucket && (
          <div className={styles.tooltip} style={{ left: `${tooltipLeft}px` }}>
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
          </div>
        )}
      </div>
    </section>
  );
}
