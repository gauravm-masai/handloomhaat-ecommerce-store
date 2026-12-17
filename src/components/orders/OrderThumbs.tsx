import Image from "next/image";

/** Up to three small pictures of what an order holds. Decorative: the order's words say the same. */
export function OrderThumbs({ thumbs, more = 0 }: { thumbs: { url: string; name: string }[]; more?: number }) {
  if (thumbs.length === 0) return <div aria-hidden className="size-16 shrink-0 rounded-control bg-sage" />;
  return (
    <div aria-hidden className="flex shrink-0 -space-x-3">
      {thumbs.map((t, i) => (
        <div key={`${t.url}-${i}`} className="relative h-20 w-16 overflow-hidden rounded-control border-2 border-ivory bg-sage">
          <Image src={t.url} alt="" fill sizes="4rem" className="object-cover" />
        </div>
      ))}
      {more > 0 ? <span className="type-label relative grid h-20 w-16 place-items-center rounded-control border-2 border-ivory bg-parchment text-peacock">+{more}</span> : null}
    </div>
  );
}
