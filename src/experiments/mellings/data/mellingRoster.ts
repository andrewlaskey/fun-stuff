const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["zero", "ten", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

// Spells out 1-100 as lowercase hyphenated words (twenty-one, forty-two, one-hundred).
// Only covers 1-100 - that's the only range the roster ever needs.
export function numberToWords(n: number): string {
  if (n === 100) return "one-hundred";
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return ones === 0 ? TENS[tens] : `${TENS[tens]}-${ONES[ones]}`;
}

// A melling's persistent identity: p_one, p_two, ... p_one-hundred. This is
// what makes a melling recognizable as the same character across levels -
// see AVATAR_MELLINGS_PLAN.md phase 3.
export function generateRosterNames(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `p_${numberToWords(i + 1)}`);
}

export type MellingRosterStatus = "alive" | "dead";

export interface MellingRosterEntry {
  name: string;
  status: MellingRosterStatus;
}

export function createRoster(count: number): MellingRosterEntry[] {
  return generateRosterNames(count).map((name) => ({ name, status: "alive" }));
}

export function aliveNames(roster: MellingRosterEntry[]): string[] {
  return roster.filter((entry) => entry.status === "alive").map((entry) => entry.name);
}

// Marks every alive entry not in `survivorNames` as dead; entries already
// dead, and survivors, are left untouched. Pure - returns a new roster
// rather than mutating, so it's easy to reason about and test in isolation.
export function applyRosterResults(
  roster: MellingRosterEntry[],
  survivorNames: Iterable<string>
): MellingRosterEntry[] {
  const survivors = new Set(survivorNames);
  return roster.map((entry) =>
    entry.status === "alive" && !survivors.has(entry.name)
      ? { ...entry, status: "dead" as const }
      : entry
  );
}
