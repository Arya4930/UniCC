import config from "../../../../config.json";
import type { attendanceItem, BioMetricItem } from "@/types/data/attendance";
import type { CalendarResult } from "@/types/data/semTT";

const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function parseSlotTime(time: string) {
  const [hour, minute] = time.trim().split(":").map(Number);
  return (hour < 8 ? hour + 12 : hour) * 60 + minute;
}

export function getBiometricSlots(date: string, calendars: CalendarResult[]) {
  const parts = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(date.trim());
  if (!parts) return;

  const day = Number(parts[1]);
  const month = months.findIndex((name) => name.toLowerCase() === parts[2].toLowerCase());
  const year = Number(parts[3]);
  const parsed = new Date(Date.UTC(year, month, day));
  if (month < 0 || parsed.getUTCMonth() !== month || parsed.getUTCDate() !== day) return;

  const calendar = calendars.find((item) =>
    item.year === year && String(item.month).slice(0, 3).toLowerCase() === months[month].toLowerCase()
  );
  const calendarDay = calendar?.days.find((item) => item.date === day);
  const events = calendarDay?.events ?? [];
  if (events.length && calendarDay?.type === "holiday") return;

  const dayOrders = new Set(events.flatMap(({ text, category }) =>
    Array.from(
      `${text} ${category}`.matchAll(/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\s+Day\s+Order\b/gi),
      ([, name]) => name.slice(0, 3).toUpperCase()
    )
  ));
  if (dayOrders.size > 1) return;

  const weekday = ([...dayOrders][0] ?? weekdays[parsed.getUTCDay()]) as keyof typeof config.slotMap;
  return config.slotMap[weekday] as Record<string, { time: string }> | undefined;
}

export function getBiometricSubject(
  punch: BioMetricItem["biometric"][number],
  courses: attendanceItem[],
  slots: ReturnType<typeof getBiometricSlots>
) {
  // VTOP reports campus-local timestamps. Compare wall-clock times in IST.
  const clock = /(?:^|\s)(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(punch.time.trim());
  if (!slots || !clock || Number(clock[1]) > 23 || Number(clock[2]) > 59) return;

  const minute = Number(clock[1]) * 60 + Number(clock[2]);
  const venue = punch.venue.replace(/\s+/g, "").toUpperCase();
  if (!venue) return;

  const matches = courses.filter((course) =>
    course.slotVenue?.replace(/\s+/g, "").toUpperCase() === venue &&
    course.slotName?.split("+").some((slot) => {
      const time = slots[slot.trim()]?.time;
      if (!time) return false;
      const [start, end] = time.split("-").map(parseSlotTime);
      return minute >= start && minute < end;
    })
  );

  if (matches.length === 1) return matches[0].courseTitle.trim() || undefined;
}
