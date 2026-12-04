import React, { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

const SPLASH_IMAGE_SRC = '/assets/aistudio/WhatsApp_Image_2026-11-21_at_16.18.00_691c1214.jpeg';

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  durationMs = 2000,
}) => {
  const [isExiting, setIsExiting] = useState(false);
  const [imgError, setImgError] = useState(false);
  const completedRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerExit = () => {
    if (completedRef.current) return;
    setIsExiting((prev) => {
      if (prev) return prev;
      exitTimerRef.current = setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 450);
      return true;
    });
  };

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReducedMotion ? 700 : durationMs;
    const holdTimer = setTimeout(triggerExit, holdMs);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(holdTimer);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [durationMs]);

  return (
    <div
      role="status"
      aria-label="A iniciar a Luci — Luciano Tecnologia"
      onClick={triggerExit}
      className={`fixed inset-0 z-50 bg-black flex flex-col items-center justify-between py-10 px-6 select-none transition-all duration-[450ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting
          ? 'opacity-0 scale-[1.02] pointer-events-none'
          : 'opacity-100 scale-100 cursor-pointer'
      }`}
    >
      <div className="flex-1 flex items-center justify-center w-full min-h-0 animate-splash-reveal">
        {!imgError ? (
          <img
            src={SPLASH_IMAGE_SRC}
            alt="Luci"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="max-h-[74vh] w-auto max-w-full object-contain pointer-events-none"
          />
        ) : (
          <div className="flex flex-col items-center gap-4">
            <svg
              viewBox="0 0 64 64"
              className="w-20 h-20 text-[#B4FF39]"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="2.5" />
              <circle cx="32" cy="32" r="7" fill="currentColor" />
            </svg>
            <span className="text-3xl font-bold tracking-tight text-[#E8ECEF]">
              Luci
            </span>
          </div>
        )}
      </div>

      <p className="pt-2 text-sm sm:text-base font-medium tracking-[0.2em] text-[#E8ECEF]/85 text-center animate-splash-reveal">
        Luciano <span className="text-[#B4FF39]">Tecnologia</span>
      </p>
    </div>
  );
};
