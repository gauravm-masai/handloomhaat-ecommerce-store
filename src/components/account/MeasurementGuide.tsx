import { MEASUREMENT_FIELDS } from "@/modules/checkout/contracts";

// A schematic front view of a blouse. Each numbered line is where one measurement is taken;
// the numbers match the numbered fields in the form and the steps beside the picture.
// Colours come from the design tokens (stroke-*/fill-*), never hard-coded.
const MARKS: Record<string, { x1: number; y1: number; x2: number; y2: number; badge: [number, number]; dashed?: boolean }> = {
  bust: { x1: 66, y1: 112, x2: 174, y2: 112, badge: [58, 112] },
  underbust: { x1: 68, y1: 132, x2: 172, y2: 132, badge: [60, 132] },
  waist: { x1: 70, y1: 154, x2: 170, y2: 154, badge: [62, 154] },
  shoulder: { x1: 50, y1: 34, x2: 190, y2: 34, badge: [120, 20] },
  armhole: { x1: 64, y1: 48, x2: 64, y2: 92, badge: [78, 70] },
  sleeveLength: { x1: 196, y1: 46, x2: 222, y2: 92, badge: [232, 70] },
  upperArm: { x1: 190, y1: 68, x2: 210, y2: 80, badge: [182, 82] },
  frontNeckDepth: { x1: 120, y1: 30, x2: 120, y2: 46, badge: [132, 44] },
  backNeckDepth: { x1: 108, y1: 30, x2: 108, y2: 58, badge: [96, 56], dashed: true },
  blouseLength: { x1: 150, y1: 30, x2: 150, y2: 190, badge: [160, 176] },
};

/** The picture and the steps. `steps` are the how-to sentences, in the order of MEASUREMENT_FIELDS. */
export function MeasurementGuide({ title, intro, alt, tip, steps, labels }: { title: string; intro: string; alt: string; tip: string; steps: string[]; labels: string[] }) {
  return (
    <aside aria-labelledby="measure-guide" className="rounded-panel border-t-2 border-gold bg-parchment p-6">
      <h3 id="measure-guide" className="type-section text-peacock">
        {title}
      </h3>
      <p className="type-body mt-2">{intro}</p>
      <svg viewBox="0 0 250 210" role="img" aria-label={alt} className="mx-auto mt-4 w-full max-w-xs">
        <path d="M90 30 Q120 62 150 30 L190 42 L216 90 L192 102 L178 92 L168 190 L72 190 L62 92 L48 102 L24 90 L50 42 Z" className="fill-ivory stroke-tobacco" strokeWidth={1.5} strokeLinejoin="round" />
        {MEASUREMENT_FIELDS.map((f, i) => {
          const m = MARKS[f.key];
          if (!m) return null;
          return (
            <g key={f.key}>
              <line x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} className="stroke-madder" strokeWidth={2} strokeDasharray={m.dashed ? "4 3" : undefined} strokeLinecap="round" />
              <circle cx={m.badge[0]} cy={m.badge[1]} r={8} className="fill-peacock" />
              <text x={m.badge[0]} y={m.badge[1] + 3.5} textAnchor="middle" fontSize={10} className="fill-ivory" fontWeight={600}>
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <ol className="type-body mt-4 flex flex-col gap-2">
        {steps.map((step, i) => (
          <li key={labels[i]} className="grid grid-cols-[1.5rem_1fr] gap-2">
            <span aria-hidden className="type-label font-semibold text-peacock">
              {i + 1}.
            </span>
            <span>
              <strong>{labels[i]}.</strong> {step}
            </span>
          </li>
        ))}
      </ol>
      <p className="type-label mt-4 text-muted">{tip}</p>
    </aside>
  );
}
