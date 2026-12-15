// Display only. Money stays whole paise everywhere else; this turns it into
// text such as "₹18,500" or "₹5,199.50" without any floating point maths.

const rupees = new Intl.NumberFormat("en-IN");

export function formatInr(paise: bigint | number): string {
  const total = typeof paise === "bigint" ? paise : BigInt(Math.trunc(paise));
  const negative = total < 0n;
  const abs = negative ? -total : total;
  const whole = abs / 100n;
  const part = abs % 100n;
  const text = rupees.format(whole) + (part === 0n ? "" : `.${part.toString().padStart(2, "0")}`);
  return `${negative ? "-" : ""}₹${text}`;
}
