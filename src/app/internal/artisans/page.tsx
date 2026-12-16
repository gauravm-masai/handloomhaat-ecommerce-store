import { ArtisanDirectory } from "@/components/staff/artisans/ArtisanDirectory";
import { getMaker, listMakers } from "@/modules/artisans/service";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ArtisansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("artisan.profile.manage")) return null;
  const params = await searchParams;
  const [directory, selected] = await Promise.all([
    listMakers(actor.id, params),
    typeof params.maker === "string" ? getMaker(actor.id, params.maker) : null,
  ]);
  return <ArtisanDirectory directory={directory} selected={selected} />;
}
