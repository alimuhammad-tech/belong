'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react';

export interface HeroSlide {
  id: string;
  eyebrow: string;
  headline: string;
  subcopy: string;
  ctaLabel: string;
  ctaHref: string;
  desktopImageSrc: string;
  mobileImageSrc: string;
  imageAlt: string;
  needsScrim?: boolean;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'single-bag',
    eyebrow: 'The First Collection',
    headline: 'Carry What Matters.',
    subcopy: 'Functional bags for everyday life.',
    ctaLabel: 'Explore Collection',
    ctaHref: '/products',
    desktopImageSrc: '/images/editorial/hero-slide-1.jpg',
    mobileImageSrc: '/images/bags/synthetic-entry-tote-01.jpg',
    imageAlt: 'BELONG Everyday Backpack in ballistic black nylon on a warm stone pedestal',
  },
  {
    id: 'three-bags',
    eyebrow: 'Entry & Core Lines',
    headline: 'Three Balanced Forms.',
    subcopy: 'Clean geometry and durable hardware across Entry and Core.',
    ctaLabel: 'Explore Collection',
    ctaHref: '/products',
    desktopImageSrc: '/images/editorial/hero-slide-2.jpg',
    mobileImageSrc: '/images/editorial/hero-trio-mobile.jpg',
    imageAlt: 'Three BELONG backpacks including the olive-green Nomad pack on travertine plinths',
  },
  {
    id: 'cinematic-lifestyle',
    eyebrow: 'Everyday Movement',
    headline: 'Built For Motion.',
    subcopy: 'Crafted for work, travel, and city movement.',
    ctaLabel: 'Explore Collection',
    ctaHref: '/products',
    desktopImageSrc: '/images/editorial/lifestyle-feature.jpg',
    mobileImageSrc: '/images/editorial/lifestyle-feature.jpg',
    imageAlt: 'BELONG matte black flap backpack in golden-hour architectural sunlight',
    needsScrim: true,
  },
];

const AUTO_ADVANCE_MS = 5000;
const SWIPE_THRESHOLD_PX = 40;

export function HeroCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [interactionTick, setInteractionTick] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const pointerStartX = useRef<number | null>(null);
  const pointerStartY = useRef<number | null>(null);

  const slideCount = HERO_SLIDES.length;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setIsReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);
    return () => mq.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    onVisibilityChange();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (isReducedMotion || !isPageVisible) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isReducedMotion, isPageVisible, slideCount, interactionTick]);

  const goToSlide = useCallback(
    (index: number) => {
      setActiveIndex(((index % slideCount) + slideCount) % slideCount);
      setInteractionTick((t) => t + 1);
    },
    [slideCount],
  );

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % slideCount);
    setInteractionTick((t) => t + 1);
  }, [slideCount]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);
    setInteractionTick((t) => t + 1);
  }, [slideCount]);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const touch = e.changedTouches[0];
    if (!touch || touchStartX.current === null || touchStartY.current === null) {
      return;
    }
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
      return;
    }
    if (dx < 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    pointerStartX.current = e.clientX;
    pointerStartY.current = e.clientY;
  };

  const handlePointerUp = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    if (pointerStartX.current === null || pointerStartY.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    const dy = e.clientY - pointerStartY.current;
    pointerStartX.current = null;
    pointerStartY.current = null;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
      return;
    }
    if (dx < 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const activeSlide = HERO_SLIDES[activeIndex] ?? HERO_SLIDES[0]!;
  const nextIndex = (activeIndex + 1) % slideCount;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured BELONG hero showcase"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStartX.current = null;
        pointerStartY.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
        }
      }}
      className="relative aspect-[4/5] w-full min-h-[420px] max-h-[680px] touch-pan-y select-none overflow-hidden bg-[#141414] text-[#f5f0e6] sm:aspect-[16/9] sm:min-h-[440px]"
    >
      {/* Full-bleed Mokobara-inspired Art-Directed Slides (Mobile 4:5 + Desktop 16:9) */}
      {HERO_SLIDES.map((slide, idx) => {
        const isActive = idx === activeIndex;
        const shouldEagerLoad = idx === 0 || idx === activeIndex || idx === nextIndex;
        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
              isActive ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0'
            }`}
          >
            {/* Mobile Portrait/Balanced Image */}
            <Image
              src={slide.mobileImageSrc}
              alt={slide.imageAlt}
              fill
              priority={idx === 0}
              loading={shouldEagerLoad ? 'eager' : 'lazy'}
              sizes="100vw"
              className="object-cover object-center sm:hidden"
            />
            {/* Desktop Landscape Image */}
            <Image
              src={slide.desktopImageSrc}
              alt={slide.imageAlt}
              fill
              priority={idx === 0}
              loading={shouldEagerLoad ? 'eager' : 'lazy'}
              sizes="100vw"
              className="hidden object-cover object-right sm:block"
            />

            {/* Subtle Mobile Bottom Gradient & Desktop Left Scrim */}
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,11,0.06)_0%,rgba(11,11,11,0)_45%,rgba(11,11,11,0.62)_100%)] sm:hidden" />
            {slide.needsScrim ? (
              <div className="hidden sm:block sm:absolute sm:inset-0 sm:bg-[linear-gradient(90deg,rgba(243,237,227,0.92)_0%,rgba(243,237,227,0.72)_46%,rgba(243,237,227,0.08)_78%,rgba(243,237,227,0)_100%)]" />
            ) : null}
          </div>
        );
      })}

      {/* Desktop Left Editorial Overlay (Cleanly hidden/minimized on mobile to match Mokobara hero) */}
      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-end px-4 pb-12 sm:justify-center sm:px-8 sm:pb-0">
        <div
          key={activeSlide.id}
          className="reveal-fade-up max-w-sm text-[#f5f0e6] sm:max-w-md sm:text-[#111111] lg:max-w-xl"
        >
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#f5f0e6]/85 sm:text-xs sm:text-[#3d3832]">
            {activeSlide.eyebrow}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold uppercase leading-[1.02] tracking-tight sm:mt-3 sm:text-5xl lg:text-[3.5rem]">
            {activeSlide.headline}
          </h1>
          <p className="mt-1.5 hidden text-sm leading-relaxed text-[#3d3832] sm:mt-3 sm:block sm:text-base">
            {activeSlide.subcopy}
          </p>
          <div className="mt-3 sm:mt-6">
            <Link
              href={activeSlide.ctaHref}
              className="inline-flex items-center gap-2 rounded-full border border-[#f5f0e6]/80 bg-[#0b0b0b]/70 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#f5f0e6] backdrop-blur-sm transition hover:bg-[#f5f0e6] hover:text-[#111111] sm:rounded-md sm:border-[#111111] sm:bg-[#111111] sm:px-6 sm:py-3.5 sm:text-xs sm:tracking-[0.18em] sm:hover:bg-transparent sm:hover:text-[#111111]"
            >
              {activeSlide.ctaLabel} <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Mokobara-style Centered Horizontal Bar Indicators */}
      <div
        className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 sm:bottom-6"
        role="group"
        aria-label="Slide pagination"
      >
        {HERO_SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => goToSlide(idx)}
              aria-label={`Go to slide ${idx + 1}: ${slide.eyebrow}`}
              aria-current={isActive ? 'true' : undefined}
              className={`h-1 rounded-full transition-all duration-300 ${
                isActive
                  ? 'w-7 bg-[#f5f0e6] sm:w-9'
                  : 'w-4 bg-[#f5f0e6]/45 hover:bg-[#f5f0e6]/80 sm:w-5'
              }`}
            />
          );
        })}
      </div>

      {/* Manual Prev/Next Controls */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous slide"
        className="absolute left-3 top-1/2 z-20 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#f5f0e6]/30 bg-[#0b0b0b]/45 text-xs text-[#f5f0e6] backdrop-blur-sm transition hover:bg-[#0b0b0b]/80 sm:left-5 sm:h-10 sm:w-10 sm:text-sm"
      >
        ←
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Next slide"
        className="absolute right-3 top-1/2 z-20 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#f5f0e6]/30 bg-[#0b0b0b]/45 text-xs text-[#f5f0e6] backdrop-blur-sm transition hover:bg-[#0b0b0b]/80 sm:right-5 sm:h-10 sm:w-10 sm:text-sm"
      >
        →
      </button>
    </section>
  );
}
