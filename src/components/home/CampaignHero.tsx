"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sendCampaignEvent } from "@/components/shop/CampaignTrack";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { HeroSlideView } from "@/modules/storefront/hero";
import { btn, label as labelClass, line } from "./styles";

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

  // A campaign slide counts as seen each time it comes up while the hero is on screen and the tab is open.
  const shown = slides[index]?.campaignId ?? null;
  useEffect(() => {
    if (shown && visible && !tabHidden) sendCampaignEvent(shown, "VIEW");
  }, [shown, index, visible, tabHidden]);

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
      className="hero-weave relative bg-parchment"
    >
      <div className="grid lg:h-[clamp(31.25rem,39vw,34.375rem)]">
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
              onClickCapture={slide.campaignId ? (e) => (e.target as Element).closest("a[href]") && sendCampaignEvent(slide.campaignId!, "CLICK") : undefined}
              className={cn(
                "col-start-1 row-start-1 grid transition-opacity duration-[800ms] lg:grid-cols-[40%_60%]",
                active ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div className="flex flex-col items-start justify-center px-4 py-8 sm:px-6 lg:pb-[35px] lg:pl-[13.25%] lg:pr-[6%] lg:pt-0">
                <p className={cn(labelClass, active && "hero-rise")}>
                  {slide.label}
                </p>
                <Heading
                  className={cn(
                    "font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-peacock lg:text-[clamp(3.125rem,4.52vw,4.8125rem)]",
                    active && "hero-rise [animation-delay:150ms]",
                  )}
                >
                  {slide.headline}
                </Heading>
                <p className={cn("mb-[30px] mt-5 max-w-[33ch] text-base text-tobacco lg:text-[clamp(1rem,1.25vw,1.25rem)]", active && "hero-rise [animation-delay:300ms]")}>
                  {slide.body}
                </p>
                <div className={cn("flex flex-wrap items-center gap-4 lg:gap-[1.6vw]", active && "hero-rise [animation-delay:450ms]")}>
                  <Link href={slide.primary.href} className={btn}>
                    {slide.primary.label}
                  </Link>
                  {slide.secondary ? (
                    <Link href={slide.secondary.href} className={line}>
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
                {slide.look ? (
                  <Link
                    href={slide.look.href}
                    className="absolute bottom-[6%] right-[5%] inline-flex items-center gap-2.5 rounded-[2px] bg-ivory/90 px-[19px] py-[11px] text-[13px] text-peacock no-underline transition-colors hover:text-madder"
                  >
                    <Icon name="bag" width={18} height={18} />
                    {slide.look.label}
                  </Link>
                ) : null}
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
        <div className="flex items-center justify-center gap-3 px-4 py-4 sm:px-6 lg:absolute lg:bottom-[6%] lg:left-[5.3%] lg:justify-start lg:gap-[14px] lg:p-0">
          <button type="button" onClick={() => go(index - 1, true)} aria-label={labels.previous} className="grid size-6 place-items-center text-peacock hover:text-madder">
            <Icon name="prev" />
          </button>
          <div className="flex items-center gap-[14px]">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => go(i, true)}
                aria-label={labels.slide.replace("{n}", String(i + 1)).replace("{total}", String(slides.length))}
                aria-current={i === index}
                className="group flex h-[22px] w-[3.6vw] min-w-12 items-center"
              >
                <span className="block h-0.5 w-full overflow-hidden bg-peacock/30">
                  <span className="block h-full bg-peacock" style={{ width: `${fill(i)}%` }} />
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(index + 1, true)} aria-label={labels.next} className="grid size-6 place-items-center text-peacock hover:text-madder">
            <Icon name="next" />
          </button>
          {reduced ? null : (
            <button
              type="button"
              onClick={toggle}
              aria-label={stopped ? labels.play : labels.pause}
              className="grid size-6 place-items-center text-peacock hover:text-madder"
            >
              <Icon name={stopped ? "play" : "pause"} />
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
