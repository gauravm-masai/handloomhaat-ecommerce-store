/** Five stars for a rating. The words come with it as the label, so the meaning never rests on the glyphs or their colour. */
export function Stars({ value, label, className }: { value: number; label: string; className?: string }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} className={className ?? "text-gold"}>
      <span aria-hidden="true" className="tracking-widest">
        {"★".repeat(filled)}
        {"☆".repeat(5 - filled)}
      </span>
    </span>
  );
}
