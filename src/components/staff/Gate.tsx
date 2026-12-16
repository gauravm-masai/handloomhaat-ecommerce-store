import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { StaffLogo } from "@/components/ui/Logo";

/** The staff entry screen: the brand wall beside one short task. */
export function Gate({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[43%_1fr]">
      <div className="relative flex flex-col items-center justify-center gap-4 bg-sage px-6 py-10">
        <StaffLogo className="h-auto w-64 lg:w-96" />
        <p className="font-serif text-sm uppercase tracking-widest text-madder">Staff portal</p>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-10 hidden border-y-2 border-gold py-2 lg:block">
          <div className="staff-weave h-16" />
        </div>
      </div>
      <main id="main" className="flex items-center justify-center px-4 py-10">
        <div className="flex w-full max-w-105 flex-col gap-5">
          <Icon name="shield" width="40" height="40" className="text-peacock" />
          <h1 className="type-page-title text-peacock">{title}</h1>
          <p className="type-body text-muted">{intro}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
