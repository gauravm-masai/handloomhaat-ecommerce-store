import { notFound } from "next/navigation";
import { ProfileEditor } from "@/components/staff/artisans/ProfileEditor";
import { getProfile } from "@/modules/artisans/profile";
import { requireStaff } from "@/modules/staff-auth/session";

export default async function ArtisanProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("artisan.profile.manage")) return null;
  const profile = await getProfile(actor.id, (await params).id);
  if (!profile) notFound();
  return <ProfileEditor key={profile.id} profile={profile} title="Edit profile" back="/internal/artisans" />;
}
