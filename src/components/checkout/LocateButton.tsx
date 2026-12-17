"use client";

import { useState } from "react";
import type { Translate } from "@/lib/translate";
import type { LocationResult } from "@/modules/location/service";
import type { AddressDraft } from "./AddressFields";

/**
 * "Use my location": the browser asks permission, the coordinates go to our server once, and the city,
 * state and PIN code that come back are put in the form for the shopper to check and edit. If permission
 * is refused or the lookup fails, the form works exactly as before.
 */
export function LocateButton({ value, onChange, t }: { value: AddressDraft; onChange: (next: AddressDraft) => void; t: Translate }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  function locate() {
    setMessage("");
    setDone(false);
    if (!("geolocation" in navigator)) return setMessage(t("locate.error.unsupported"));
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const response = await fetch("/api/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: coords.latitude, lon: coords.longitude }),
          });
          const result = (await response.json()) as LocationResult | { kind: "signin" };
          if (result.kind === "found") {
            // Only what the lookup found replaces what was typed; the rest stays.
            onChange({
              ...value,
              city: result.place.city || value.city,
              state: result.place.state || value.state,
              pincode: result.place.pincode || value.pincode,
            });
            setDone(true);
          } else setMessage(t(`locate.error.${result.kind}`));
        } catch {
          setMessage(t("locate.error.unavailable"));
        } finally {
          setPending(false);
        }
      },
      (error) => {
        setPending(false);
        setMessage(t(error.code === error.PERMISSION_DENIED ? "locate.error.denied" : "locate.error.unavailable"));
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="flex flex-col gap-1 sm:col-span-2">
      <div>
        <button
          type="button"
          onClick={locate}
          disabled={pending}
          aria-busy={pending}
          className="type-body min-h-11 rounded-control border border-peacock px-4 font-semibold text-peacock hover:bg-sage disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? t("locate.pending") : t("locate.button")}
        </button>
      </div>
      <p className="type-label text-muted">{t("locate.note")}</p>
      <p role="status" className="type-label font-medium empty:hidden">
        {done ? t("locate.done") : ""}
      </p>
      <p role="alert" className="type-label font-medium text-error empty:hidden">
        {message}
      </p>
    </div>
  );
}
