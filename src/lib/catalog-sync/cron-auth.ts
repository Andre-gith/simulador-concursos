import { timingSafeEqual } from "node:crypto";

export function isCatalogCronAuthorized(value: string | null, secret = process.env.CATALOG_SYNC_SECRET) {
  if (!secret || !value?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(value.slice(7), "utf8");
  const expected = Buffer.from(secret, "utf8");
  if (supplied.length !== expected.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(supplied, expected);
}
