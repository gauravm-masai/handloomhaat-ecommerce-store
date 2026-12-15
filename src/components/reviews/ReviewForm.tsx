"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { makeTranslate } from "@/lib/translate";
import { MAX_REVIEW_CHARS, MAX_REVIEW_PHOTOS, MAX_REVIEW_PHOTO_BYTES } from "@/modules/reviews/rules";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Writes one review for one delivered order line. What was typed and the photos chosen stay on screen
 * if the upload or the save fails, so nothing has to be written twice. The server decides whether the
 * line is the shopper's, delivered and not yet reviewed; this form only asks.
 */
export function ReviewForm({ orderItemId, productName, slug, copy }: { orderItemId: string; productName: string; slug: string; copy: Record<string, string> }) {
  const t = useMemo(() => makeTranslate(copy), [copy]);
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState("");
  const [working, setWorking] = useState(false);

  function choose(list: FileList | null) {
    const picked = Array.from(list ?? []);
    const next: Record<string, string> = { ...errors };
    delete next.photos;
    if (picked.length > MAX_REVIEW_PHOTOS) next.photos = "many";
    else if (picked.some((f) => !TYPES.includes(f.type))) next.photos = "type";
    else if (picked.some((f) => f.size > MAX_REVIEW_PHOTO_BYTES)) next.photos = "size";
    setErrors(next);
    if (next.photos) {
      if (fileInput.current) fileInput.current.value = "";
      setFiles([]);
    } else setFiles(picked);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (working) return;
    const next: Record<string, string> = {};
    if (rating < 1) next.rating = "rating";
    if (!body.trim()) next.body = "body";
    if (errors.photos) next.photos = errors.photos;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setBanner(t("err.summary"));
      return;
    }
    setBanner("");
    setWorking(true);
    try {
      const form = new FormData();
      form.set("orderItemId", orderItemId);
      form.set("rating", String(rating));
      form.set("body", body);
      for (const f of files) form.append("photos", f);
      const response = await fetch("/api/reviews", { method: "POST", body: form });
      const result = (await response.json().catch(() => ({ kind: "error" }))) as { kind: string; errors?: Record<string, string>; slug?: string };
      if (result.kind === "created" || result.kind === "existing") {
        router.push(`/products/${result.slug ?? slug}/reviews?thanks=1`);
        router.refresh();
        return;
      }
      if (result.kind === "signin") router.push(`/login?next=${encodeURIComponent(`/reviews/write?item=${orderItemId}`)}`);
      else if (result.kind === "invalid") setErrors(result.errors ?? {});
      else if (result.kind === "upload_failed") setBanner(t("err.upload"));
      else if (result.kind === "not_allowed") setBanner(t("err.notAllowed"));
      else setBanner(t("err.error"));
    } catch {
      setBanner(t("err.error"));
    } finally {
      setWorking(false);
    }
  }

  const error = (key: string) => (errors[key] ? t(`err.${key}.${errors[key]}`) : "");
  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6">
      <div role="alert" className="type-body rounded-panel border-2 border-error p-3 font-medium text-error empty:hidden">
        {banner}
      </div>
      <fieldset>
        <legend className="type-body font-semibold">{t("rating.label", { name: productName })}</legend>
        <div className="mt-2 flex gap-1" role="radiogroup" aria-describedby={errors.rating ? "rating-error" : undefined}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={t("rating.option", { n })}
              onClick={() => setRating(n)}
              className="grid size-11 place-items-center rounded-control text-3xl text-gold focus-visible:outline-2"
            >
              <span aria-hidden="true">{n <= rating ? "★" : "☆"}</span>
            </button>
          ))}
        </div>
        <p id="rating-error" className="type-label mt-1 font-medium text-error empty:hidden">
          {error("rating")}
        </p>
      </fieldset>

      <div className="flex flex-col">
        <label htmlFor="review-body" className="type-body font-semibold">
          {t("body.label")}
        </label>
        <textarea
          id="review-body"
          rows={6}
          maxLength={MAX_REVIEW_CHARS}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t("body.placeholder")}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby="review-body-help"
          className="type-body mt-2 rounded-control border border-field-border bg-ivory px-3 py-2 text-ink"
        />
        <p id="review-body-help" className="type-label mt-1 text-muted">
          {t("body.count", { n: body.length, max: MAX_REVIEW_CHARS })}
        </p>
        <p className="type-label font-medium text-error empty:hidden">{error("body")}</p>
      </div>

      <div className="flex flex-col">
        <label htmlFor="review-photos" className="type-body font-semibold">
          {t("photos.label")}
        </label>
        <input
          ref={fileInput}
          id="review-photos"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => choose(e.target.files)}
          aria-describedby="review-photos-help"
          aria-invalid={errors.photos ? true : undefined}
          className="type-body mt-2"
        />
        <p id="review-photos-help" className="type-label mt-1 text-muted">
          {t("photos.help", { max: MAX_REVIEW_PHOTOS })}
        </p>
        {files.length > 0 ? <p className="type-label mt-1">{t("photos.ready", { n: files.length })}</p> : null}
        <p className="type-label font-medium text-error empty:hidden">{error("photos")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" pending={working} pendingLabel={t("submitting")}>
          {t("submit")}
        </Button>
        <Link href={`/products/${slug}/reviews`} className="type-body text-peacock underline underline-offset-4">
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
