import type { EffectivePermission } from "@/modules/access/policy";

/** Each effective permission with every role that grants it and the records it covers. */
export function AccessList({ access }: { access: EffectivePermission[] }) {
  if (!access.length) return <p className="type-label">No business access. The account and prior work are kept.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {access.map((p) => (
        <li key={p.code} className="rounded-control border border-parchment p-3">
          <p className="type-label font-semibold">{p.label}</p>
          {p.grantedBy.map((g) => (
            <p key={g.role} className="type-label text-muted">
              {g.role} · {g.scope}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}
