"use client";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import type { Translate } from "@/lib/translate";
import type { Method } from "@/modules/checkout/contracts";
import { DEMO_BANKS, DEMO_MOCK, formatCardNumber, formatExpiry, type MockFields } from "@/modules/checkout/mock-payment";

/**
 * The pretend payment screen for the chosen method. It looks like a real one but
 * keeps everything in this browser tab: nothing typed here is sent or saved.
 */
export function MockPayment({
  method,
  value,
  errors,
  onChange,
  t,
}: {
  method: Method;
  value: MockFields;
  errors: Record<string, string>;
  onChange: (next: MockFields) => void;
  t: Translate;
}) {
  const set = (key: keyof MockFields, format: (text: string) => string = (x) => x) => (e: { target: { value: string } }) => onChange({ ...value, [key]: format(e.target.value) });
  const err = (key: keyof MockFields) => (errors[key] ? t(`mock.err.${key}.${errors[key]}`) || t(`mock.err.${errors[key]}`) : undefined);
  const bankError = err("bank");

  return (
    <div className="mt-4 flex flex-col gap-4 rounded-control border border-field-border bg-parchment p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="type-label measure text-muted">{t("mock.notice")}</p>
        <Button variant="secondary" className="min-h-9 py-1" onClick={() => onChange({ ...DEMO_MOCK })}>
          {t("mock.fill")}
        </Button>
      </div>

      {method === "UPI" ? (
        <Field id="mock-upi" label={t("mock.upi.id")} help={t("mock.upi.help")} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} value={value.upiId} onChange={set("upiId")} error={err("upiId")} />
      ) : null}

      {method === "CARD" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="mock-card-number"
            label={t("mock.card.number")}
            help={t("mock.card.number.help")}
            inputMode="numeric"
            autoComplete="off"
            maxLength={19}
            value={value.cardNumber}
            onChange={set("cardNumber", formatCardNumber)}
            error={err("cardNumber")}
            className="sm:col-span-2"
          />
          <Field id="mock-card-name" label={t("mock.card.name")} autoComplete="off" maxLength={60} value={value.cardName} onChange={set("cardName")} error={err("cardName")} className="sm:col-span-2" />
          <Field id="mock-card-expiry" label={t("mock.card.expiry")} inputMode="numeric" autoComplete="off" placeholder="MM/YY" maxLength={5} value={value.expiry} onChange={set("expiry", formatExpiry)} error={err("expiry")} />
          <Field id="mock-card-cvv" label={t("mock.card.cvv")} inputMode="numeric" autoComplete="off" type="password" maxLength={3} value={value.cvv} onChange={set("cvv", (x) => x.replace(/\D/g, ""))} error={err("cvv")} />
        </div>
      ) : null}

      {method === "NET_BANKING" ? (
        <div className="flex flex-col">
          <label htmlFor="mock-bank" className="type-label mb-2 font-medium text-ink">
            {t("mock.bank.label")}
          </label>
          <select
            id="mock-bank"
            value={value.bank}
            onChange={set("bank")}
            aria-invalid={bankError ? true : undefined}
            aria-describedby={bankError ? "mock-bank-error mock-bank-help" : "mock-bank-help"}
            className={cn("type-body min-h-11 rounded-control border bg-ivory px-3 py-2 text-ink", bankError ? "border-2 border-error" : "border-field-border")}
          >
            <option value="">{t("mock.bank.choose")}</option>
            {DEMO_BANKS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <p id="mock-bank-help" className="type-label mt-2 text-muted">
            {t("mock.bank.help")}
          </p>
          {bankError ? (
            <p id="mock-bank-error" className="type-label mt-2 font-medium text-error">
              {bankError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
