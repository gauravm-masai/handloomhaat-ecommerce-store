"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { loadProfileAction, saveProfileAction } from "@/modules/artisans/actions";
import { clashes, isChanged, PROFILE_LABELS, rebase, type ProfileDraft, type TextField } from "@/modules/artisans/profile-rules";
import type { Photo, Profile } from "@/modules/artisans/profile";
import { STATES } from "@/modules/checkout/contracts";
import { weaverHref } from "@/modules/content/links";
import { Alert, control, Note, PageHeading, Panel, Pill, textButton } from "../ui";
import { PortfolioPhotos } from "./PortfolioPhotos";

const PROBLEMS: Record<string, string> = {
  name: "Enter a name of up to 64 characters.",
  location: "Enter the town or village, up to 60 characters.",
  state: "Choose a state.",
  specialities: "Enter between 1 and 10 crafts or techniques, separated by commas.",
  story: "Enter the maker's story, up to 2,000 characters.",
  photos: "Every photo needs a description of up to 300 characters.",
  invalid: "The form could not be read. Reload the page and try again.",
  missing: "This maker profile no longer exists.",
  denied: "You no longer have permission to edit this profile. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};

const draftOf = (p: Profile): ProfileDraft => ({
  name: p.name,
  location: p.location,
  state: p.state,
  specialities: p.specialities,
  story: p.story,
  photos: p.photos.map(({ id, altText, caption }) => ({ id, altText, caption })),
  removed: [],
});

/** `signedInAs` is set on a maker's own page, so a login linked to a differently named profile is plain to see. */
export function ProfileEditor({ profile, title, back, signedInAs }: { profile: Profile; title: string; back?: string; signedInAs?: string }) {
  const [saved, setSaved] = useState(profile);
  const [draft, setDraft] = useState(() => draftOf(profile));
  const [latest, setLatest] = useState<Profile | null>(null);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const baseline = draftOf(saved);
  const dirty = isChanged(baseline, draft);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const adopt = (next: Profile, text: ProfileDraft = draftOf(next)) => {
    setSaved(next);
    setDraft(text);
    setLatest(null);
  };
  const edit = (change: Partial<ProfileDraft>) => {
    setDraft((d) => ({ ...d, ...change }));
    setNotice("");
    setProblem("");
  };
  const set = (field: TextField) => (e: { target: { value: string } }) => edit({ [field]: e.target.value });
  const error = (field: TextField) => (problem === field ? PROBLEMS[field] : undefined);

  // Nothing typed is touched: the newer record is shown beside it for the editor to choose.
  const showLatest = async () => {
    const result = await loadProfileAction(saved.id);
    if (result.ok) setLatest(result.profile);
    else setProblem(result.problem);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    setProblem("");
    setNotice("");
    start(async () => {
      try {
        const result = await saveProfileAction(saved.id, saved.version, draft);
        if (result.ok) {
          adopt(result.profile);
          setNotice("Profile saved. The public page shows it now.");
        } else if (result.problem === "conflict") await showLatest();
        else setProblem(result.problem);
      } catch {
        setProblem("server");
      }
    });
  };

  // An upload is saved at once, so it becomes part of what is saved and of the draft.
  const uploaded = (photo: Photo, version: number) => {
    setSaved((s) => ({ ...s, version, photos: [...s.photos, photo] }));
    setDraft((d) => ({ ...d, photos: [...d.photos, { id: photo.id, altText: photo.altText, caption: photo.caption }] }));
  };

  return (
    <>
      {back ? (
        <Link href={back} className={textButton}>
          ‹ All artisans
        </Link>
      ) : null}
      <PageHeading
        title={title}
        action={
          <Link href={weaverHref(saved.slug)} target="_blank" className={textButton}>
            Public preview (new tab)
          </Link>
        }
      />
      <p className="type-label mb-4 text-muted">
        {saved.name} · {saved.code}. Changes appear on the public page as soon as you save; there is no approval step.
      </p>
      {signedInAs ? (
        <div className="mb-4">
          <Note>
            {signedInAs.trim().toLowerCase() === saved.name.trim().toLowerCase()
              ? `You are signed in as ${signedInAs}, linked to this profile.`
              : `You are signed in as ${signedInAs}, and this login is linked to the public profile of ${saved.name} (${saved.code}). Saving changes ${saved.name}'s page in the store. If that is not the maker you expected, do not save: ask your Access Administrator to check the link.`}
          </Note>
        </div>
      ) : null}
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>

      {latest ? (
        <div className="mb-4 flex flex-col gap-3">
          <Alert>Someone else saved this profile while you were editing. Nothing of yours was saved, and what you typed is still below.</Alert>
          {clashes(baseline, draft, draftOf(latest)).map((field) => (
            <Note key={field}>
              <strong>{PROFILE_LABELS[field]}</strong> is now: {draftOf(latest)[field]}
            </Note>
          ))}
          <div className="flex flex-wrap gap-3">
            <Button variant="accent" onClick={() => adopt(latest, rebase(baseline, draft, draftOf(latest)))}>
              Keep my changes
            </Button>
            <Button variant="secondary" onClick={() => adopt(latest)}>
              Use the saved version
            </Button>
          </div>
          <p className="type-label text-muted">Keep my changes brings in the rest of the newer record. Check it, then save.</p>
        </div>
      ) : null}

      <form onSubmit={save} noValidate className="flex max-w-4xl flex-col gap-6">
        <Panel>
          <div className="flex flex-col gap-4 p-5">
            <h2 className="type-section text-peacock">Profile</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={PROFILE_LABELS.name} value={draft.name} maxLength={64} autoComplete="off" onChange={set("name")} error={error("name")} />
              <Field label={PROFILE_LABELS.location} value={draft.location} maxLength={60} autoComplete="off" onChange={set("location")} error={error("location")} />
              <label className="type-label flex flex-col gap-2 font-medium">
                {PROFILE_LABELS.state}
                <select value={draft.state} onChange={set("state")} aria-invalid={problem === "state" || undefined} className={cn(control, "font-normal")}>
                  {STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <Field label={PROFILE_LABELS.specialities} help="Separate with commas." value={draft.specialities} maxLength={600} autoComplete="off" onChange={set("specialities")} error={error("specialities")} />
            </div>
            <label className="type-label flex flex-col gap-2 font-medium">
              {PROFILE_LABELS.story}
              <textarea rows={6} maxLength={2000} value={draft.story} onChange={set("story")} aria-invalid={problem === "story" || undefined} className={cn(control, "py-2 font-normal")} />
            </label>
            {problem === "story" ? <Alert>{PROBLEMS.story}</Alert> : null}
          </div>
        </Panel>

        <Panel>
          <div className="flex flex-col gap-4 p-5">
            <h2 className="type-section text-peacock">Portfolio</h2>
            <PortfolioPhotos
              weaverId={saved.id}
              version={saved.version}
              saved={saved.photos}
              photos={draft.photos}
              disabled={pending || latest !== null}
              onChange={(photos) => edit({ photos })}
              onRemove={(id) => edit({ photos: draft.photos.filter((p) => p.id !== id), removed: [...draft.removed, id] })}
              onUploaded={uploaded}
              onConflict={showLatest}
              onBusy={setUploading}
            />
          </div>
        </Panel>

        {problem && PROBLEMS[problem] && !["name", "location", "specialities", "story"].includes(problem) ? <Alert>{PROBLEMS[problem]}</Alert> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="accent" pending={pending} pendingLabel="Saving…" disabled={!dirty || uploading || latest !== null}>
            Save changes
          </Button>
          {dirty ? (
            <>
              <Button variant="secondary" disabled={pending} onClick={() => adopt(saved)}>
                Discard changes
              </Button>
              <p className="type-label text-muted">You have unsaved changes.</p>
            </>
          ) : null}
        </div>
      </form>

      <section className="mt-8 max-w-4xl">
        <h2 className="type-section text-peacock">Linked products</h2>
        {saved.products.length === 0 ? <p className="type-body text-muted">No products are linked yet.</p> : null}
        <ul className="mt-3 flex flex-col gap-2">
          {saved.products.map((p) => (
            <li key={p.id} className="type-label flex flex-wrap items-center gap-3">
              <span className="font-semibold">{p.name}</span>
              <span className="text-muted">{p.code}</span>
              <Pill tone={p.published ? "plain" : "off"}>{p.published ? "Published" : "Not published"}</Pill>
              {p.onStore ? (
                <Link href={`/products/${p.slug}`} target="_blank" className={textButton} aria-label={`View ${p.name} in the store (new tab)`}>
                  View
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
