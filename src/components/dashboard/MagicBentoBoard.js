'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import './MagicBentoBoard.css';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const parseRgb = (value) => {
  if (!value) return [255, 229, 0];
  const text = String(value).trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, (d) => d + d) : hex[1];
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  const nums = text.match(/[\d.]+/g);
  if (nums && nums.length >= 3) {
    return nums.slice(0, 3).map((c) => clamp(Math.round(parseFloat(c)), 0, 255));
  }
  return [255, 229, 0];
};

/**
 * Smooth monotone cubic curve generator (adapted from MagicBento)
 */
function buildSparklinePaths(values, width = 180, height = 36) {
  const safe = Array.isArray(values) && values.length >= 2 ? values : [0, 0];
  const padTop = 5;
  const padBottom = 3;
  const minVal = Math.min(...safe);
  const maxVal = Math.max(...safe);
  const allFlat = maxVal === minVal;

  const points = safe.map((val, idx) => {
    const x = (idx / Math.max(1, safe.length - 1)) * width;
    const y = allFlat
      ? height - padBottom - 4
      : padTop + (1 - (val - minVal) / (maxVal - minVal)) * (height - padTop - padBottom);
    return [x, y];
  });

  const count = points.length;
  const slopes = [];
  for (let i = 0; i < count - 1; i++) {
    const dx = points[i + 1][0] - points[i][0] || 1;
    slopes.push((points[i + 1][1] - points[i][1]) / dx);
  }

  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === count - 1) return slopes[count - 2];
    return slopes[i - 1] * slopes[i] > 0 ? (slopes[i - 1] + slopes[i]) / 2 : 0;
  });

  for (let i = 0; i < count - 1; i++) {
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

  let line = `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  for (let i = 0; i < count - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    const c1x = x0 + third;
    const c1y = y0 + tangents[i] * third;
    const c2x = x1 - third;
    const c2y = y1 - tangents[i + 1] * third;
    line += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }

  const area = `${line} L${width.toFixed(2)},${height.toFixed(2)} L0,${height.toFixed(2)} Z`;
  return { line, area, allFlat };
}

/**
 * Uniform Mini Sparkline for KPI Cards (Option 2)
 */
export function KpiSparkline({ values = [], colorVar = '--c-total', gradientId }) {
  const { line, area, allFlat } = useMemo(() => buildSparklinePaths(values, 180, 36), [values]);
  const safeId = `mb-spark-${gradientId}`;

  return (
    <div className="mb-sparkline-wrap" aria-hidden="true">
      <svg className="mb-sparkline-svg" viewBox="0 0 180 36" preserveAspectRatio="none">
        <defs>
          <linearGradient id={safeId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={`var(${colorVar})`} stopOpacity={allFlat ? '0.1' : '0.26'} />
            <stop offset="100%" stopColor={`var(${colorVar})`} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${safeId})`} />
        <path
          d={line}
          fill="none"
          stroke={`var(${colorVar})`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={allFlat ? 0.45 : 0.95}
        />
      </svg>
    </div>
  );
}

/**
 * MagicBento Board — coordinates cursor spotlight, radial border glow & click wave across all nested MagicBentoCards
 */
export function MagicBentoBoard({
  theme = 'dark',
  glowColor,
  spotlightRadius = 320,
  enableBorderGlow = true,
  enableSpotlight = true,
  clickEffect = true,
  className = '',
  children,
}) {
  const rootRef = useRef(null);
  const settingsRef = useRef({
    spotlightRadius,
    enableBorderGlow,
    enableSpotlight,
    clickEffect,
  });

  useEffect(() => {
    settingsRef.current = { spotlightRadius, enableBorderGlow, enableSpotlight, clickEffect };
  }, [spotlightRadius, enableBorderGlow, enableSpotlight, clickEffect]);

  const palette = theme === 'light' ? 'light' : 'dark';
  const defaultGlow = palette === 'dark' ? '#FFE500' : '#EAB308';
  const glowRgb = parseRgb(glowColor || defaultGlow).join(', ');

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const pointer = { x: -1e5, y: -1e5, inside: false };
    const light = { x: -1e5, y: -1e5, near: 0, ready: false };
    const wave = { x: 0, y: 0, t: -1, duration: 1.0, reach: 900 };
    const cardStateMap = new WeakMap();

    let items = [];
    let bounds = null;
    let dirty = true;
    let raf = 0;
    let last = 0;
    let visible = true;
    let isScrolling = false;
    let scrollTimer = null;

    const getCardState = (card) => {
      let st = cardStateMap.get(card);
      if (!st) {
        st = { hot: 0, near: 0, writtenLight: {}, writtenBorder: {} };
        cardStateMap.set(card, st);
      }
      return st;
    };

    const writeProp = (el, cache, prop, val) => {
      if (!el || cache[prop] === val) return;
      cache[prop] = val;
      el.style.setProperty(prop, val);
    };

    const measure = () => {
      dirty = false;
      bounds = root.getBoundingClientRect();
      const cardEls = Array.from(root.querySelectorAll('[data-mb-card]'));
      items = cardEls.map((card) => ({
        card,
        lightEl: card.querySelector(':scope > .mb-fx > .mb-light'),
        borderEl: card.querySelector(':scope > .mb-border'),
        rect: card.getBoundingClientRect(),
      }));
    };

    const startWave = (x, y) => {
      if (!bounds) return;
      wave.x = x;
      wave.y = y;
      wave.t = 0;
      wave.reach =
        Math.max(
          Math.hypot(x - bounds.left, y - bounds.top),
          Math.hypot(x - bounds.right, y - bounds.top),
          Math.hypot(x - bounds.left, y - bounds.bottom),
          Math.hypot(x - bounds.right, y - bounds.bottom)
        ) + 140;
    };

    const frame = (now) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      if (dirty) measure();

      const s = settingsRef.current;
      let busy = false;

      const margin = s.spotlightRadius * 0.55;
      const near =
        pointer.inside &&
        bounds &&
        pointer.x > bounds.left - margin &&
        pointer.x < bounds.right + margin &&
        pointer.y > bounds.top - margin &&
        pointer.y < bounds.bottom + margin
          ? 1
          : 0;

      if (!light.ready && near) {
        light.x = pointer.x;
        light.y = pointer.y;
        light.ready = true;
      }

      const follow = 1 - Math.exp(-dt / 0.055);
      light.x += (pointer.x - light.x) * follow;
      light.y += (pointer.y - light.y) * follow;

      const fade = 1 - Math.exp(-dt / (near > light.near ? 0.12 : 0.38));
      light.near += (near - light.near) * fade;
      if (Math.abs(near - light.near) < 0.002) light.near = near;
      else busy = true;

      if (Math.abs(pointer.x - light.x) + Math.abs(pointer.y - light.y) > 0.35) {
        busy = true;
      }

      let waveRadius = 0;
      let waveAlpha = 0;
      if (wave.t >= 0) {
        wave.t += dt;
        const progress = Math.min(1, wave.t / wave.duration);
        waveRadius = wave.reach * (1 - Math.pow(1 - progress, 2.2));
        waveAlpha = Math.pow(1 - progress, 1.3);
        if (progress >= 1) {
          wave.t = -1;
          waveAlpha = 0;
        } else {
          busy = true;
        }
      }

      const cullRadius = s.spotlightRadius + 90;
      for (let i = 0; i < items.length; i++) {
        const { card, lightEl, borderEl, rect } = items[i];
        if (!rect) continue;
        const st = getCardState(card);
        const px = pointer.x - rect.left;
        const py = pointer.y - rect.top;
        const dx = px < 0 ? -px : px > rect.width ? px - rect.width : 0;
        const dy = py < 0 ? -py : py > rect.height ? py - rect.height : 0;
        const isNearCard = pointer.inside && dx <= cullRadius && dy <= cullRadius;

        // Skip cards completely outside spotlight radius when idle (prevents needless style/paint work)
        if (!isNearCard && waveAlpha === 0 && st.hot === 0 && st.near === 0) {
          continue;
        }

        const lx = light.x - rect.left;
        const ly = light.y - rect.top;
        const inside = pointer.inside && px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;

        const hotTarget = inside && s.enableSpotlight ? 1 : 0;
        st.hot += (hotTarget - st.hot) * (1 - Math.exp(-dt / (hotTarget > st.hot ? 0.14 : 0.32)));
        if (Math.abs(hotTarget - st.hot) < 0.002) st.hot = hotTarget;
        else busy = true;

        const cardNear = isNearCard && s.enableBorderGlow ? light.near : 0;
        st.near = cardNear;

        // Write CSS vars directly to leaf FX elements (never .mb-card parent) so table/SVG subtrees don't recalc
        writeProp(lightEl, st.writtenLight, '--mb-x', `${lx.toFixed(1)}px`);
        writeProp(lightEl, st.writtenLight, '--mb-y', `${ly.toFixed(1)}px`);
        writeProp(lightEl, st.writtenLight, '--mb-hot', st.hot.toFixed(3));

        writeProp(borderEl, st.writtenBorder, '--mb-x', `${lx.toFixed(1)}px`);
        writeProp(borderEl, st.writtenBorder, '--mb-y', `${ly.toFixed(1)}px`);
        writeProp(borderEl, st.writtenBorder, '--mb-near', cardNear.toFixed(3));
        writeProp(borderEl, st.writtenBorder, '--mb-wx', `${(wave.x - rect.left).toFixed(1)}px`);
        writeProp(borderEl, st.writtenBorder, '--mb-wy', `${(wave.y - rect.top).toFixed(1)}px`);
        writeProp(borderEl, st.writtenBorder, '--mb-wr', `${waveRadius.toFixed(1)}px`);
        writeProp(borderEl, st.writtenBorder, '--mb-wa', waveAlpha.toFixed(3));
      }

      if (busy && visible && !isScrolling) {
        raf = requestAnimationFrame(frame);
      }
    };

    const wake = () => {
      if (raf || !visible || isScrolling) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onPointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = true;
      if (!isScrolling) wake();
    };

    const onPointerOut = (e) => {
      if (e.relatedTarget) return;
      pointer.inside = false;
      wake();
    };

    const onClick = (e) => {
      if (!settingsRef.current.clickEffect) return;
      // Avoid firing wave when interacting with form inputs or selects
      if (e.target instanceof Element && e.target.closest('input, select, textarea')) return;
      if (e.target instanceof Element && e.target.closest('[data-mb-card]')) {
        if (dirty) measure();
        startWave(e.clientX, e.clientY);
        wake();
      }
    };

    const onScroll = () => {
      // Pause rAF and defer layout measurement completely while scrolling for 60fps native scroll
      dirty = true;
      isScrolling = true;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        isScrolling = false;
      }, 150);
    };

    const onResize = () => {
      dirty = true;
      if (pointer.inside) {
        wake();
      }
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(root);

    const visibility =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries.some((entry) => entry.isIntersecting);
            if (visible) {
              dirty = true;
            }
          })
        : null;
    visibility?.observe(root);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('pointerout', onPointerOut);
    root.addEventListener('click', onClick);

    return () => {
      cancelAnimationFrame(raf);
      if (scrollTimer) clearTimeout(scrollTimer);
      resizeObserver?.disconnect();
      visibility?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerout', onPointerOut);
      root.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={`mb-board ${className}`.trim()}
      data-mb-theme={palette}
      style={{
        '--mb-glow-rgb': glowRgb,
        '--mb-spot-size': `${Math.max(80, spotlightRadius)}px`,
        '--mb-border-size': `${Math.round(Math.max(80, spotlightRadius) * 0.75)}px`,
      }}
    >
      {children}
    </div>
  );
}

/**
 * MagicBento Card — individual tactile card with spotlight, inner rim & border glow
 */
export function MagicBentoCard({
  as: Tag = 'div',
  allowOverflow = false,
  hoverLift = false,
  className = '',
  style,
  children,
  ...rest
}) {
  return (
    <Tag
      data-mb-card=""
      data-mb-overflow={allowOverflow ? 'visible' : 'hidden'}
      data-mb-hover-lift={hoverLift ? 'true' : 'false'}
      className={`mb-card ${className}`.trim()}
      style={style}
      {...rest}
    >
      <span className="mb-fx" aria-hidden="true">
        <span className="mb-light" />
      </span>
      <div className="mb-content">{children}</div>
      <span className="mb-rim" aria-hidden="true" />
      <span className="mb-border" aria-hidden="true" />
    </Tag>
  );
}
