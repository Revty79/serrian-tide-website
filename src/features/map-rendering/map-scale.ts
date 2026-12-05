import type { MapDocument } from "./map-document";

type DistanceUnit = NonNullable<MapDocument["calibration"]>["unit"];

export function formatMapDistance(amount: number, unit: DistanceUnit, locale?: string) {
  const [display, suffix]: [number, string] = unit === "m" && amount >= 1000 ? [amount / 1000, "km"]
    : unit === "ft" && amount >= 5280 ? [amount / 5280, "mi"]
    : [amount, unit === "au" ? "AU" : unit];
  return `${display.toLocaleString(locale, { maximumSignificantDigits: 4 })} ${suffix}`;
}
