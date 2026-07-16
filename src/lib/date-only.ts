/** Date-only helpers using local calendar (avoids UTC shifts from ISO date parsing). */

export function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseIsoDateLocal(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`);
}

export function toServiceDate(value: string | Date): Date {
  if (typeof value === "string") {
    return parseIsoDateLocal(value);
  }
  return parseIsoDateLocal(formatLocalIsoDate(value));
}

export function isScheduledServiceDate(date: Date): boolean {
  return formatLocalIsoDate(date) > formatLocalIsoDate(new Date());
}

export function endOfLocalToday(): Date {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return end;
}
