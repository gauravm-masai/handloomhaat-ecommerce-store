"use client";

import { RewardsError } from "@/components/rewards/RouteStates";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <RewardsError reset={reset} />;
}
