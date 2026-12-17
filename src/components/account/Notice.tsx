import type { Strings } from "@/modules/content/strings";

/** A confirmation that arrived with a redirect. Only words from the list are accepted from the address bar. */
export function Notice({ s, code, allowed }: { s: Strings; code: string | undefined; allowed: readonly string[] }) {
  if (!code || !allowed.includes(code)) return null;
  const warn = code.endsWith("-in-bag") || code.endsWith("-missing");
  return (
    <p role="status" className={`type-body mb-5 rounded-control border p-3 ${warn ? "border-error text-error" : "border-peacock bg-sage text-peacock"}`}>
      {s.text(`acct.notice.${code}`)}
    </p>
  );
}
