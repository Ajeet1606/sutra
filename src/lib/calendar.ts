function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function toUtcCalendarStamp(ms: number): string {
  const d = new Date(ms);
  return (
    `${d.getUTCFullYear()}` +
    `${pad2(d.getUTCMonth() + 1)}` +
    `${pad2(d.getUTCDate())}T` +
    `${pad2(d.getUTCHours())}` +
    `${pad2(d.getUTCMinutes())}` +
    `${pad2(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function formatReminderPill(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();

  const startOfDay = (dt: Date) =>
    new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOfDay(d) - startOfDay(now)) / (24 * 60 * 60 * 1000));

  const timePart = d
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    .toUpperCase();

  if (diffDays === 0) return `TODAY · ${timePart}`;
  if (diffDays === 1) return `TOMORROW · ${timePart}`;

  const datePart = d
    .toLocaleDateString([], { month: "short", day: "numeric" })
    .toUpperCase();
  return `${datePart} · ${timePart}`;
}

export function toDatetimeLocalValue(timestamp: number): string {
  const d = new Date(timestamp);
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  );
}

export function fromDatetimeLocalValue(value: string): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  details: string;
  startMs: number;
  durationMinutes?: number;
}): string {
  const durationMs = (params.durationMinutes ?? 30) * 60 * 1000;
  const dates = `${toUtcCalendarStamp(params.startMs)}/${toUtcCalendarStamp(
    params.startMs + durationMs
  )}`;

  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: params.title || "Sutra Reminder",
    details: params.details || "Captured with Sutra",
    dates,
  });

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

export function downloadIcsFile(params: {
  title: string;
  details: string;
  startMs: number;
  durationMinutes?: number;
}): void {
  const durationMs = (params.durationMinutes ?? 30) * 60 * 1000;
  const nowStamp = toUtcCalendarStamp(Date.now());
  const startStamp = toUtcCalendarStamp(params.startMs);
  const endStamp = toUtcCalendarStamp(params.startMs + durationMs);
  const summary = escapeIcsText(params.title || "Sutra Reminder");
  const description = escapeIcsText(params.details || "Captured with Sutra");
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}@sutra`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sutra//AI Notes//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${summary}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (params.title || "sutra-reminder")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  a.href = url;
  a.download = `${slug || "sutra-reminder"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
