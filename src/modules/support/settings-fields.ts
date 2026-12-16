// The settings Human Customer Support owns (PRD-02 J10). Money, tax and loyalty
// settings are not here, so this screen can never change them.

export type SettingField = { name: string; key: string; label: string; help: string; fallback: number | string } & ({ type: "number"; min: number; max: number } | { type: "time" });

export const SETTING_FIELDS: SettingField[] = [
  { name: "packingWaitMinutes", key: "fulfilment.packingWaitMinutes", label: "Packing wait (minutes)", help: "Time a ready item can still be cancelled.", type: "number", min: 10, max: 1440, fallback: 10 },
  { name: "shippingStepMinutes", key: "fulfilment.shippingStepMinutes", label: "Shipping step (minutes)", help: "Between packing, packed, shipped and delivered.", type: "number", min: 1, max: 60, fallback: 1 },
  { name: "endOfDayShipping", key: "fulfilment.endOfDayShipping", label: "End-of-day shipping (India time)", help: "Ready orders that have not started are started then.", type: "time", fallback: "23:59" },
  { name: "baseDays", key: "delivery.baseDays", label: "Delivery estimate (days)", help: "For a ready item.", type: "number", min: 1, max: 60, fallback: 5 },
  { name: "stitchingDays", key: "delivery.stitchingDays", label: "Extra days for stitching", help: "Added to the estimate.", type: "number", min: 0, max: 60, fallback: 7 },
  { name: "customColourDays", key: "delivery.customColourDays", label: "Extra days for custom colour", help: "Added to the estimate.", type: "number", min: 0, max: 60, fallback: 15 },
  { name: "aiDailyLimit", key: "ai.sharedDailyLimit", label: "AI messages per shopper per day", help: "Shared by chat, stylist and image search.", type: "number", min: 0, max: 1000, fallback: 20 },
  { name: "tryOnDailyLimit", key: "ai.tryOnDailyLimit", label: "Virtual try-ons per shopper per day", help: "Used once virtual try-on is built.", type: "number", min: 0, max: 100, fallback: 5 },
  { name: "eraseAfterYears", key: "privacy.eraseAfterYears", label: "Keep closed accounts for (years)", help: "Applies to accounts closed from now on.", type: "number", min: 1, max: 30, fallback: 8 },
];

export type SettingValues = Record<string, number | string>;
