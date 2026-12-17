/**
 * The woven diamond pattern from the FAQ and Terms wireframes, fading in from both edges of a
 * header band. Decorative only: hidden from assistive technology and ignored by the pointer.
 * Put it inside a parent that is `relative overflow-hidden`. Colours come from the brand tokens.
 */
function Edge({ id, mirrored }: { id: string; mirrored?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none print:hidden absolute top-0 h-full w-[17%] opacity-60 [mask-image:linear-gradient(90deg,black,transparent)] ${mirrored ? "right-0 -scale-x-100" : "left-0"}`}
    >
      <defs>
        <pattern id={id} width="72" height="72" patternUnits="userSpaceOnUse">
          <path d="M0 36 36 0 72 36 36 72Z" className="fill-none stroke-gold" />
          <path d="M36 10 44 28 62 36 44 44 36 62 28 44 10 36 28 28Z" className="fill-gold" />
          <path d="M36 24 48 36 36 48 24 36Z" className="fill-ivory" />
          <path d="M36 30 42 36 36 42 30 36Z" className="fill-peacock" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export function WovenEdges() {
  return (
    <>
      <Edge id="woven-edge-left" />
      <Edge id="woven-edge-right" mirrored />
    </>
  );
}
