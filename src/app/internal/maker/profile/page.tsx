import { ProfileEditor } from "@/components/staff/artisans/ProfileEditor";
import { Note, PageHeading } from "@/components/staff/ui";
import { getOwnMakerId, getProfile } from "@/modules/artisans/profile";
import { requireStaff } from "@/modules/staff-auth/session";

/** Which maker is shown comes from the signed-in account, never from the address. */
export default async function MyProfilePage() {
  const actor = await requireStaff();
  // The layout shows "access denied"; nothing is read here for anyone else.
  if (!actor.permissions.has("artisan.own.edit")) return null;
  const makerId = await getOwnMakerId(actor.id);
  const profile = makerId ? await getProfile(actor.id, makerId) : null;
  if (!profile) {
    return (
      <>
        <PageHeading title="My profile" />
        <Note>Your login is not linked to a maker profile yet. Ask your Access Administrator to link it.</Note>
      </>
    );
  }
  return <ProfileEditor key={profile.id} profile={profile} title="My profile" signedInAs={actor.name} />;
}
