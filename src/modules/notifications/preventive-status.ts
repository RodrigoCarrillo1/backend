import { formatLocalIsoDate } from "../../lib/date-only.js";

export type PreventiveStatus = "AL_DIA" | "PROXIMO" | "VENCIDO" | "SIN_DATOS";

export type PreventiveThresholds = {
  proximoDays: number;
  proximoKm: number;
};

export const DEFAULT_THRESHOLDS: PreventiveThresholds = {
  proximoDays: 7,
  proximoKm: 500,
};

export const STATUS_PRIORITY: Record<PreventiveStatus, number> = {
  SIN_DATOS: 0,
  AL_DIA: 1,
  PROXIMO: 2,
  VENCIDO: 3,
};

export function isFutureIsoDate(isoDate: string): boolean {
  return isoDate > formatLocalIsoDate(new Date());
}

export function addMonthsToDate(isoDate: string, months: number): string {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setMonth(date.getMonth() + months);
  return formatLocalIsoDate(date);
}

export function getStatusFromDueDate(
  dueDateStr: string,
  thresholds: PreventiveThresholds = DEFAULT_THRESHOLDS,
): PreventiveStatus {
  const dueDate = new Date(`${dueDateStr}T12:00:00`);
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  if (today > dueDate) {
    return "VENCIDO";
  }

  const proximoThreshold = new Date(dueDate);
  proximoThreshold.setDate(proximoThreshold.getDate() - thresholds.proximoDays);

  if (today >= proximoThreshold) {
    return "PROXIMO";
  }

  return "AL_DIA";
}

export function getMileageStatusForDue(
  currentMileage: number,
  nextDueMileage: number | null | undefined,
  maintenanceIntervalKm: number | null,
  thresholds: PreventiveThresholds = DEFAULT_THRESHOLDS,
): PreventiveStatus | null {
  if (nextDueMileage === null || nextDueMileage === undefined) {
    return null;
  }

  if (currentMileage >= nextDueMileage) {
    return "VENCIDO";
  }

  const kmRemaining = nextDueMileage - currentMileage;
  const proximoThresholdKm = maintenanceIntervalKm
    ? Math.max(thresholds.proximoKm, Math.floor(maintenanceIntervalKm * 0.1))
    : thresholds.proximoKm;

  if (kmRemaining <= proximoThresholdKm) {
    return "PROXIMO";
  }

  return "AL_DIA";
}

export function pickWorstStatus(...statuses: PreventiveStatus[]): PreventiveStatus {
  return statuses.reduce((worst, current) =>
    STATUS_PRIORITY[current] > STATUS_PRIORITY[worst] ? current : worst,
  );
}

export function getReminderStatus(
  vehicle: { currentMileage: number; maintenanceIntervalKm: number | null },
  dueDate: string,
  dueMileage: number | null,
  thresholds: PreventiveThresholds = DEFAULT_THRESHOLDS,
): PreventiveStatus {
  const dateStatus = getStatusFromDueDate(dueDate, thresholds);
  const mileageStatus = getMileageStatusForDue(
    vehicle.currentMileage,
    dueMileage,
    vehicle.maintenanceIntervalKm,
    thresholds,
  );

  if (mileageStatus === null) {
    return dateStatus;
  }

  return pickWorstStatus(dateStatus, mileageStatus);
}
