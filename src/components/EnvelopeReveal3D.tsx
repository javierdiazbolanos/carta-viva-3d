import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Envelope3DScene } from '../envelope/Envelope3DScene';
import { getPhaseDuration } from '../envelope/timeline';
import {
  EnvelopeConfig,
  EnvelopePhase,
  getBackdropPreset,
  isBackdropDark,
} from '../types/envelope';

export interface EnvelopeReveal3DHandle {
  flip: () => void;
  breakAndOpen: () => void;
  reset: () => void;
}

interface EnvelopeReveal3DProps {
  config: EnvelopeConfig;
  initialRevealed?: boolean;
  onPhaseChange?: (phase: EnvelopePhase) => void;
  onPaperGrainReady?: (dataUrl: string) => void;
  children: React.ReactNode;
}

export const EnvelopeReveal3D = forwardRef<EnvelopeReveal3DHandle, EnvelopeReveal3DProps>(
  function EnvelopeReveal3D(
    { config, initialRevealed = false, onPhaseChange, onPaperGrainReady, children },
    ref
  ) {
    const [phase, setPhase] = useState<EnvelopePhase>(
      initialRevealed ? 'revealed' : 'front-idle'
    );
    const [webglFailed, setWebglFailed] = useState(false);
    const [rsvpEntered, setRsvpEntered] = useState(initialRevealed);
    const [mountKey, setMountKey] = useState(0);

    const canvasMountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<Envelope3DScene | null>(null);
    const configRef = useRef(config);
    configRef.current = config;

    const onPhaseChangeRef = useRef(onPhaseChange);
    onPhaseChangeRef.current = onPhaseChange;
    const onPaperGrainReadyRef = useRef(onPaperGrainReady);
    onPaperGrainReadyRef.current = onPaperGrainReady;

    const shouldKeep3DStageMounted =
      !webglFailed && !(phase === 'revealed' && config.removeEnvelopeAfterReveal);

    const handleScenePhaseChange = useCallback((nextPhase: EnvelopePhase) => {
      setPhase(nextPhase);
      onPhaseChangeRef.current?.(nextPhase);
    }, []);

    // Mount WebGLRenderer once per envelope session; unmount cleanly at revealed if configured
    useEffect(() => {
      if (!shouldKeep3DStageMounted) {
        sceneRef.current?.dispose();
        sceneRef.current = null;
        return;
      }

      const mountEl = canvasMountRef.current;
      if (!mountEl) return;

      const scene = new Envelope3DScene(mountEl, configRef.current, {
        onPhaseChange: handleScenePhaseChange,
        onCssPaperGrainReady: (url) => onPaperGrainReadyRef.current?.(url),
        onWebGLFallback: () => setWebglFailed(true),
      });
      sceneRef.current = scene;

      return () => {
        scene.dispose();
        if (sceneRef.current === scene) {
          sceneRef.current = null;
        }
      };
    }, [shouldKeep3DStageMounted, mountKey, handleScenePhaseChange]);

    // Sync live parameter changes onto the running 3D scene without tearing down the WebGL canvas
    useEffect(() => {
      sceneRef.current?.updateConfig(config);
    }, [config]);

    const initialRevealedRef = useRef(initialRevealed);

    // Continuous zero-pause handoff choreography:
    // RSVP is pre-mounted silently at opacity 0 during 'emerging' (strictly behind the opaque z-30 stage)
    // so the exact frame 'handoff' begins, it glides upward immediately with 0ms layout or timer lag!
    useEffect(() => {
      if (phase === 'handoff' || phase === 'revealed') {
        if (initialRevealedRef.current) {
          initialRevealedRef.current = false;
          setRsvpEntered(true);
          return;
        }
        // Single rAF ensures initial painted transform is committed even on direct jumps to 'revealed'
        const raf = window.requestAnimationFrame(() => {
          setRsvpEntered(true);
        });
        return () => window.cancelAnimationFrame(raf);
      }
      setRsvpEntered(false);
    }, [phase]);

    const handleFlip = useCallback(() => {
      if (webglFailed) {
        handleScenePhaseChange('back-sealed');
        return;
      }
      sceneRef.current?.triggerFlip();
    }, [webglFailed, handleScenePhaseChange]);

    const handleBreakAndOpen = useCallback(() => {
      if (webglFailed) {
        handleScenePhaseChange('revealed');
        return;
      }
      sceneRef.current?.triggerBreakAndOpen();
    }, [webglFailed, handleScenePhaseChange]);

    const handleReset = useCallback(() => {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      setRsvpEntered(false);
      if (sceneRef.current) {
        sceneRef.current.resetToFront();
      } else {
        // Re-mount cleanly if WebGL stage was unmounted after reveal
        setPhase('front-idle');
        onPhaseChangeRef.current?.('front-idle');
        setMountKey((k) => k + 1);
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        flip: handleFlip,
        breakAndOpen: handleBreakAndOpen,
        reset: handleReset,
      }),
      [handleFlip, handleBreakAndOpen, handleReset]
    );

    // Keyboard accessibility (Enter / Space) when envelope stage is active
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (phase !== 'front-idle' && phase !== 'back-sealed') return;
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.tagName === 'BUTTON' ||
            target.isContentEditable)
        ) {
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (phase === 'front-idle') handleFlip();
          else if (phase === 'back-sealed') handleBreakAndOpen();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [phase, handleFlip, handleBreakAndOpen]);

    const darkBg = isBackdropDark(config);
    const stageBgHex =
      config.backdropPreset === 'solid'
        ? config.backdropSolidColor
        : getBackdropPreset(config.backdropPreset).baseHex;

    // Pre-mount RSVP invisibly during 'emerging' behind the z-30 stage so 'handoff' starts with 0ms stutter
    const showRsvpMount = phase === 'emerging' || phase === 'handoff' || phase === 'revealed';
    const stageOpacity = phase === 'handoff' || phase === 'revealed' ? 0 : 1;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const handoffMs = Math.round(
      getPhaseDuration('handoff', config.speed, prefersReducedMotion) * 1000
    );

    // Zero-pause synchronized cross-motion:
    // 1. Open 3D envelope (z-30) continues gliding smoothly downward while fading cleanly to 0%
    const stageFadeOutDelayMs = Math.round(handoffMs * 0.03);
    const stageFadeOutMs = Math.max(320, Math.round(handoffMs * 0.84));
    // 2. Pre-mounted RSVP sheet (z-20) begins rising upward immediately (0ms delay!) in lockstep with the 3D card
    const rsvpStartDelayMs = 0;
    const rsvpFadeInMs = Math.max(340, Math.round(handoffMs * 0.68));
    const rsvpRiseMs = Math.max(420, Math.round(handoffMs * 0.96));

    return (
      <div
        className="relative min-h-screen pt-[57px]"
        data-testid="envelope-reveal-root"
        data-phase={phase}
        style={{ backgroundColor: stageBgHex }}
      >
        {/* Fixed 3D Stage Box (z-30 above rising RSVP so descending open envelope visibly fades out in front!) */}
        {shouldKeep3DStageMounted && (
          <section
            aria-label="Escenario 3D del sobre de invitación"
            data-testid="envelope-3d-stage"
            className="cartaviva-handoff-stage fixed top-[57px] inset-x-0 bottom-0 z-30 overflow-hidden"
            style={{
              opacity: stageOpacity,
              transitionDelay: phase === 'handoff' ? `${stageFadeOutDelayMs}ms` : '0ms',
              transitionDuration: `${stageFadeOutMs}ms`,
              pointerEvents: phase === 'handoff' || phase === 'revealed' ? 'none' : 'auto',
            }}
          >
            {/* Dedicated isolated empty container for Three.js WebGL canvas */}
            <div
              ref={canvasMountRef}
              data-testid="envelope-webgl-mount"
              className="w-full h-full"
            />

            {/* Discreet Editorial Bottom Hint & Accessible Trigger */}
            {(phase === 'front-idle' || phase === 'back-sealed') && (
              <div className="pointer-events-none fixed inset-x-0 bottom-6 sm:bottom-8 z-30 flex flex-col items-center gap-3 px-4 text-center">
                <p
                  className={`text-[13.5px] tracking-[0.01em] transition-opacity duration-300 ${
                    darkBg ? 'text-stone-200/90' : 'text-stone-600'
                  }`}
                >
                  {phase === 'front-idle'
                    ? 'Haz clic en el sobre para voltearlo'
                    : config.showWaxSeal
                      ? 'Toca el sello de cera para romperlo y abrir la invitación'
                      : 'Haz clic en el sobre para abrir la invitación'}
                </p>

                <button
                  type="button"
                  onClick={phase === 'front-idle' ? handleFlip : handleBreakAndOpen}
                  className={`pointer-events-auto px-4 py-2 text-[12.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    darkBg
                      ? 'bg-stone-900/90 text-stone-100 border-stone-600/80 hover:bg-stone-800 focus-visible:outline-stone-200'
                      : 'bg-[#FAF9F6]/95 text-stone-800 border-stone-300/90 hover:bg-white hover:border-stone-400 focus-visible:outline-stone-900'
                  }`}
                >
                  {phase === 'front-idle'
                    ? 'Voltear sobre'
                    : config.showWaxSeal
                      ? 'Romper sello'
                      : 'Abrir sobre'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Graceful Fallback if WebGL Context Is Unavailable */}
        {webglFailed && phase !== 'revealed' && (
          <section className="fixed top-[57px] inset-x-0 bottom-0 z-20 flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md w-full bg-[#FAF9F6] border border-stone-300/90 p-10 shadow-sm">
              {phase === 'front-idle' ? (
                <>
                  {config.showRecipient && (
                    <div className="space-y-1.5 mb-8">
                      <p className="font-serif italic text-stone-600 text-lg">
                        {config.recipientSalutation}
                      </p>
                      <p className="font-serif text-3xl text-stone-900">{config.recipientName}</p>
                      <p className="text-[11px] tracking-[0.22em] uppercase text-stone-500 pt-1">
                        {config.recipientCourtesy}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleFlip}
                    className="px-5 py-2.5 text-sm font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 cursor-pointer"
                  >
                    Voltear sobre
                  </button>
                </>
              ) : (
                <>
                  <p className="font-serif text-2xl text-stone-900 mb-2">
                    {config.invitationTitle}
                  </p>
                  <p className="text-sm text-stone-600 mb-6">
                    Toca para romper el sello ({config.waxInitials}) y ver la invitación.
                  </p>
                  <button
                    type="button"
                    onClick={handleBreakAndOpen}
                    className="px-5 py-2.5 text-sm font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 cursor-pointer"
                  >
                    Abrir invitación
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        {/* Editorial HTML RSVP Form — rises upward & expands subtly in sync with the 3D card as the open envelope drops away */}
        {showRsvpMount && (
          <main
            data-testid="rsvp-reveal-container"
            className="cartaviva-rsvp-reveal relative z-20 w-full px-4 sm:px-6 py-10 sm:py-14 origin-top"
            style={{
              opacity: rsvpEntered ? 1 : 0,
              transform: rsvpEntered
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(0, 180px, 0) scale(0.91)',
              transitionDelay: `${rsvpStartDelayMs}ms, ${rsvpStartDelayMs}ms`,
              transitionDuration: `${rsvpFadeInMs}ms, ${rsvpRiseMs}ms`,
              pointerEvents: phase === 'revealed' ? 'auto' : 'none',
            }}
          >
            <div className="max-w-[760px] mx-auto">{children}</div>
          </main>
        )}
      </div>
    );
  }
);
