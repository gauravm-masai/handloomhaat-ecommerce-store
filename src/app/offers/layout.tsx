import type { ReactNode } from "react";
import { RewardsLayout } from "@/components/rewards/RewardsLayout";

export default function Layout({ children }: { children: ReactNode }) {
  return <RewardsLayout>{children}</RewardsLayout>;
}
