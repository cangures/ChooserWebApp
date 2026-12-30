import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Check, Palette, Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from './audio';
import {
  ChooserCanvas,
  type AppMode,
  type HudSnapshot,
} from './components/ChooserCanvas';
import {
  STORAGE_MODE_KEY,
  STORAGE_TEAMS_KEY,
  STORAGE_THEME_KEY,
  STORAGE_WINNERS_KEY,
  THEME_ORDER,
  THEMES,
  readStoredTheme,
  type ThemeId,
} from './themes';

const MODES: Array<{ id: AppMode; label: string }> = [
  { id: 'winners', label: 'Winners' },
  { id: 'teams', label: 'Teams' },
  { id: 'order', label: 'Order' },
];

const INITIAL_HUD: HudSnapshot = {
  phase: 'IDLE',
  activeCount: 0,
  countdownText: '',
  summaryText: '',
  canTapReset: false,
};

function readStoredMode(): AppMode {
  try {
    const raw = localStorage.getItem(STORAGE_MODE_KEY);
    if (raw === 'winners' || raw === 'teams' || raw === 'order') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'winners';
}

function readStoredWinners(): 1 | 2 | 3 {
  try {
    const n = Number(localStorage.getItem(STORAGE_WINNERS_KEY));
    if (n === 1 || n === 2 || n === 3) return n;
  } catch {
    // Ignore storage errors
  }
  return 1;
}

function readStoredTeams(): 2 | 3 {
  try {
    const n = Number(localStorage.getItem(STORAGE_TEAMS_KEY));
    if (n === 2 || n === 3) return n;
  } catch {
    // Ignore storage errors
  }
  return 2;
}

export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>(readStoredTheme);
  const [mode, setMode] = useState<AppMode>(readStoredMode);
  const [winnerCount, setWinnerCount] = useState<1 | 2 | 3>(readStoredWinners);
  const [teamCount, setTeamCount] = useState<2 | 3>(readStoredTeams);
  const [isMuted, setIsMuted] = useState<boolean>(() => audioEngine.isMuted());
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const theme = THEMES[themeId];

  // Sync active theme background permanently onto html, body, #root, and browser chrome meta tags
  useEffect(() => {
    document.documentElement.style.setProperty('--bg', theme.bg);
    document.documentElement.style.backgroundColor = theme.bg;
    document.body.style.backgroundColor = theme.bg;
    const rootEl = document.getElementById('root');
    if (rootEl) rootEl.style.backgroundColor = theme.bg;

    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute('content', theme.bg);

    let metaStatus = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (!metaStatus) {
      metaStatus = document.createElement('meta');
      metaStatus.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
      document.head.appendChild(metaStatus);
    }
    metaStatus.setAttribute('content', theme.statusBarStyle);
  }, [theme]);

  // Dismiss theme popover on outside click/touch or Escape
  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (e: Event) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  const handleHudChange = useCallback((next: HudSnapshot) => {
    setHud(next);
  }, []);

  const stopBubble = (e: SyntheticEvent) => {
    e.stopPropagation();
  };

  const selectTheme = (nextId: ThemeId) => {
    audioEngine.unlock();
    setThemeId(nextId);
    setThemeMenuOpen(false);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, nextId);
    } catch {
      // Ignore storage errors
    }
    audioEngine.playPlace(THEME_ORDER.indexOf(nextId));
  };

  const selectMode = (nextMode: AppMode) => {
    audioEngine.unlock();
    if (nextMode === mode) return;
    setMode(nextMode);
    setThemeMenuOpen(false);
    try {
      localStorage.setItem(STORAGE_MODE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
    audioEngine.playPlace(MODES.findIndex((m) => m.id === nextMode));
    setResetSignal((s) => s + 1);
  };

  const selectWinners = (count: 1 | 2 | 3) => {
    audioEngine.unlock();
    if (count === winnerCount) return;
    setWinnerCount(count);
    try {
      localStorage.setItem(STORAGE_WINNERS_KEY, String(count));
    } catch {
      // Ignore storage errors
    }
    audioEngine.playPlace(count);
    setResetSignal((s) => s + 1);
  };

  const selectTeams = (count: 2 | 3) => {
    audioEngine.unlock();
    if (count === teamCount) return;
    setTeamCount(count);
    try {
      localStorage.setItem(STORAGE_TEAMS_KEY, String(count));
    } catch {
      // Ignore storage errors
    }
    audioEngine.playPlace(count + 2);
    setResetSignal((s) => s + 1);
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    audioEngine.setMuted(nextMuted);
    setIsMuted(nextMuted);
    if (!nextMuted) {
      audioEngine.unlock();
      audioEngine.playPlace(1);
    }
  };

  const minTouches = mode === 'winners' ? winnerCount + 1 : mode === 'teams' ? teamCount : 2;
  const needed = Math.max(0, minTouches - hud.activeCount);
  const statusText =
    hud.phase === 'COUNTING'
      ? hud.countdownText
      : hud.phase === 'LOCKED' && hud.summaryText
        ? hud.summaryText
        : hud.phase === 'IDLE' && hud.activeCount > 0 && needed > 0
          ? needed === 1
            ? 'Add 1 more finger'
            : `Add ${needed} more fingers`
          : '';

  const modeIdx = MODES.findIndex((m) => m.id === mode);
  const winnerIdx = winnerCount - 1;
  const teamIdx = teamCount === 2 ? 0 : 1;
  const hidePrompt = hud.activeCount > 0 || hud.phase === 'LOCKED';
  const showSub = mode !== 'order';

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none select-none"
      style={{
        width: '100vw',
        height: '100dvh',
        margin: 0,
        padding: 0,
        backgroundColor: theme.bg,
        color: theme.ink,
        fontFamily: theme.fontFamily,
        overscrollBehavior: 'none',
      }}
    >
      <ChooserCanvas
        theme={theme}
        mode={mode}
        winnerCount={winnerCount}
        teamCount={teamCount}
        resetSignal={resetSignal}
        onHudChange={handleHudChange}
      />

      {/* Floating Top HUD — safe-area padding applies only here, never to canvas wrapper */}
      <header
        data-hud="true"
        onTouchStart={stopBubble}
        onTouchMove={stopBubble}
        onTouchEnd={stopBubble}
        onMouseDown={stopBubble}
        className="hud-safe-top fixed top-0 left-0 right-0 z-20 flex flex-col items-center pointer-events-none"
      >
        <div className="w-full max-w-[440px] grid grid-cols-[44px_1fr_44px] items-center gap-2">
          {/* Theme / Skin Switcher Button */}
          <div ref={themeMenuRef} className="relative col-start-1 justify-self-start pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                setThemeMenuOpen((open) => !open);
              }}
              aria-label="Theme"
              aria-haspopup="menu"
              aria-expanded={themeMenuOpen}
              title="Switch theme"
              className="w-[44px] h-[44px] rounded-full flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${themeMenuOpen ? theme.hairlineStrong : theme.hairline}`,
                color: theme.ink,
                touchAction: 'manipulation',
                outlineColor: theme.ink,
              }}
            >
              <Palette size={18} strokeWidth={1.85} aria-hidden="true" />
            </button>

            {themeMenuOpen && (
              <div
                role="menu"
                aria-label="Display themes"
                className="absolute left-0 top-[52px] w-[212px] rounded-2xl p-1.5 z-30"
                style={{
                  backgroundColor: theme.surface,
                  border: `1px solid ${theme.hairlineStrong}`,
                  boxShadow: theme.isLight
                    ? '0 10px 28px rgba(17, 18, 20, 0.12)'
                    : '0 12px 32px rgba(0, 0, 0, 0.45)',
                  touchAction: 'manipulation',
                }}
              >
                {THEME_ORDER.map((id) => {
                  const option = THEMES[id];
                  const active = id === themeId;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => selectTheme(id)}
                      className="w-full h-[44px] px-3 rounded-xl flex items-center justify-between gap-3 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                      style={{
                        backgroundColor: active ? theme.surfaceElevated : 'transparent',
                        color: theme.ink,
                        fontFamily: option.fontFamily,
                        fontSize: id === 'signage' ? '15px' : '13px',
                        fontWeight: active ? 600 : 500,
                        letterSpacing: id === 'signage' ? '0.02em' : '-0.01em',
                        outlineColor: theme.ink,
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-full shrink-0 overflow-hidden grid grid-cols-2"
                          style={{
                            border: `1px solid ${theme.hairlineStrong}`,
                          }}
                        >
                          <span style={{ backgroundColor: option.swatchPreview[0] }} />
                          <span style={{ backgroundColor: option.swatchPreview[1] }} />
                        </span>
                        <span className="truncate whitespace-nowrap">{option.name}</span>
                      </span>
                      {active && <Check size={14} strokeWidth={2.4} style={{ color: theme.accent }} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Centered Mode Segmented Selector */}
          <div
            role="group"
            aria-label="Selection mode"
            className="col-start-2 justify-self-center relative inline-grid grid-cols-3 p-[3px] rounded-full pointer-events-auto"
            style={{
              backgroundColor: theme.surface,
              border: `1px solid ${theme.hairline}`,
              touchAction: 'manipulation',
            }}
          >
            <div
              aria-hidden="true"
              className="absolute top-[3px] left-[3px] h-[36px] w-[70px] sm:w-[74px] rounded-full pointer-events-none transition-transform duration-200"
              style={{
                backgroundColor: theme.thumb,
                transform: `translateX(${modeIdx * 100}%)`,
                transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
            {MODES.map((m) => {
              const active = m.id === mode;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  aria-pressed={active}
                  className="seg-hit-expand relative z-10 h-[36px] w-[70px] sm:w-[74px] px-2 rounded-full flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    color: active ? theme.thumbInk : theme.inkMuted,
                    fontSize: theme.id === 'signage' ? '15px' : '13px',
                    fontWeight: theme.id === 'signage' ? 700 : 600,
                    letterSpacing: theme.letterSpacing,
                    outlineColor: theme.ink,
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Mute Toggle — strictly renders ONE SVG icon at a time */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={isMuted}
            title={isMuted ? 'Unmute sound' : 'Mute sound'}
            className="col-start-3 justify-self-end w-[44px] h-[44px] rounded-full flex items-center justify-center cursor-pointer pointer-events-auto transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: theme.surface,
              border: `1px solid ${theme.hairline}`,
              color: isMuted ? theme.inkSubtle : theme.ink,
              touchAction: 'manipulation',
              outlineColor: theme.ink,
            }}
          >
            {isMuted ? (
              <VolumeX size={19} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <Volume2 size={19} strokeWidth={1.9} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Contextual sub-selector row (1/2/3 winners or 2/3 teams) */}
        <div
          className="mt-2 flex items-center justify-center min-h-[34px] transition-all duration-200"
          style={{
            opacity: showSub ? 1 : 0,
            transform: showSub ? 'translateY(0)' : 'translateY(-4px)',
            pointerEvents: showSub ? 'auto' : 'none',
          }}
        >
          {mode === 'winners' && (
            <div
              role="group"
              aria-label="Number of winners"
              className="relative inline-grid grid-cols-3 p-[2px] rounded-full"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${theme.hairline}`,
                touchAction: 'manipulation',
              }}
            >
              <div
                aria-hidden="true"
                className="absolute top-[2px] left-[2px] h-[28px] w-[44px] rounded-full pointer-events-none transition-transform duration-200"
                style={{
                  backgroundColor: theme.surfaceElevated,
                  border: `1px solid ${theme.hairlineStrong}`,
                  transform: `translateX(${winnerIdx * 44}px)`,
                  transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
              {([1, 2, 3] as const).map((n) => {
                const active = winnerCount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => selectWinners(n)}
                    aria-pressed={active}
                    aria-label={n === 1 ? '1 winner' : `${n} winners`}
                    className="sub-hit-expand relative z-10 h-[28px] w-[44px] rounded-full flex items-center justify-center tabular-nums cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      color: active ? theme.ink : theme.inkSubtle,
                      fontSize: theme.id === 'signage' ? '14px' : '12px',
                      fontWeight: 700,
                      outlineColor: theme.ink,
                    }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'teams' && (
            <div
              role="group"
              aria-label="Number of teams"
              className="relative inline-grid grid-cols-2 p-[2px] rounded-full"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${theme.hairline}`,
                touchAction: 'manipulation',
              }}
            >
              <div
                aria-hidden="true"
                className="absolute top-[2px] left-[2px] h-[28px] w-[78px] rounded-full pointer-events-none transition-transform duration-200"
                style={{
                  backgroundColor: theme.surfaceElevated,
                  border: `1px solid ${theme.hairlineStrong}`,
                  transform: `translateX(${teamIdx * 78}px)`,
                  transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
              {([2, 3] as const).map((n) => {
                const active = teamCount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => selectTeams(n)}
                    aria-pressed={active}
                    aria-label={`${n} teams`}
                    className="sub-hit-expand relative z-10 h-[28px] w-[78px] px-1.5 rounded-full flex items-center justify-center whitespace-nowrap tabular-nums cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      color: active ? theme.ink : theme.inkSubtle,
                      fontSize: theme.id === 'signage' ? '14px' : '12px',
                      fontWeight: 600,
                      outlineColor: theme.ink,
                    }}
                  >
                    {n} Teams
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quiet status / countdown / summary line */}
        <div
          aria-live="polite"
          className="mt-2 min-h-[20px] flex items-center justify-center whitespace-nowrap tabular-nums transition-all duration-150 pointer-events-none"
          style={{
            opacity: statusText ? 1 : 0,
            transform: statusText ? 'translateY(0)' : 'translateY(-4px)',
            color:
              hud.phase === 'COUNTING'
                ? theme.ink
                : hud.phase === 'LOCKED'
                  ? theme.ink
                  : theme.inkMuted,
            fontSize:
              hud.phase === 'COUNTING'
                ? theme.id === 'signage'
                  ? '22px'
                  : '16px'
                : theme.id === 'signage'
                  ? '15px'
                  : '13px',
            fontWeight: hud.phase === 'COUNTING' || hud.phase === 'LOCKED' ? 700 : 500,
            letterSpacing: hud.phase === 'COUNTING' ? '0.03em' : theme.letterSpacing,
          }}
        >
          {statusText}
        </div>
      </header>

      {/* Quiet idle center prompt */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-10 flex items-center justify-center px-8 pointer-events-none transition-all duration-200"
        style={{
          opacity: hidePrompt ? 0 : 1,
          transform: hidePrompt ? 'scale(0.985)' : 'scale(1)',
        }}
      >
        <p
          className="m-0 text-center"
          style={{
            color: theme.inkMuted,
            fontSize: theme.id === 'signage' ? 'clamp(22px, 5.4vw, 28px)' : 'clamp(18px, 4.6vw, 22px)',
            fontWeight: theme.id === 'signage' ? 700 : 500,
            letterSpacing: theme.id === 'signage' ? '0.03em' : '-0.02em',
            textWrap: 'balance',
          }}
        >
          Place fingers to start
        </p>
      </div>

      {/* Bottom floating tap-to-reset hint (safe-area padded independently) */}
      <div
        aria-live="polite"
        className="hud-safe-bottom fixed left-0 right-0 bottom-0 z-10 flex items-center justify-center pointer-events-none transition-all duration-200"
        style={{
          opacity: hud.canTapReset ? 1 : 0,
          transform: hud.canTapReset ? 'translateY(0)' : 'translateY(6px)',
        }}
      >
        <span
          className="whitespace-nowrap"
          style={{
            color: theme.inkMuted,
            fontSize: theme.id === 'signage' ? '15px' : '13px',
            fontWeight: theme.id === 'signage' ? 700 : 500,
            letterSpacing: theme.letterSpacing,
          }}
        >
          Tap to reset
        </span>
      </div>
    </div>
  );
}
