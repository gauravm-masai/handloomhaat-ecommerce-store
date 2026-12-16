import { JobQueue } from "@/components/staff/artisans/JobQueue";
import { Note, PageHeading } from "@/components/staff/ui";
import { listJobs } from "@/modules/artisans/jobs";
import { getStrings } from "@/modules/content/strings";
import { requireStaff } from "@/modules/staff-auth/session";

/** Whose work is shown comes from the signed-in account, never from the address. */
export default async function MyWorkPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  if (!actor.permissions.has("production.assigned.update")) return null;
  const [queue, strings] = await Promise.all([listJobs(actor.id, "own", await searchParams), getStrings()]);
  if (!queue.linked) {
    return (
      <>
        <PageHeading title="My work" />
        <Note>Your login is not linked to a maker profile yet. Ask your Access Administrator to link it.</Note>
      </>
    );
  }
  return <JobQueue queue={queue} scope="own" actorName={actor.name} labels={strings.group("checkout.m")} />;
}
