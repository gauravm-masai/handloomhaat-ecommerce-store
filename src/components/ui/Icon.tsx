import type { SVGProps } from "react";

/** Plain outline icons for utility controls. Always paired with a text or aria label by the caller. */
const PATHS = {
  camera: "M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.3-2h6l1.3 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5ZM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
  search: "M17 10.25a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 1 1 13.5 0ZM15.05 15.05 21 21",
  account: "M16 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 20.5c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5",
  wishlist: "M12 20.5C9 18 2.75 13.8 2.75 9a5 5 0 0 1 9.25-2.6A5 5 0 0 1 21.25 9C21.25 13.8 15 18 12 20.5Z",
  bag: "M5 8h14l1.2 11a1.75 1.75 0 0 1-1.75 2H5.55a1.75 1.75 0 0 1-1.75-2ZM8.5 10V6.5a3.5 3.5 0 0 1 7 0V10",
  sparkle: "M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM18.5 2v6M15.5 5h6",
  chevron: "M5.5 9 12 15.5 18.5 9",
  prev: "M14.75 5.5 8.25 12l6.5 6.5",
  next: "M9.25 5.5 15.75 12l-6.5 6.5",
  play: "M7 4.5v15L19.5 12Z",
  pause: "M8.25 5v14M15.75 5v14",
  up: "m6 15 6-6 6 6",
  staff: "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 3q7 4 0 8M17 14q5 1 5 7",
  agent: "M3 8h18v12H3zM12 8V3M10 3h4M8 13v2M16 13v2M1 12v4M23 12v4",
  box: "M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7ZM3.5 7l8.5 4.5L20.5 7M12 11.5v10",
  grid: "M3.5 3.5h7v7h-7ZM13.5 3.5h7v7h-7ZM3.5 13.5h7v7h-7ZM13.5 13.5h7v7h-7Z",
  layers: "M12 3 2.5 8l9.5 5 9.5-5ZM2.5 12.5l9.5 5 9.5-5M2.5 16.5l9.5 5 9.5-5",
  tag: "M3 3h8l10 10-8 8L3 11ZM8.5 7.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z",
  shield: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6z",
  close: "M6 6l12 12M18 6 6 18",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
