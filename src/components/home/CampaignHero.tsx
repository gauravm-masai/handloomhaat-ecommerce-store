"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { HeroSlideView } from "@/modules/storefront/hero";

export type HeroLabels = {
  region: string;
  previous: string;
  next: string;
  pause: string;
  play: string;
  /** Contains {n} and {total} */
  slide: string;
};

const REDUCED = "(prefers-reduced-motion: reduce)";
function watchReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// Timing is behaviour, not content: the approved design shows each slide for 8 seconds.
const SLIDE_MS = 8000;
const TICK_MS = 100;

/**
 * The campaign hero. Autoplay runs one cycle and stops on the last slide. It
 * pauses while hovered, focused, offscreen, in a hidden tab, and never starts
 * with reduced motion. Choosing a slide stops it until Play is pressed.
 */
export function CampaignHero({
  slides,
  labels,
  visitCookie,
}: {
  slides: HeroSlideView[];
  labels: HeroLabels;
  /** Name of the cookie that marks a returning visitor, so the next visit opens on a different slide. */
  visitCookie: string;
}) {
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [stopped, setStopped] = useState(false);
  // True on the server, so nothing moves until the browser says motion is welcome.
  const reduced = useSyncExternalStore(watchReducedMotion, () => window.matchMedia(REDUCED).matches, () => true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);
  const root = useRef<HTMLElement>(null);
  const last = slides.length - 1;

  useEffect(() => {
    document.cookie = `${visitCookie}=1; path=/; max-age=31536000; samesite=lax`;
  }, [visitCookie]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(el);
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const running = slides.length > 1 && !reduced && !stopped && !hovered && !focused && visible && !tabHidden;

  const go = useCallback(
    (to: number, manual: boolean) => {
      setIndex((to + slides.length) % slides.length);
      setElapsed(0);
      if (manual) setStopped(true);
    },
    [slides.length],
  );

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setElapsed((e) => {
        const next = e + TICK_MS;
        if (next < SLIDE_MS) return next;
        if (index === last) {
          setStopped(true); // one cycle, then rest on the last slide
          return SLIDE_MS;
        }
        setIndex(index + 1);
        return 0;
      });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running, index, last]);

  const toggle = () => {
    if (stopped) {
      if (elapsed >= SLIDE_MS) go(0, false);
      setStopped(false);
    } else {
      setStopped(true);
    }
  };

  if (slides.length === 0) return null;
  const fill = (i: number) => (i < index ? 100 : i === index ? Math.max(4, (elapsed / SLIDE_MS) * 100) : 0);

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label={labels.region}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      className="relative bg-parchment"
    >
      <div className="grid lg:h-[34rem]">
        {slides.map((slide, i) => {
          const active = i === index;
          const Heading = active ? "h1" : "div";
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={labels.slide.replace("{n}", String(i + 1)).replace("{total}", String(slides.length))}
              aria-hidden={!active}
              inert={!active}
              className={cn(
                "col-start-1 row-start-1 grid transition-opacity duration-[800ms] lg:grid-cols-[2fr_3fr]",
                active ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div className="flex flex-col justify-center gap-4 px-4 py-8 sm:px-6 lg:px-8 lg:py-12 lg:pl-[max(2rem,calc((100vw-90rem)/2+2rem))]">
                <p className={cn("type-label font-semibold uppercase tracking-widest text-madder", active && "hero-rise")}>
                  {slide.label}
                </p>
                <Heading
                  className={cn("type-campaign max-w-[20ch] text-peacock", active && "hero-rise [animation-delay:150ms]")}
                >
                  {slide.headline}
                </Heading>
                <p className={cn("type-body measure text-ink", active && "hero-rise [animation-delay:300ms]")}>
                  {slide.body}
                </p>
                <div className={cn("mt-2 flex flex-wrap items-center gap-4", active && "hero-rise [animation-delay:450ms]")}>
                  <Link href={slide.primary.href} className={buttonClasses("primary", "no-underline")}>
                    {slide.primary.label}
                  </Link>
                  {slide.secondary ? (
                    <Link href={slide.secondary.href} className="type-body font-semibold text-peacock underline underline-offset-4">
                      {slide.secondary.label}
                    </Link>
                  ) : null}
                </div>
              </div>
              <div className="relative aspect-[3/2] overflow-hidden lg:aspect-auto">
                <Image
                  src={slide.image.url}
                  alt={slide.image.alt}
                  fill
                  priority={i === 0}
                  fetchPriority={i === 0 ? "high" : undefined}
                  sizes="(min-width: 1024px) 60vw, 100vw"
                  className={cn("object-cover", active && running && "hero-zoom")}
                  style={{ objectPosition: `${slide.image.focalX}% ${slide.image.focalY}%` }}
                />
                {slide.image.credit ? (
                  <p className="type-label absolute bottom-2 left-2 rounded-control bg-ivory px-2 py-1 text-ink">
                    {slide.image.credit}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {slides.length > 1 ? (
        <div className="flex items-center justify-center gap-3 px-4 py-4 sm:px-6 lg:absolute lg:bottom-4 lg:left-8 lg:justify-start lg:p-0 lg:pl-[max(2rem,calc((100vw-90rem)/2+2rem))]">
          <button type="button" onClick={() => go(index - 1, true)} aria-label={labels.previous} className="grid size-11 place-items-center rounded-control text-peacock hover:bg-sage">
            <Icon name="prev" />
          </button>
          <div className="flex items-center gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => go(i, true)}
                aria-label={labels.slide.replace("{n}", String(i + 1)).replace("{total}", String(slides.length))}
                aria-current={i === index}
                className="group flex h-11 w-12 items-center"
              >
                <span className="block h-1 w-full overflow-hidden rounded-control bg-ivory">
                  <span className="block h-full bg-peacock" style={{ width: `${fill(i)}%` }} />
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(index + 1, true)} aria-label={labels.next} className="grid size-11 place-items-center rounded-control text-peacock hover:bg-sage">
            <Icon name="next" />
          </button>
          {reduced ? null : (
            <button
              type="button"
              onClick={toggle}
              aria-label={stopped ? labels.play : labels.pause}
              className="grid size-11 place-items-center rounded-control text-peacock hover:bg-sage"
            >
              <Icon name={stopped ? "play" : "pause"} />
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
