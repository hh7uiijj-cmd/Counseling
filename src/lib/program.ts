/** Last day of the project (Friday 12 Feb 2570 / 2027). The booking page lists every Friday up to here. */
export const PROGRAM_END_DATE = "2027-02-12";

/** Every Friday (as YYYY-MM-DD) from `fromKey` to `toKey`, both inclusive. */
export function fridaysBetween(fromKey: string, toKey: string): string[] {
  const [y, m, d] = fromKey.split("-").map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  const end = toKey;
  const out: string[] = [];
  while (cursor.getUTCDay() !== 5) cursor.setUTCDate(cursor.getUTCDate() + 1);
  for (;;) {
    const key = cursor.toISOString().slice(0, 10);
    if (key > end) break;
    out.push(key);
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return out;
}
