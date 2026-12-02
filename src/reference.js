const rpc = "https://api.mainnet-beta.solana.com";
const account = "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE";
const receiver = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ";
const solFeed =
  "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const discriminator = [34, 241, 35, 99, 157, 126, 244, 205];

export async function loadReferencePrice() {
  const response = await fetch(rpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getAccountInfo",
      params: [account, { encoding: "base64", commitment: "confirmed" }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Pyth price request failed.");
  const payload = await response.json();
  const value = payload.result?.value;
  if (value?.owner !== receiver || value.data?.[1] !== "base64")
    throw new Error("Unexpected Pyth account.");
  const bytes = Uint8Array.from(atob(value.data[0]), (char) =>
    char.charCodeAt(0),
  );
  const feed = Array.from(bytes.subarray(41, 73), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (
    bytes.length < 109 ||
    bytes[40] !== 1 ||
    feed !== solFeed ||
    !discriminator.every((byte, index) => bytes[index] === byte)
  )
    throw new Error("Unexpected Pyth price update.");

  const fields = new DataView(bytes.buffer);
  const price = fields.getBigInt64(73, true);
  const exponent = fields.getInt32(89, true);
  const published = Number(fields.getBigInt64(93, true));
  if (
    price <= 0n ||
    exponent < -18 ||
    exponent > 12 ||
    !Number.isSafeInteger(published) ||
    published <= 0
  )
    throw new Error("Invalid Pyth price.");
  return { price, exponent, published };
}
