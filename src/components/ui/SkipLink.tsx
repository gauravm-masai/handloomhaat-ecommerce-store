/** First focusable element on every page. Visible only when focused. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="type-body absolute left-4 top-0 z-50 -translate-y-full rounded-control bg-peacock px-4 py-2 font-semibold text-ivory focus:translate-y-4 focus-visible:outline-ivory"
    >
      Skip to main content
    </a>
  );
}
