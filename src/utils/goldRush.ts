/**
 * Gold Rush: a 1.5x gold multiplier that runs twice daily, 17:00–18:00 UTC and 01:00–02:00 UTC
 * (per the official Events Hub and the community wiki).
 */
export const GOLD_RUSH_START_HOURS_UTC = [1, 17] as const;
const SESSION_MINUTES = 60;

/**
 * Timezone choices. Values are kept compatible with what older versions stored in localStorage;
 * the DST-specific values map onto the same IANA zone so daylight saving is handled automatically.
 */
export const GOLD_RUSH_TIMEZONES: { value: string; label: string; zone?: string }[] = [
  { value: "local", label: "My Local Time" },
  { value: "utc", label: "UTC", zone: "UTC" },
  { value: "gmt", label: "UK (GMT/BST)", zone: "Europe/London" },
  { value: "est", label: "US Eastern (ET)", zone: "America/New_York" },
  { value: "pst", label: "US Pacific (PT)", zone: "America/Los_Angeles" },
];

const LEGACY_ALIASES: Record<string, string> = { pdt: "pst", edt: "est" };

export function normalizeTimezone(tz: string): string {
  const v = LEGACY_ALIASES[tz] || tz;
  return GOLD_RUSH_TIMEZONES.some((t) => t.value === v) ? v : "local";
}

function zoneFor(tz: string): string | undefined {
  return GOLD_RUSH_TIMEZONES.find((t) => t.value === normalizeTimezone(tz))?.zone;
}

/** Formats a UTC hour (on the given day) in the chosen timezone, e.g. "10:00 AM PDT". */
export function formatUtcHour(utcHour: number, tz: string, reference = new Date()): string {
  const d = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate(), utcHour, 0, 0));
  const zone = zoneFor(tz);
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zone,
    timeZoneName: zone ? "short" : undefined,
  });
}

export interface GoldRushStatus {
  isActive: boolean;
  minutesRemaining: number;
  secondsRemaining: number;
  nextSessionMinutes: number;
  nextSessionText: string;
  localTimeString: string;
}

export function isGoldRushActive(now: Date): boolean {
  return (GOLD_RUSH_START_HOURS_UTC as readonly number[]).includes(now.getUTCHours());
}

export function getGoldRushStatus(now: Date, tz: string): GoldRushStatus {
  const isActive = isGoldRushActive(now);
  const minuteOfDay = now.getUTCHours() * 60 + now.getUTCMinutes();

  const starts = GOLD_RUSH_START_HOURS_UTC.map((h) => h * 60);
  const upcoming = starts.find((s) => s > minuteOfDay);
  const nextStart = upcoming ?? starts[0] + 24 * 60;
  const nextHour = (nextStart / 60) % 24;
  const tomorrow = upcoming === undefined;

  const reference = new Date(now.getTime() + (tomorrow ? 86400000 : 0));
  const zoneSuffix = /\s[A-Z]{2,5}[+-]?\d*$/;
  const first = formatUtcHour(GOLD_RUSH_START_HOURS_UTC[1], tz, now).replace(zoneSuffix, "");
  const second = formatUtcHour(GOLD_RUSH_START_HOURS_UTC[0], tz, now);

  return {
    isActive,
    minutesRemaining: isActive ? SESSION_MINUTES - 1 - now.getUTCMinutes() : 0,
    secondsRemaining: isActive ? 59 - now.getUTCSeconds() : 0,
    nextSessionMinutes: nextStart - minuteOfDay,
    nextSessionText: formatUtcHour(nextHour, tz, reference) + (tomorrow ? " (Tomorrow)" : ""),
    localTimeString: `${first} & ${second}`,
  };
}
