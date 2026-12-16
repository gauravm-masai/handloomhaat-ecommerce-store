import { JobQueue } from "@/components/staff/artisans/JobQueue";
import { listJobs } from "@/modules/artisans/jobs";
import { getStrings } from "@/modules/content/strings";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ProductionJobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  // The layout shows "access denied" to others; nothing is read here without the permission.
  if (!actor.permissions.has("production.update")) return null;
  const [queue, strings] = await Promise.all([listJobs(actor.id, "all", await searchParams), getStrings()]);
  // The same measurement names the shopper filled in.
  return <JobQueue queue={queue} scope="all" actorName={actor.name} labels={strings.group("checkout.m")} />;
}
