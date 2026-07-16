import { formatLocalIsoDate } from "../../lib/date-only.js";
import {
  addMonthsToDate,
  getReminderStatus,
  isFutureIsoDate,
  pickWorstStatus,
  STATUS_PRIORITY,
  type PreventiveStatus,
  type PreventiveThresholds,
  DEFAULT_THRESHOLDS,
} from "./preventive-status.js";

export type ReminderKind =
  | "scheduled_date"
  | "due_date"
  | "service_next_due"
  | "service_scheduled"
  | "service_performed";

export type MaintenanceReminder = {
  id: string;
  vehicleId: string;
  serviceId?: string;
  serviceLabel?: string;
  scheduledTime?: string | null;
  vehicle: {
    brand: string;
    model: string;
    licensePlate: string;
    currentMileage: number;
    maintenanceIntervalKm: number | null;
  };
  date: string;
  dueMileage: number | null;
  status: PreventiveStatus;
  kind: ReminderKind;
};

const SERVICE_TYPE_LABELS: Record<string, string> = {
  OIL_CHANGE: "Cambio de aceite",
  FILTERS: "Filtros",
  BRAKES: "Frenos",
  TIRES: "Llantas",
  ALIGNMENT: "Alineación y balanceo",
  GENERAL_INSPECTION: "Revisión general",
  OTHER: "Otro",
};

type VehicleRecord = {
  id: string;
  brand: string;
  model: string;
  licensePlate: string;
  currentMileage: number;
  lastServiceDate: Date | null;
  maintenanceFrequencyMonths: number;
  maintenanceIntervalKm: number | null;
};

type ServiceRecord = {
  id: string;
  vehicleId: string;
  serviceType: string;
  customTypeLabel: string | null;
  performedAt: Date;
  scheduledTime: string | null;
  nextDueDate: Date | null;
  nextDueMileage: number | null;
};

function getServiceTypeLabel(service: Pick<ServiceRecord, "serviceType" | "customTypeLabel">) {
  if (service.serviceType === "OTHER" && service.customTypeLabel) {
    return service.customTypeLabel;
  }
  return SERVICE_TYPE_LABELS[service.serviceType] ?? service.serviceType;
}

function vehicleSnapshot(vehicle: VehicleRecord) {
  return {
    brand: vehicle.brand,
    model: vehicle.model,
    licensePlate: vehicle.licensePlate,
    currentMileage: vehicle.currentMileage,
    maintenanceIntervalKm: vehicle.maintenanceIntervalKm,
  };
}

function computeDueMileageFromVehicle(vehicle: VehicleRecord, baseMileage: number) {
  if (vehicle.maintenanceIntervalKm === null || vehicle.maintenanceIntervalKm <= 0) {
    return null;
  }
  return baseMileage + vehicle.maintenanceIntervalKm;
}

function createVehicleReminder(
  vehicle: VehicleRecord,
  date: string,
  kind: ReminderKind,
  dueMileage: number | null,
  thresholds: PreventiveThresholds,
): MaintenanceReminder {
  return {
    id: `${vehicle.id}:${kind}:${date}`,
    vehicleId: vehicle.id,
    vehicle: vehicleSnapshot(vehicle),
    date,
    dueMileage,
    kind,
    status: getReminderStatus(vehicle, date, dueMileage, thresholds),
  };
}

function createServiceReminder(
  service: ServiceRecord,
  vehicle: VehicleRecord,
  date: string,
  kind: ReminderKind,
  dueMileage: number | null = null,
  thresholds: PreventiveThresholds = DEFAULT_THRESHOLDS,
): MaintenanceReminder {
  const isPerformed = kind === "service_performed";

  return {
    id: `${service.id}:${kind}:${date}`,
    serviceId: service.id,
    serviceLabel: getServiceTypeLabel(service),
    scheduledTime: service.scheduledTime,
    vehicleId: vehicle.id,
    vehicle: vehicleSnapshot(vehicle),
    date,
    dueMileage,
    kind,
    status: isPerformed
      ? "AL_DIA"
      : getReminderStatus(vehicle, date, dueMileage, thresholds),
  };
}

function buildVehicleReminders(
  vehicle: VehicleRecord,
  thresholds: PreventiveThresholds,
): MaintenanceReminder[] {
  if (!vehicle.lastServiceDate) {
    return [];
  }

  const lastServiceDate = formatLocalIsoDate(vehicle.lastServiceDate);
  const dueMileage = computeDueMileageFromVehicle(vehicle, vehicle.currentMileage);
  const reminders: MaintenanceReminder[] = [];

  if (isFutureIsoDate(lastServiceDate)) {
    reminders.push(
      createVehicleReminder(vehicle, lastServiceDate, "scheduled_date", dueMileage, thresholds),
    );
  }

  const computedDueDate = addMonthsToDate(
    lastServiceDate,
    vehicle.maintenanceFrequencyMonths,
  );

  if (!isFutureIsoDate(lastServiceDate) || computedDueDate !== lastServiceDate) {
    reminders.push(
      createVehicleReminder(vehicle, computedDueDate, "due_date", dueMileage, thresholds),
    );
  }

  return reminders;
}

function buildServiceReminders(
  service: ServiceRecord,
  vehicle: VehicleRecord,
  thresholds: PreventiveThresholds,
): MaintenanceReminder[] {
  const reminders: MaintenanceReminder[] = [];
  const performedAt = formatLocalIsoDate(service.performedAt);
  const performedKind: ReminderKind = isFutureIsoDate(performedAt)
    ? "service_scheduled"
    : "service_performed";

  reminders.push(
    createServiceReminder(service, vehicle, performedAt, performedKind, null, thresholds),
  );

  if (service.nextDueDate) {
    const nextDueDate = formatLocalIsoDate(service.nextDueDate);
    if (nextDueDate !== performedAt) {
      reminders.push(
        createServiceReminder(
          service,
          vehicle,
          nextDueDate,
          "service_next_due",
          service.nextDueMileage,
          thresholds,
        ),
      );
    }
  }

  return reminders;
}

export function buildMaintenanceReminders(
  vehicles: VehicleRecord[],
  services: ServiceRecord[],
  thresholds: PreventiveThresholds = DEFAULT_THRESHOLDS,
): MaintenanceReminder[] {
  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const vehiclesWithServices = new Set(services.map((service) => service.vehicleId));
  const reminders: MaintenanceReminder[] = [];

  for (const service of services) {
    const vehicle = vehicleMap.get(service.vehicleId);
    if (!vehicle) continue;
    reminders.push(...buildServiceReminders(service, vehicle, thresholds));
  }

  for (const vehicle of vehicles) {
    if (!vehiclesWithServices.has(vehicle.id)) {
      reminders.push(...buildVehicleReminders(vehicle, thresholds));
    }
  }

  return reminders;
}

export function getNearestUpcomingReminder(
  reminders: MaintenanceReminder[],
): MaintenanceReminder | null {
  const today = formatLocalIsoDate(new Date());

  const relevant = reminders.filter((reminder) => {
    if (reminder.kind === "service_performed") return false;
    if (reminder.status === "VENCIDO") return true;
    return reminder.date >= today;
  });

  if (relevant.length === 0) return null;

  const sorted = [...relevant].sort((a, b) => {
    const statusDiff = STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
    if (statusDiff !== 0) return statusDiff;
    return a.date.localeCompare(b.date);
  });

  return sorted[0] ?? null;
}

export function pickWorstReminderStatus(
  reminders: MaintenanceReminder[],
): PreventiveStatus {
  const actionable = reminders.filter((reminder) => reminder.kind !== "service_performed");
  if (actionable.length === 0) return "AL_DIA";
  return pickWorstStatus(...actionable.map((reminder) => reminder.status));
}
