/**
 * A woven-border and eight-petal medallion, drawn inline so a failed picture service
 * can never break an error page. Purely decorative: hidden from screen readers.
 */
export function TextileMotif({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 450" aria-hidden="true" focusable="false" className={className}>
      <rect width="360" height="450" className="fill-parchment" />
      <path d="M0 48H360M0 402H360" className="stroke-gold" strokeWidth="3" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((i) =>
        [8, 410].map((y) => (
          <g key={`${i}-${y}`} transform={`translate(${i * 36} ${y})`}>
            <path d="M0 16 18 0 36 16 18 32Z" className="fill-madder" />
            <path d="M8 16 18 7 28 16 18 25Z" className="fill-ivory" />
          </g>
        )),
      )}
      <g transform="translate(180 225)">
        {Array.from({ length: 8 }, (_, j) => (
          <g key={j} transform={`rotate(${45 * j})`}>
            <path d="M0 -137 32 -80 0 -33 -32 -80Z" className={j % 2 ? "fill-madder" : "fill-peacock"} />
            <path d="M0 -116 18 -80 0 -53 -18 -80Z" className="fill-ivory" />
            <path d="M0 -97 8 -80 0 -64 -8 -80Z" className="fill-tobacco" />
          </g>
        ))}
        <circle r="26" className="fill-madder" />
        <circle r="15" className="fill-ivory" />
      </g>
    </svg>
  );
}
