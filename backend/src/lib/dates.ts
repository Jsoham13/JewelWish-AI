/**
 * Date helpers for birthday & anniversary occasion matching.
 * Properly handles year-end wrap-around (e.g., Dec 29 -> Jan 28).
 */

export function parseDateOnly(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date value: ${value}`);
    }
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month, day));
}

export function formatDateOnly(date: Date | null | undefined): string | null {
  if (!date) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilNextOccurrence(date: Date | null | undefined, fromDate = new Date()): number | null {
  if (!date) return null;

  const todayUtc = Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate());
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  let candidateYear = fromDate.getUTCFullYear();
  // Handle Feb 29 gracefully in non-leap years by mapping to Feb 28
  const makeCandidate = (year: number) => {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const safeDay = month === 1 && day === 29 && !isLeap ? 28 : day;
    return Date.UTC(year, month, safeDay);
  };

  let candidateUtc = makeCandidate(candidateYear);
  if (candidateUtc < todayUtc) {
    candidateYear += 1;
    candidateUtc = makeCandidate(candidateYear);
  }

  return Math.round((candidateUtc - todayUtc) / 86_400_000);
}

export function isUpcomingWithinDays(
  date: Date | null | undefined,
  withinDays: number,
  fromDate = new Date(),
): boolean {
  const days = daysUntilNextOccurrence(date, fromDate);
  return days !== null && days >= 0 && days <= withinDays;
}
