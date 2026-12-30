import { useEffect, useRef } from 'react';
import { audioEngine } from '../audio';
import { type ChooserTheme } from '../themes';

export type AppMode = 'winners' | 'teams' | 'order';
export type GamePhase = 'IDLE' | 'COUNTING' | 'LOCKED';

export interface HudSnapshot {
  phase: GamePhase;
  activeCount: number;
  countdownText: string;
  summaryText: string;
  canTapReset: boolean;
}

interface ChooserCanvasProps {
  theme: ChooserTheme;
  mode: AppMode;
  winnerCount: 1 | 2 | 3;
  teamCount: 2 | 3;
  resetSignal: number;
  onHudChange: (snapshot: HudSnapshot) => void;
}

interface TouchPoint {
  id: string;
  x: number;
  y: number;
  colorIdx: number;
  scale: number;
  scaleVel: number;
  pinned: boolean;
}

interface LockedItem {
  id: string;
  x: number;
  y: number;
  colorIdx: number;
  startColorIdx: number;
  radius: number;
  targetRadius: number;
  stroke: number;
  targetStroke: number;
  alpha: number;
  revealDelay: number;
  label: string;
  dash: number[];
  isPrimary: boolean;
  teamIdx: number;
}

interface ExitingRing {
  x: number;
  y: number;
  colorIdx: number;
  startRadius: number;
  endRadius: number;
  startAlpha: number;
  startTime: number;
  duration: number;
}

interface Ripple {
  x: number;
  y: number;
  colorIdx: number;
  startTime: number;
  duration: number;
  fromRadius: number;
  toRadius: number;
  lineWidth: number;
}

interface LockedEdge {
  fromId: string;
  toId: string;
  colorIdx: number;
  teamIdx: number;
  delay: number;
}

const COUNTDOWN_MS = 3000;
const ANTICIPATION_MS = 800;
const LOCK_COOLDOWN_MS = 1200;
const RING_RADIUS = 70; // 140px outer diameter (clearly visible around real fingers)
const RING_STROKE = 5;
const WINNER_RING_RADIUS = 76;
const WINNER_RING_STROKE = 7;
const ORBIT_OFFSET = 13;

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeOutQuart(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv;
}

function lerpRgb(
  fromRgb: [number, number, number],
  toRgb: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(fromRgb[0] + (toRgb[0] - fromRgb[0]) * t),
    Math.round(fromRgb[1] + (toRgb[1] - fromRgb[1]) * t),
    Math.round(fromRgb[2] + (toRgb[2] - fromRgb[2]) * t),
  ];
}

function fisherYatesShuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function computeGroupMstEdges(
  members: LockedItem[],
  colorIdx: number,
  teamIdx: number
): LockedEdge[] {
  const edges: LockedEdge[] = [];
  if (members.length < 2) return edges;
  const visited = new Set<number>([0]);
  while (visited.size < members.length) {
    let bestU = -1;
    let bestV = -1;
    let bestDist = Infinity;
    for (const u of visited) {
      for (let v = 0; v < members.length; v++) {
        if (visited.has(v)) continue;
        const d = Math.hypot(members[u].x - members[v].x, members[u].y - members[v].y);
        if (d < bestDist) {
          bestDist = d;
          bestU = u;
          bestV = v;
        }
      }
    }
    if (bestV === -1) break;
    visited.add(bestV);
    edges.push({
      fromId: members[bestU].id,
      toId: members[bestV].id,
      colorIdx,
      teamIdx,
      delay: 0,
    });
  }
  return edges;
}

function paintGrain(
  octx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha: number
) {
  const tileSize = 128;
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = tileSize;
  grainCanvas.height = tileSize;
  const gctx = grainCanvas.getContext('2d');
  if (!gctx) return;
  const img = gctx.createImageData(tileSize, tileSize);
  const data = img.data;
  let seed = 133791;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 255;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = alpha;
  }
  gctx.putImageData(img, 0, 0);
  const pattern = octx.createPattern(grainCanvas, 'repeat');
  if (pattern) {
    octx.fillStyle = pattern;
    octx.fillRect(0, 0, w, h);
  }
}

function buildBackgroundCanvas(
  w: number,
  h: number,
  dpr: number,
  theme: ChooserTheme
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w * dpr));
  off.height = Math.max(1, Math.round(h * dpr));
  const octx = off.getContext('2d');
  if (!octx) return off;
  octx.scale(dpr, dpr);

  octx.fillStyle = theme.bg;
  octx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseUnit = Math.min(w, h);

  if (theme.id === 'blueprint') {
    // Architectural drafting grid with minor & major rules + intersection ticks
    const minor = 24;
    const major = 96;
    const offX = cx % major;
    const offY = cy % major;

    octx.save();
    octx.beginPath();
    for (let x = ((cx % minor) - minor); x <= w + minor; x += minor) {
      octx.moveTo(Math.round(x) + 0.5, 0);
      octx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = ((cy % minor) - minor); y <= h + minor; y += minor) {
      octx.moveTo(0, Math.round(y) + 0.5);
      octx.lineTo(w, Math.round(y) + 0.5);
    }
    octx.lineWidth = 0.6;
    octx.strokeStyle = 'rgba(155, 205, 250, 0.075)';
    octx.stroke();

    octx.beginPath();
    for (let x = offX - major; x <= w + major; x += major) {
      octx.moveTo(Math.round(x) + 0.5, 0);
      octx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = offY - major; y <= h + major; y += major) {
      octx.moveTo(0, Math.round(y) + 0.5);
      octx.lineTo(w, Math.round(y) + 0.5);
    }
    octx.lineWidth = 1;
    octx.strokeStyle = 'rgba(175, 220, 255, 0.14)';
    octx.stroke();

    // Subtle concentric drafting circles
    const radii = [Math.max(88, Math.round(baseUnit * 0.25)), Math.max(150, Math.round(baseUnit * 0.42))];
    radii.forEach((r, idx) => {
      octx.beginPath();
      octx.arc(cx, cy, r, 0, Math.PI * 2);
      octx.lineWidth = 0.9;
      octx.setLineDash(idx === 1 ? [6, 8] : []);
      octx.strokeStyle = idx === 0 ? 'rgba(210, 235, 255, 0.14)' : 'rgba(180, 220, 255, 0.09)';
      octx.stroke();
    });
    octx.setLineDash([]);

    // Small drafting '+' registration marks on major intersections
    octx.strokeStyle = 'rgba(220, 240, 255, 0.22)';
    octx.lineWidth = 1;
    for (let x = offX - major; x <= w + major; x += major) {
      for (let y = offY - major; y <= h + major; y += major) {
        const px = Math.round(x) + 0.5;
        const py = Math.round(y) + 0.5;
        octx.beginPath();
        octx.moveTo(px - 3.5, py);
        octx.lineTo(px + 3.5, py);
        octx.moveTo(px, py - 3.5);
        octx.lineTo(px, py + 3.5);
        octx.stroke();
      }
    }
    octx.restore();

    paintGrain(octx, w, h, 5);
    return off;
  }

  if (theme.id === 'daylight') {
    // Crisp high-contrast gallery stone with fine drafting dot field
    const grad = octx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.65);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    grad.addColorStop(1, 'rgba(17, 18, 20, 0.04)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, w, h);

    // Subtle orthogonal micro-dots for clean paper-like precision
    const step = 28;
    const ox = ((w % step) * 0.5);
    const oy = ((h % step) * 0.5);
    octx.fillStyle = 'rgba(17, 18, 20, 0.07)';
    for (let y = oy; y <= h; y += step) {
      for (let x = ox; x <= w; x += step) {
        octx.fillRect(x - 0.65, y - 0.65, 1.3, 1.3);
      }
    }

    // Two restrained hairline drafting rings centered
    const radii = [Math.max(88, Math.round(baseUnit * 0.24)), Math.max(148, Math.round(baseUnit * 0.40))];
    radii.forEach((r, idx) => {
      octx.beginPath();
      octx.arc(cx, cy, r, 0, Math.PI * 2);
      octx.lineWidth = 0.85;
      octx.setLineDash(idx === 1 ? [2, 8] : []);
      octx.strokeStyle = 'rgba(17, 18, 20, 0.08)';
      octx.stroke();
    });
    octx.setLineDash([]);

    paintGrain(octx, w, h, 4);
    return off;
  }

  if (theme.id === 'signage') {
    // Highway wayfinding matte asphalt plate with subtle double-rule corner brackets
    const grad = octx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.6);
    grad.addColorStop(0, 'rgba(248, 250, 252, 0.025)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, w, h);

    // Whispered dashed center meridian ticks
    octx.save();
    octx.strokeStyle = 'rgba(242, 201, 76, 0.07)';
    octx.lineWidth = 1.5;
    octx.setLineDash([10, 14]);
    octx.beginPath();
    octx.moveTo(cx, h * 0.16);
    octx.lineTo(cx, h * 0.84);
    octx.stroke();
    octx.setLineDash([]);

    // Subtle matte plate inset frame brackets around perimeter
    const pad = 18;
    const arm = 22;
    octx.strokeStyle = 'rgba(248, 250, 252, 0.12)';
    octx.lineWidth = 1.5;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      octx.beginPath();
      octx.moveTo(x + sx * arm, y);
      octx.lineTo(x, y);
      octx.lineTo(x, y + sy * arm);
      octx.stroke();
    }

    // Crisp concentric signage target ring
    octx.beginPath();
    octx.arc(cx, cy, Math.max(92, Math.round(baseUnit * 0.25)), 0, Math.PI * 2);
    octx.lineWidth = 1;
    octx.strokeStyle = 'rgba(242, 201, 76, 0.10)';
    octx.stroke();

    // Small cardinal arrows on outer guide circle
    const outerR = Math.max(152, Math.round(baseUnit * 0.41));
    octx.strokeStyle = 'rgba(248, 250, 252, 0.065)';
    octx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI * 0.5);
      octx.beginPath();
      octx.moveTo(cx + Math.cos(a) * (outerR - 7), cy + Math.sin(a) * (outerR - 7));
      octx.lineTo(cx + Math.cos(a) * (outerR + 7), cy + Math.sin(a) * (outerR + 7));
      octx.stroke();
    }
    octx.restore();

    paintGrain(octx, w, h, 8);
    return off;
  }

  // Default: Matte Charcoal (#0D0D0F) architectural reticle + concentric micro-dots
  const maxDim = Math.hypot(w, h) * 0.62;
  const grad = octx.createRadialGradient(cx, cy, 0, cx, cy, maxDim);
  grad.addColorStop(0, 'rgba(244, 244, 246, 0.028)');
  grad.addColorStop(0.45, 'rgba(244, 244, 246, 0.008)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, w, h);

  const guideRadii = [
    Math.max(88, Math.round(baseUnit * 0.24)),
    Math.max(144, Math.round(baseUnit * 0.39)),
    Math.max(210, Math.round(baseUnit * 0.54)),
  ];

  octx.save();
  guideRadii.forEach((gr, idx) => {
    octx.beginPath();
    octx.arc(cx, cy, gr, 0, Math.PI * 2);
    octx.lineWidth = 0.8;
    octx.setLineDash(idx === 1 ? [2, 8] : []);
    octx.strokeStyle = `rgba(244, 244, 246, ${(0.042 - idx * 0.009).toFixed(3)})`;
    octx.stroke();
  });

  octx.setLineDash([]);
  octx.strokeStyle = 'rgba(244, 244, 246, 0.065)';
  octx.lineWidth = 1;
  const innerR = guideRadii[0];
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI * 0.5);
    octx.beginPath();
    octx.moveTo(cx + Math.cos(a) * (innerR - 5), cy + Math.sin(a) * (innerR - 5));
    octx.lineTo(cx + Math.cos(a) * (innerR + 5), cy + Math.sin(a) * (innerR + 5));
    octx.stroke();
  }

  const outerR = guideRadii[2];
  octx.strokeStyle = 'rgba(244, 244, 246, 0.032)';
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI * 0.5) + Math.PI * 0.25;
    octx.beginPath();
    octx.moveTo(cx + Math.cos(a) * (outerR - 6), cy + Math.sin(a) * (outerR - 6));
    octx.lineTo(cx + Math.cos(a) * (outerR + 6), cy + Math.sin(a) * (outerR + 6));
    octx.stroke();
  }
  octx.restore();

  const ringSpacing = 32;
  const maxRadius = Math.hypot(cx, cy) + ringSpacing;
  for (let r = ringSpacing * 2; r < maxRadius; r += ringSpacing) {
    const fade = Math.max(0, 1 - r / (maxRadius * 0.96));
    const alpha = 0.036 * (0.28 + 0.72 * fade);
    octx.fillStyle = `rgba(244, 244, 246, ${alpha.toFixed(4)})`;
    const count = Math.max(16, Math.round((2 * Math.PI * r) / ringSpacing));
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (px < -2 || px > w + 2 || py < -2 || py > h + 2) continue;
      octx.fillRect(px - 0.6, py - 0.6, 1.2, 1.2);
    }
  }

  paintGrain(octx, w, h, 6);
  return off;
}

export function ChooserCanvas({
  theme,
  mode,
  winnerCount,
  teamCount,
  resetSignal,
  onHudChange,
}: ChooserCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ theme, mode, winnerCount, teamCount, onHudChange });
  const bgRebuildRef = useRef<(() => void) | null>(null);
  const resetHandlerRef = useRef<(() => void) | null>(null);
  const prevResetSignalRef = useRef(resetSignal);

  propsRef.current = { theme, mode, winnerCount, teamCount, onHudChange };

  useEffect(() => {
    bgRebuildRef.current?.();
  }, [theme]);

  useEffect(() => {
    if (resetSignal !== prevResetSignalRef.current) {
      prevResetSignalRef.current = resetSignal;
      resetHandlerRef.current?.();
    }
  }, [resetSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    let prefersReducedMotion = Boolean(reducedMotionQuery?.matches);
    const onMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener?.('change', onMotionChange);

    let appState: GamePhase = 'IDLE';
    let lockedMode: AppMode = propsRef.current.mode;
    let lockedSummary = '';
    let viewportW = 0;
    let viewportH = 0;
    let dpr = 1;
    let bgCanvas: HTMLCanvasElement | null = null;

    const touches = new Map<string, TouchPoint>();
    const exitingRings: ExitingRing[] = [];
    let winners: LockedItem[] = [];
    let lockedEdges: LockedEdge[] = [];
    const ripples: Ripple[] = [];

    let countdownStart = 0;
    let countdownResetFlash = 0;
    let lastTickSecond = 0;
    let lockedAt = 0;
    let allUpAt = 0;
    let washAlpha = 0;
    let resetting = false;
    let resetStart = 0;
    let orbitAngle = 0;
    let lastFrameTime = performance.now();
    let nextColorCursor = 0;
    let pinnedCounter = 0;
    let rafId = 0;
    let lastHudKey = '';
    let mouseDown = false;

    const getMinTouchesForMode = () => {
      const { mode: m, winnerCount: wc, teamCount: tc } = propsRef.current;
      if (m === 'winners') return wc + 1;
      if (m === 'teams') return tc;
      return 2;
    };

    const pickAvailableColor = (): number => {
      const len = propsRef.current.theme.palette.length;
      const used = new Set<number>();
      for (const t of touches.values()) used.add(t.colorIdx);
      if (appState === 'LOCKED') {
        for (const w of winners) used.add(w.colorIdx);
      }
      for (let i = 0; i < len; i++) {
        const idx = (nextColorCursor + i) % len;
        if (!used.has(idx)) {
          nextColorCursor = (idx + 1) % len;
          return idx;
        }
      }
      const fallback = nextColorCursor % len;
      nextColorCursor = (nextColorCursor + 1) % len;
      return fallback;
    };

    const rebuildBg = () => {
      if (viewportW <= 0 || viewportH <= 0) return;
      bgCanvas = buildBackgroundCanvas(viewportW, viewportH, dpr, propsRef.current.theme);
    };
    bgRebuildRef.current = rebuildBg;

    const resize = () => {
      const nextDpr = Math.min(window.devicePixelRatio || 1, 3);
      const rect = canvas.getBoundingClientRect();
      const vv = window.visualViewport;
      const nextW = Math.ceil(
        Math.max(
          window.innerWidth,
          document.documentElement.clientWidth || 0,
          rect.width || 0,
          vv ? vv.width : 0
        )
      );
      const nextH = Math.ceil(
        Math.max(
          window.innerHeight,
          document.documentElement.clientHeight || 0,
          rect.height || 0,
          vv ? vv.height : 0
        )
      );
      if (nextW === viewportW && nextH === viewportH && nextDpr === dpr && bgCanvas) {
        return;
      }
      viewportW = nextW;
      viewportH = nextH;
      dpr = nextDpr;
      canvas.width = Math.max(1, Math.round(viewportW * dpr));
      canvas.height = Math.max(1, Math.round(viewportH * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildBg();
    };

    const startOrResetCountdown = (now: number, isReset: boolean) => {
      appState = 'COUNTING';
      countdownStart = now;
      lastTickSecond = 3;
      if (isReset) {
        countdownResetFlash = 1;
      }
      audioEngine.playTick(3);
    };

    const evaluateStateAfterTouchChange = (now: number, isRemoval: boolean) => {
      if (appState === 'LOCKED') {
        if (touches.size === 0 && allUpAt === 0) {
          allUpAt = now;
        }
        return;
      }
      if (touches.size >= getMinTouchesForMode()) {
        startOrResetCountdown(now, appState === 'COUNTING');
      } else {
        appState = 'IDLE';
        lastTickSecond = 0;
        if (isRemoval && touches.size === 0) {
          countdownResetFlash = 0;
        }
      }
    };

    const hardResetToIdle = (now: number) => {
      appState = 'IDLE';
      winners = [];
      lockedEdges = [];
      lockedSummary = '';
      washAlpha = 0;
      resetting = false;
      allUpAt = 0;
      lastTickSecond = 0;
      countdownResetFlash = 0;
      if (touches.size >= getMinTouchesForMode()) {
        startOrResetCountdown(now, false);
      }
    };

    const fadeLockedAndReset = () => {
      const now = performance.now();
      if (appState !== 'LOCKED') {
        evaluateStateAfterTouchChange(now, false);
        return;
      }
      for (const w of winners) {
        exitingRings.push({
          x: w.x,
          y: w.y,
          colorIdx: w.colorIdx,
          startRadius: w.radius,
          endRadius: w.radius * 0.72,
          startAlpha: 0.8,
          startTime: now,
          duration: 190,
        });
      }
      hardResetToIdle(now);
    };
    resetHandlerRef.current = fadeLockedAndReset;

    const beginReset = (now: number) => {
      if (appState !== 'LOCKED' || resetting) return;
      resetting = true;
      resetStart = now;
    };

    const lockSelection = (now: number) => {
      const pool = Array.from(touches.values());
      const { mode: currentMode, winnerCount: wc, teamCount: tc, theme: curTheme } = propsRef.current;

      if (pool.length < getMinTouchesForMode()) {
        appState = 'IDLE';
        return;
      }

      fisherYatesShuffle(pool);
      lockedMode = currentMode;
      lockedEdges = [];
      lockedSummary = '';

      if (currentMode === 'winners') {
        const selected = pool.slice(0, wc);
        const winnerIds = new Set(selected.map((t) => t.id));

        winners = selected.map((t) => ({
          id: t.id,
          x: t.x,
          y: t.y,
          colorIdx: t.colorIdx,
          startColorIdx: t.colorIdx,
          radius: RING_RADIUS,
          targetRadius: WINNER_RING_RADIUS,
          stroke: RING_STROKE,
          targetStroke: WINNER_RING_STROKE,
          alpha: 1,
          revealDelay: 0,
          label: '',
          dash: [],
          isPrimary: true,
          teamIdx: -1,
        }));

        for (const w of winners) {
          ripples.push({
            x: w.x,
            y: w.y,
            colorIdx: w.colorIdx,
            startTime: now,
            duration: prefersReducedMotion ? 480 : 940,
            fromRadius: RING_RADIUS,
            toRadius: prefersReducedMotion ? 165 : Math.max(240, Math.min(viewportW, viewportH) * 0.40),
            lineWidth: 3.5,
          });
          if (!prefersReducedMotion) {
            ripples.push({
              x: w.x,
              y: w.y,
              colorIdx: w.colorIdx,
              startTime: now + 150,
              duration: 1120,
              fromRadius: RING_RADIUS + 4,
              toRadius: Math.max(300, Math.min(viewportW, viewportH) * 0.52),
              lineWidth: 1.5,
            });
          }
        }

        for (const t of pool) {
          if (!winnerIds.has(t.id)) {
            exitingRings.push({
              x: t.x,
              y: t.y,
              colorIdx: t.colorIdx,
              startRadius: RING_RADIUS * Math.max(0.4, t.scale),
              endRadius: RING_RADIUS * 0.14,
              startAlpha: 1,
              startTime: now,
              duration: 240,
            });
          }
        }
        audioEngine.playLock(wc);
      } else if (currentMode === 'teams') {
        const groups: LockedItem[][] = Array.from({ length: tc }, () => []);
        winners = pool.map((t, idx) => {
          const teamIdx = idx % tc;
          const def = curTheme.teamDefs[teamIdx];
          const item: LockedItem = {
            id: t.id,
            x: t.x,
            y: t.y,
            colorIdx: def.colorIdx,
            startColorIdx: t.colorIdx,
            radius: RING_RADIUS,
            targetRadius: RING_RADIUS + 3,
            stroke: RING_STROKE,
            targetStroke: 7,
            alpha: 1,
            revealDelay: 0,
            label: def.label,
            dash: def.dash,
            isPrimary: false,
            teamIdx,
          };
          groups[teamIdx].push(item);
          return item;
        });

        groups.forEach((members, teamIdx) => {
          const def = curTheme.teamDefs[teamIdx];
          lockedEdges.push(...computeGroupMstEdges(members, def.colorIdx, teamIdx));
        });

        for (const w of winners) {
          ripples.push({
            x: w.x,
            y: w.y,
            colorIdx: w.colorIdx,
            startTime: now + w.teamIdx * 45,
            duration: prefersReducedMotion ? 380 : 680,
            fromRadius: RING_RADIUS,
            toRadius: prefersReducedMotion ? 130 : 190,
            lineWidth: 3.2,
          });
        }

        lockedSummary = groups
          .map((g, i) => `${curTheme.teamDefs[i].label}: ${g.length}`)
          .join('  ·  ');
        audioEngine.playLock(tc);
      } else {
        winners = pool.map((t, idx) => {
          const delay = prefersReducedMotion ? 0 : idx * 65;
          const isFirst = idx === 0;
          return {
            id: t.id,
            x: t.x,
            y: t.y,
            colorIdx: t.colorIdx,
            startColorIdx: t.colorIdx,
            radius: RING_RADIUS,
            targetRadius: isFirst ? WINNER_RING_RADIUS : RING_RADIUS + 1,
            stroke: RING_STROKE,
            targetStroke: isFirst ? WINNER_RING_STROKE : 6,
            alpha: 1,
            revealDelay: delay,
            label: String(idx + 1),
            dash: [],
            isPrimary: isFirst,
            teamIdx: -1,
          };
        });

        for (let i = 0; i < winners.length - 1; i++) {
          lockedEdges.push({
            fromId: winners[i].id,
            toId: winners[i + 1].id,
            colorIdx: winners[i].colorIdx,
            teamIdx: -1,
            delay: winners[i + 1].revealDelay,
          });
        }

        for (const w of winners) {
          ripples.push({
            x: w.x,
            y: w.y,
            colorIdx: w.colorIdx,
            startTime: now + w.revealDelay,
            duration: prefersReducedMotion ? 360 : w.isPrimary ? 760 : 520,
            fromRadius: RING_RADIUS,
            toRadius: w.isPrimary ? (prefersReducedMotion ? 160 : 240) : 145,
            lineWidth: w.isPrimary ? 4 : 2.2,
          });
        }

        lockedSummary = `${winners.length} turns assigned`;
        audioEngine.playOrderCascade(winners.length);
      }

      appState = 'LOCKED';
      lockedAt = now;
      resetting = false;
      allUpAt = touches.size === 0 ? now : 0;
      washAlpha = 0;
    };

    const addTouch = (id: string, x: number, y: number, now: number) => {
      if (touches.has(id)) {
        moveTouch(id, x, y);
        return;
      }

      if (appState === 'LOCKED') {
        const cooldownDone =
          allUpAt > 0 &&
          now - allUpAt >= LOCK_COOLDOWN_MS &&
          now - lockedAt >= LOCK_COOLDOWN_MS;
        if (cooldownDone) {
          for (const w of winners) {
            exitingRings.push({
              x: w.x,
              y: w.y,
              colorIdx: w.colorIdx,
              startRadius: w.radius,
              endRadius: w.radius * 0.72,
              startAlpha: 0.85,
              startTime: now,
              duration: 200,
            });
          }
          winners = [];
          lockedEdges = [];
          lockedSummary = '';
          washAlpha = 0;
          resetting = false;
          allUpAt = 0;
          appState = 'IDLE';
        } else {
          return;
        }
      }

      const colorIdx = pickAvailableColor();
      touches.set(id, {
        id,
        x,
        y,
        colorIdx,
        scale: 0.3,
        scaleVel: 0,
        pinned: id.startsWith('pin_'),
      });
      audioEngine.playPlace(colorIdx);
      evaluateStateAfterTouchChange(now, false);
    };

    const moveTouch = (id: string, x: number, y: number) => {
      const t = touches.get(id);
      if (t) {
        t.x = x;
        t.y = y;
      }
      if (appState === 'LOCKED' && !resetting) {
        for (const w of winners) {
          if (w.id === id) {
            w.x = x;
            w.y = y;
          }
        }
      }
    };

    const removeTouch = (id: string, now: number) => {
      const t = touches.get(id);
      if (!t) return;
      touches.delete(id);

      if (appState !== 'LOCKED') {
        exitingRings.push({
          x: t.x,
          y: t.y,
          colorIdx: t.colorIdx,
          startRadius: RING_RADIUS * Math.max(0.4, t.scale),
          endRadius: RING_RADIUS * 0.55,
          startAlpha: 0.88,
          startTime: now,
          duration: 180,
        });
        audioEngine.playLift();
      }
      evaluateStateAfterTouchChange(now, true);
    };

    const reconcileTouches = (touchList: TouchList, now: number) => {
      const liveIds = new Set<string>();
      for (let i = 0; i < touchList.length; i++) {
        liveIds.add(`t_${touchList[i].identifier}`);
      }
      for (const key of Array.from(touches.keys())) {
        if (key.startsWith('t_') && !liveIds.has(key)) {
          removeTouch(key, now);
        }
      }
    };

    const clearAllRealTouches = (now: number) => {
      for (const key of Array.from(touches.keys())) {
        if (!touches.get(key)?.pinned) {
          removeTouch(key, now);
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      audioEngine.unlock();
      const now = performance.now();

      if (
        appState === 'LOCKED' &&
        !resetting &&
        allUpAt > 0 &&
        now - allUpAt >= LOCK_COOLDOWN_MS &&
        e.touches.length === 1 &&
        touches.size === 0
      ) {
        beginReset(now);
        return;
      }

      for (let i = 0; i < e.changedTouches.length; i++) {
        const ct = e.changedTouches[i];
        addTouch(`t_${ct.identifier}`, ct.clientX, ct.clientY, now);
      }
      reconcileTouches(e.touches, now);
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const ct = e.changedTouches[i];
        moveTouch(`t_${ct.identifier}`, ct.clientX, ct.clientY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      const now = performance.now();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const ct = e.changedTouches[i];
        removeTouch(`t_${ct.identifier}`, now);
      }
      reconcileTouches(e.touches, now);
    };

    const onTouchCancel = (e: TouchEvent) => {
      e.preventDefault();
      const now = performance.now();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const ct = e.changedTouches[i];
        removeTouch(`t_${ct.identifier}`, now);
      }
      reconcileTouches(e.touches, now);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      audioEngine.unlock();
      const now = performance.now();

      if (e.shiftKey) {
        for (const [key, t] of touches.entries()) {
          if (t.pinned && Math.hypot(t.x - e.clientX, t.y - e.clientY) <= RING_RADIUS) {
            removeTouch(key, now);
            return;
          }
        }
        pinnedCounter += 1;
        addTouch(`pin_${pinnedCounter}`, e.clientX, e.clientY, now);
        return;
      }

      if (
        appState === 'LOCKED' &&
        !resetting &&
        allUpAt > 0 &&
        now - allUpAt >= LOCK_COOLDOWN_MS &&
        touches.size === 0
      ) {
        beginReset(now);
        return;
      }

      mouseDown = true;
      addTouch('mouse', e.clientX, e.clientY, now);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseDown) return;
      moveTouch('mouse', e.clientX, e.clientY);
    };

    const onMouseUp = () => {
      if (!mouseDown) return;
      mouseDown = false;
      removeTouch('mouse', performance.now());
    };

    const onBlur = () => {
      mouseDown = false;
      clearAllRealTouches(performance.now());
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        mouseDown = false;
        clearAllRealTouches(performance.now());
      }
    };

    const onPreventGesture = (e: Event) => {
      const target = e.target as Element | null;
      if (!target?.closest?.('[data-hud="true"]')) {
        e.preventDefault();
      }
    };

    const onResize = () => resize();
    const onOrientation = () => window.setTimeout(resize, 80);

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchCancel, { passive: false });
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientation);
    document.addEventListener('visibilitychange', onVisibilityChange);
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'selectstart'].forEach((evt) => {
      document.addEventListener(evt, onPreventGesture, { passive: false });
    });

    const drawTouchRing = (
      curTheme: ChooserTheme,
      x: number,
      y: number,
      rgb: [number, number, number],
      radius: number,
      strokeWidth: number,
      fillAlpha: number,
      options: {
        progress?: number;
        counting?: boolean;
        anticipation?: number;
        resetFlash?: number;
        isWinner?: boolean;
        alpha?: number;
        dash?: number[];
        label?: string;
        labelReveal?: number;
      } = {}
    ) => {
      const {
        progress = 0,
        counting = false,
        anticipation = 0,
        resetFlash = 0,
        isWinner = false,
        alpha = 1,
        dash = [],
        label = '',
        labelReveal = 0,
      } = options;
      if (alpha <= 0.005 || radius <= 1) return;

      const inkRgb: [number, number, number] = curTheme.isLight ? [17, 18, 20] : [244, 244, 246];

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);

      // 1. Translucent matte inner fill
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, radius - strokeWidth * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, fillAlpha);
      ctx.fill();

      // 2. Crisp solid outer ring stroke
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = rgba(rgb, 1);
      ctx.stroke();

      // 3. Subtle inner registration rim
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, radius - strokeWidth - 5), 0, Math.PI * 2);
      ctx.lineWidth = isWinner ? 1.5 : 1;
      ctx.strokeStyle = isWinner
        ? rgba(inkRgb, curTheme.isLight ? 0.34 : 0.36)
        : rgba(inkRgb, curTheme.isLight ? 0.12 : 0.10);
      ctx.stroke();

      // 4. Countdown 12-tick dial, calm orbiting ring & smooth sweep + leading dot
      if (counting) {
        const orbitR = radius + ORBIT_OFFSET;

        ctx.beginPath();
        ctx.arc(0, 0, orbitR, 0, Math.PI * 2);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle =
          resetFlash > 0
            ? rgba(inkRgb, 0.10 + resetFlash * 0.24)
            : rgba(inkRgb, curTheme.isLight ? 0.12 : 0.08);
        ctx.stroke();

        ctx.save();
        ctx.strokeStyle = rgba(inkRgb, curTheme.isLight ? 0.20 : 0.15);
        ctx.lineWidth = 1;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const inner = orbitR - (i % 3 === 0 ? 4.5 : 2.5);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          ctx.lineTo(Math.cos(a) * (orbitR - 0.5), Math.sin(a) * (orbitR - 0.5));
          ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.rotate(orbitAngle);
        ctx.beginPath();
        ctx.arc(0, 0, orbitR + 7, 0, Math.PI * 2);
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 11]);
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(rgb, 0.34 + anticipation * 0.20);
        ctx.stroke();
        ctx.restore();

        if (progress > 0.002) {
          const startAngle = -Math.PI * 0.5;
          const endAngle = startAngle + Math.PI * 2 * Math.min(1, progress);
          ctx.beginPath();
          ctx.arc(0, 0, orbitR, startAngle, endAngle);
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.strokeStyle = rgba(rgb, 0.90);
          ctx.stroke();

          const hx = Math.cos(endAngle) * orbitR;
          const hy = Math.sin(endAngle) * orbitR;
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = curTheme.leadingDotColor;
          ctx.fill();
        }
      }

      // 5. Team distinct outer pattern collar
      if (dash.length > 0 && labelReveal > 0.02) {
        ctx.save();
        ctx.globalAlpha = alpha * labelReveal * 0.88;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 10, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.setLineDash(dash);
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(rgb, 0.95);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Locked primary halo ring (winners or Turn #1)
      if (isWinner) {
        ctx.beginPath();
        ctx.arc(0, 0, radius + 11, 0, Math.PI * 2);
        ctx.lineWidth = curTheme.id === 'signage' ? 2.4 : 2;
        ctx.strokeStyle = curTheme.haloColor;
        ctx.stroke();
      }

      // 7. Crisp label for Team Splitter (A/B/C) & Turn Order (1..N)
      if (label && labelReveal > 0.01) {
        const easeR = easeOutCubic(labelReveal);
        const fontSize =
          curTheme.id === 'signage'
            ? label.length > 1
              ? 44
              : 54
            : label.length > 1
              ? 36
              : 44;

        ctx.save();
        ctx.globalAlpha = alpha * easeR;
        const fontScale = 0.88 + 0.12 * easeR;
        ctx.scale(fontScale, fontScale);
        ctx.font = `${curTheme.numeralWeight} ${fontSize}px ${curTheme.canvasFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = curTheme.ink;
        ctx.fillText(label, 0, 2);
        ctx.restore();

        // Outer top index disc (clearly legible even before fingers lift)
        const badgeY = -(radius + (dash.length > 0 ? 10 : isWinner ? 11 : 2));
        ctx.save();
        ctx.globalAlpha = alpha * easeR;
        ctx.beginPath();
        ctx.arc(0, badgeY, 13.5, 0, Math.PI * 2);
        ctx.fillStyle = curTheme.badgeBg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(rgb, 1);
        ctx.stroke();
        ctx.font = `${curTheme.numeralWeight} ${curTheme.id === 'signage' ? 15 : 13}px ${curTheme.canvasFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = curTheme.ink;
        ctx.fillText(label, 0, badgeY + 0.5);
        ctx.restore();
      }

      ctx.restore();
    };

    const drawLockedEdges = (curTheme: ChooserTheme, now: number) => {
      if (lockedEdges.length === 0 || winners.length === 0) return;
      const byId = new Map<string, LockedItem>();
      for (const w of winners) byId.set(w.id, w);

      ctx.save();
      for (const edge of lockedEdges) {
        const a = byId.get(edge.fromId);
        const b = byId.get(edge.toId);
        if (!a || !b) continue;
        const elapsed = now - lockedAt - edge.delay;
        if (elapsed <= 0) continue;
        const drawT = easeOutQuart(Math.min(1, elapsed / (prefersReducedMotion ? 160 : 420)));
        const fadeAlpha = Math.min(a.alpha, b.alpha);
        if (fadeAlpha <= 0.01) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= (a.radius + b.radius + 14) * 0.85) continue;

        const ux = dx / dist;
        const uy = dy / dist;
        const sx = a.x + ux * (a.radius + 8);
        const sy = a.y + uy * (a.radius + 8);
        const fullEx = b.x - ux * (b.radius + 8);
        const fullEy = b.y - uy * (b.radius + 8);
        const ex = sx + (fullEx - sx) * drawT;
        const ey = sy + (fullEy - sy) * drawT;

        if (lockedMode === 'teams') {
          const rgb = curTheme.palette[edge.colorIdx % curTheme.palette.length].rgb;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.lineWidth = 2;
          ctx.setLineDash(curTheme.teamDefs[edge.teamIdx].dash.length ? [7, 6] : []);
          ctx.strokeStyle = rgba(rgb, (curTheme.isLight ? 0.56 : 0.44) * fadeAlpha);
          ctx.stroke();
        } else if (lockedMode === 'order') {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 6]);
          ctx.strokeStyle = rgba(curTheme.edgeStrokeRgb, 0.34 * fadeAlpha);
          ctx.stroke();

          if (drawT > 0.35) {
            const angle = Math.atan2(uy, ux);
            const headLen = 7;
            ctx.save();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex - headLen * Math.cos(angle - 0.55), ey - headLen * Math.sin(angle - 0.55));
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex - headLen * Math.cos(angle + 0.55), ey - headLen * Math.sin(angle + 0.55));
            ctx.lineWidth = 1.8;
            ctx.lineCap = 'round';
            ctx.strokeStyle = rgba(curTheme.edgeStrokeRgb, 0.58 * fadeAlpha);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      ctx.restore();
    };

    const drawWinnerWash = (curTheme: ChooserTheme, now: number) => {
      if (washAlpha <= 0.003 || winners.length === 0) return;
      const expandT = easeOutQuart(Math.min(1, (now - lockedAt) / (prefersReducedMotion ? 260 : 720)));
      const maxR = Math.hypot(viewportW, viewportH) * (0.4 + expandT * 0.85);
      const scale = curTheme.isLight ? 0.72 : 1.0;

      ctx.save();
      if (lockedMode === 'winners' && winners.length === 1) {
        const w = winners[0];
        const rgb = curTheme.palette[w.colorIdx % curTheme.palette.length].rgb;
        const grad = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, maxR);
        grad.addColorStop(0, rgba(rgb, 0.28 * scale * washAlpha));
        grad.addColorStop(0.55, rgba(rgb, 0.18 * scale * washAlpha));
        grad.addColorStop(1, rgba(rgb, 0.11 * scale * washAlpha));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else if (lockedMode === 'order') {
        ctx.fillStyle = rgba(curTheme.washBaseRgb, curTheme.washBaseAlpha * 0.75 * washAlpha);
        ctx.fillRect(0, 0, viewportW, viewportH);
        const first = winners[0];
        const rgb = curTheme.palette[first.colorIdx % curTheme.palette.length].rgb;
        const poolR = Math.min(viewportW, viewportH) * (0.42 + expandT * 0.30);
        const grad = ctx.createRadialGradient(first.x, first.y, 0, first.x, first.y, poolR);
        grad.addColorStop(0, rgba(rgb, 0.21 * scale * washAlpha));
        grad.addColorStop(0.6, rgba(rgb, 0.07 * scale * washAlpha));
        grad.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else {
        ctx.fillStyle = rgba(curTheme.washBaseRgb, curTheme.washBaseAlpha * washAlpha);
        ctx.fillRect(0, 0, viewportW, viewportH);
        for (const w of winners) {
          const rgb = curTheme.palette[w.colorIdx % curTheme.palette.length].rgb;
          const poolR =
            Math.min(viewportW, viewportH) *
            (lockedMode === 'teams' ? 0.32 : 0.38 + expandT * 0.22);
          const grad = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, poolR);
          grad.addColorStop(
            0,
            rgba(rgb, (lockedMode === 'teams' ? 0.19 : 0.24) * scale * washAlpha)
          );
          grad.addColorStop(0.6, rgba(rgb, 0.06 * scale * washAlpha));
          grad.addColorStop(1, rgba(rgb, 0));
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, viewportW, viewportH);
        }
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      const curTheme = propsRef.current.theme;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      let progress = 0;
      let anticipation = 0;
      let countdownText = '';

      if (appState === 'COUNTING') {
        const elapsed = now - countdownStart;
        const remaining = Math.max(0, COUNTDOWN_MS - elapsed);
        progress = Math.min(1, elapsed / COUNTDOWN_MS);
        countdownText = String(Math.max(1, Math.ceil(remaining / 1000)));

        if (remaining <= ANTICIPATION_MS) {
          anticipation = 1 - remaining / ANTICIPATION_MS;
        }

        const currentSec = Math.ceil(remaining / 1000);
        if (currentSec < lastTickSecond && currentSec >= 1) {
          lastTickSecond = currentSec;
          audioEngine.playTick(currentSec);
        }

        const speed = prefersReducedMotion ? 0.2 : 0.42 + anticipation * 0.55;
        orbitAngle += dt * speed;

        if (countdownResetFlash > 0) {
          countdownResetFlash = Math.max(0, countdownResetFlash - dt * 3.0);
        }

        if (remaining <= 0) {
          lockSelection(now);
        }
      } else {
        countdownResetFlash = 0;
      }

      if (appState === 'LOCKED') {
        if (resetting) {
          const t = Math.min(1, (now - resetStart) / 240);
          washAlpha = 1 - easeOutCubic(t);
          for (const w of winners) {
            w.alpha = 1 - easeOutCubic(t);
            w.radius = w.targetRadius * (1 - 0.08 * t);
          }
          if (t >= 1) {
            hardResetToIdle(now);
          }
        } else {
          const t = Math.min(1, (now - lockedAt) / 360);
          washAlpha = easeOutCubic(t);
          for (const w of winners) {
            const elapsed = Math.max(0, now - lockedAt - w.revealDelay);
            const popT = Math.min(1, elapsed / 440);
            const gentleSettle = prefersReducedMotion
              ? easeOutCubic(popT)
              : easeOutQuart(popT) + 0.028 * Math.sin(popT * Math.PI) * (1 - popT);
            w.radius = RING_RADIUS + (w.targetRadius - RING_RADIUS) * gentleSettle;
            w.stroke = RING_STROKE + (w.targetStroke - RING_STROKE) * easeOutCubic(popT);
            w.alpha = 1;
          }
        }
      }

      // Critically-damped glide for live touches
      for (const t of touches.values()) {
        if (prefersReducedMotion) {
          t.scale = Math.min(1, t.scale + dt * 8);
        } else {
          const stiffness = 185;
          const damping = 24;
          const force = (1 - t.scale) * stiffness;
          t.scaleVel = (t.scaleVel + force * dt) * Math.exp(-damping * dt);
          t.scale += t.scaleVel * dt;
          if (Math.abs(1 - t.scale) < 0.002 && Math.abs(t.scaleVel) < 0.002) {
            t.scale = 1;
            t.scaleVel = 0;
          }
        }
      }

      // Draw frame
      if (bgCanvas) {
        ctx.drawImage(bgCanvas, 0, 0, viewportW, viewportH);
      } else {
        ctx.fillStyle = curTheme.bg;
        ctx.fillRect(0, 0, viewportW, viewportH);
      }

      // Subtle breathing halo when idle
      if (appState === 'IDLE' && touches.size === 0 && !prefersReducedMotion) {
        const breathe = 0.5 + 0.5 * Math.sin(now * 0.00125);
        const idleR = 54 + breathe * 10;
        const haloRgb: [number, number, number] = curTheme.isLight ? [17, 18, 20] : [244, 244, 246];
        ctx.save();
        ctx.beginPath();
        ctx.arc(viewportW * 0.5, viewportH * 0.5, idleR, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = rgba(haloRgb, 0.045 + breathe * 0.035);
        ctx.stroke();
        ctx.restore();
      }

      if (appState === 'LOCKED') {
        drawWinnerWash(curTheme, now);
        drawLockedEdges(curTheme, now);
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const elapsed = now - r.startTime;
        if (elapsed < 0) continue;
        const t = elapsed / r.duration;
        if (t >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const eased = easeOutQuart(t);
        const curR = r.fromRadius + (r.toRadius - r.fromRadius) * eased;
        const alpha = (1 - eased) * 0.46;
        ctx.save();
        ctx.beginPath();
        ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
        ctx.lineWidth = r.lineWidth * (1 - t * 0.65);
        ctx.strokeStyle = rgba(curTheme.palette[r.colorIdx % curTheme.palette.length].rgb, alpha);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = exitingRings.length - 1; i >= 0; i--) {
        const e = exitingRings[i];
        const t = (now - e.startTime) / e.duration;
        if (t >= 1) {
          exitingRings.splice(i, 1);
          continue;
        }
        const eased = easeOutCubic(t);
        const curR = e.startRadius + (e.endRadius - e.startRadius) * eased;
        const alpha = e.startAlpha * (1 - eased);
        drawTouchRing(
          curTheme,
          e.x,
          e.y,
          curTheme.palette[e.colorIdx % curTheme.palette.length].rgb,
          curR,
          RING_STROKE * (1 - eased * 0.4),
          curTheme.ringFillAlpha,
          { alpha }
        );
      }

      if (appState !== 'LOCKED') {
        const counting = appState === 'COUNTING';
        let pulseOffset = 0;
        if (counting && anticipation > 0 && !prefersReducedMotion) {
          const freq = 3.2 + anticipation * 1.8;
          const phase = ((now - countdownStart) / 1000) * freq;
          pulseOffset = -anticipation * 2.0 + Math.sin(phase) * (0.9 + anticipation * 0.5);
        }

        for (const t of touches.values()) {
          const radius = Math.max(8, RING_RADIUS * t.scale + pulseOffset);
          const fillAlpha = curTheme.ringFillAlpha + anticipation * 0.04;
          drawTouchRing(
            curTheme,
            t.x,
            t.y,
            curTheme.palette[t.colorIdx % curTheme.palette.length].rgb,
            radius,
            RING_STROKE,
            fillAlpha,
            {
              progress,
              counting,
              anticipation,
              resetFlash: countdownResetFlash,
            }
          );
        }
      } else {
        for (const w of winners) {
          const elapsed = Math.max(0, now - lockedAt - w.revealDelay);
          const morphT = Math.min(1, elapsed / 260);
          const labelReveal = Math.min(1, elapsed / 240);
          const startRgb = curTheme.palette[w.startColorIdx % curTheme.palette.length].rgb;
          const endRgb = curTheme.palette[w.colorIdx % curTheme.palette.length].rgb;
          const rgb = w.startColorIdx !== w.colorIdx ? lerpRgb(startRgb, endRgb, easeOutCubic(morphT)) : endRgb;
          const fillAlpha = w.isPrimary
            ? curTheme.ringFillAlpha + 0.12
            : lockedMode === 'teams'
              ? curTheme.ringFillAlpha + 0.10
              : curTheme.ringFillAlpha + 0.04;

          drawTouchRing(curTheme, w.x, w.y, rgb, w.radius, w.stroke, fillAlpha, {
            isWinner: w.isPrimary,
            alpha: w.alpha,
            dash: w.dash,
            label: w.label,
            labelReveal,
          });
        }
      }

      const activeCount = touches.size;
      const canTapReset =
        appState === 'LOCKED' &&
        !resetting &&
        activeCount === 0 &&
        allUpAt > 0 &&
        now - allUpAt >= LOCK_COOLDOWN_MS;
      const summaryText = appState === 'LOCKED' && !resetting ? lockedSummary : '';
      const hudKey = `${appState}|${activeCount}|${countdownText}|${summaryText}|${canTapReset}`;
      if (hudKey !== lastHudKey) {
        lastHudKey = hudKey;
        propsRef.current.onHudChange({
          phase: appState,
          activeCount,
          countdownText,
          summaryText,
          canTapReset,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    resize();
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchCancel);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientation);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'selectstart'].forEach((evt) => {
        document.removeEventListener(evt, onPreventGesture);
      });
      reducedMotionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Touch area for selecting random fingers"
      className="fixed inset-0 block touch-none select-none"
      style={{
        width: '100vw',
        height: '100dvh',
        backgroundColor: theme.bg,
      }}
    />
  );
}
