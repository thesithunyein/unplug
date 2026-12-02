const scale = 1_000_000n;

export function parseAmount(value) {
  const match = /^(\d+)(?:\.(\d{0,6}))?$/.exec(value.trim());
  if (!match) throw new Error("Enter an amount with up to 6 decimals.");
  const amount =
    BigInt(match[1]) * scale + BigInt((match[2] || "").padEnd(6, "0"));
  if (!amount || amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("Enter a valid positive amount.");
  return amount;
}

export function units(raw) {
  const value = BigInt(raw);
  const fraction = String(value % scale)
    .padStart(6, "0")
    .replace(/0+$/, "");
  return `${(value / scale).toLocaleString("en-US")}.${fraction.padEnd(2, "0")}`;
}

export function priceAt(value, exponent, maximumFractionDigits = 8) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits,
  }).format(Number(value) * 10 ** exponent);
}
