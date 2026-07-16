import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import {
  endOfLocalToday,
  isScheduledServiceDate,
} from "../../lib/date-only.js";
import type {
  createMaintenanceServiceSchema,
  listMaintenanceServicesQuerySchema,
  updateMaintenanceServiceSchema,
} from "./maintenance-service.schemas.js";
import type { z } from "zod";

type CreateMaintenanceServiceInput = z.infer<typeof createMaintenanceServiceSchema>;
type UpdateMaintenanceServiceInput = z.infer<typeof updateMaintenanceServiceSchema>;
type ListMaintenanceServicesQuery = z.infer<typeof listMaintenanceServicesQuerySchema>;

type ServiceRecord = {
  id: string;
  vehicleId: string;
  serviceType: string;
  customTypeLabel: string | null;
  performedAt: Date;
  scheduledTime: string | null;
  mileageAtService: number;
  cost: Prisma.Decimal | null;
  provider: string | null;
  notes: string | null;
  nextDueDate: Date | null;
  nextDueMileage: number | null;
  createdAt: Date;
  updatedAt: Date;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    licensePlate: string;
    userId: string;
    currentMileage: number;
    maintenanceFrequencyMonths: number;
    maintenanceIntervalKm: number | null;
  };
};

function addMonths(date: Date, months: number) {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

function computeNextDue(
  performedAt: Date,
  mileageAtService: number,
  maintenanceFrequencyMonths: number,
  maintenanceIntervalKm: number | null,
) {
  return {
    nextDueDate: addMonths(performedAt, maintenanceFrequencyMonths),
    nextDueMileage:
      maintenanceIntervalKm !== null && maintenanceIntervalKm > 0
        ? mileageAtService + maintenanceIntervalKm
        : null,
  };
}

function serializeService(service: ServiceRecord) {
  return {
    id: service.id,
    vehicleId: service.vehicleId,
    serviceType: service.serviceType,
    customTypeLabel: service.customTypeLabel,
    performedAt: service.performedAt.toISOString().slice(0, 10),
    scheduledTime: service.scheduledTime,
    mileageAtService: service.mileageAtService,
    cost: service.cost === null ? null : Number(service.cost),
    provider: service.provider,
    notes: service.notes,
    nextDueDate: service.nextDueDate
      ? service.nextDueDate.toISOString().slice(0, 10)
      : null,
    nextDueMileage: service.nextDueMileage,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
    vehicle: {
      id: service.vehicle.id,
      brand: service.vehicle.brand,
      model: service.vehicle.model,
      licensePlate: service.vehicle.licensePlate,
    },
  };
}

const vehicleSelect = {
  id: true,
  brand: true,
  model: true,
  licensePlate: true,
  userId: true,
  currentMileage: true,
  maintenanceFrequencyMonths: true,
  maintenanceIntervalKm: true,
} as const;

async function getOwnedVehicle(userId: string, vehicleId: string) {
  return prisma.vehicle.findFirst({
    where: { id: vehicleId, userId },
  });
}

async function syncVehicleAfterServiceChange(vehicleId: string) {
  const completedBefore = endOfLocalToday();

  const latest = await prisma.maintenanceService.findFirst({
    where: {
      vehicleId,
      performedAt: { lte: completedBefore },
    },
    orderBy: { performedAt: "desc" },
  });

  await prisma.vehicle.update({
    where: { id: vehicleId },
    data: {
      lastServiceDate: latest?.performedAt ?? null,
    },
  });

  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) return;

  const maxMileageService = await prisma.maintenanceService.findFirst({
    where: {
      vehicleId,
      performedAt: { lte: completedBefore },
    },
    orderBy: { mileageAtService: "desc" },
  });

  if (
    maxMileageService &&
    maxMileageService.mileageAtService > vehicle.currentMileage
  ) {
    await prisma.vehicle.update({
      where: { id: vehicleId },
      data: { currentMileage: maxMileageService.mileageAtService },
    });
  }
}

export async function listMaintenanceServices(
  userId: string,
  query: ListMaintenanceServicesQuery,
) {
  const serviceTypes = query.serviceTypes?.filter((type) =>
    [
      "OIL_CHANGE",
      "FILTERS",
      "BRAKES",
      "TIRES",
      "ALIGNMENT",
      "GENERAL_INSPECTION",
      "OTHER",
    ].includes(type),
  );

  const services = await prisma.maintenanceService.findMany({
    where: {
      vehicle: { userId },
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.from || query.to
        ? {
            performedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(serviceTypes && serviceTypes.length > 0
        ? { serviceType: { in: serviceTypes as never[] } }
        : {}),
    },
    include: { vehicle: { select: vehicleSelect } },
    orderBy: { performedAt: "desc" },
    take: query.limit,
  });

  return services.map((service) => serializeService(service as ServiceRecord));
}

export async function getMaintenanceService(userId: string, serviceId: string) {
  const service = await prisma.maintenanceService.findFirst({
    where: { id: serviceId, vehicle: { userId } },
    include: { vehicle: { select: vehicleSelect } },
  });

  if (!service) return null;
  return serializeService(service as ServiceRecord);
}

export async function getVehicleServiceSummary(userId: string, vehicleId: string) {
  const vehicle = await getOwnedVehicle(userId, vehicleId);
  if (!vehicle) return null;

  const [count, aggregate, latest] = await Promise.all([
    prisma.maintenanceService.count({ where: { vehicleId } }),
    prisma.maintenanceService.aggregate({
      where: { vehicleId },
      _sum: { cost: true },
    }),
    prisma.maintenanceService.findFirst({
      where: {
        vehicleId,
        performedAt: { lte: endOfLocalToday() },
      },
      orderBy: { performedAt: "desc" },
    }),
  ]);

  return {
    vehicleId,
    serviceCount: count,
    totalCost: aggregate._sum.cost === null ? 0 : Number(aggregate._sum.cost),
    lastServiceDate: latest?.performedAt.toISOString().slice(0, 10) ?? null,
  };
}

export async function createMaintenanceService(
  userId: string,
  input: CreateMaintenanceServiceInput,
) {
  const vehicle = await getOwnedVehicle(userId, input.vehicleId);
  if (!vehicle) {
    throw new Error("VEHICLE_NOT_FOUND");
  }

  const isScheduled = isScheduledServiceDate(input.performedAt);
  const scheduledTime = isScheduled ? (input.scheduledTime ?? null) : null;

  const { nextDueDate, nextDueMileage } = computeNextDue(
    input.performedAt,
    input.mileageAtService,
    vehicle.maintenanceFrequencyMonths,
    vehicle.maintenanceIntervalKm,
  );

  const service = await prisma.$transaction(async (tx) => {
    const created = await tx.maintenanceService.create({
      data: {
        vehicleId: input.vehicleId,
        serviceType: input.serviceType,
        customTypeLabel: input.customTypeLabel ?? null,
        performedAt: input.performedAt,
        scheduledTime,
        mileageAtService: input.mileageAtService,
        cost: input.cost ?? null,
        provider: input.provider ?? null,
        notes: input.notes ?? null,
        nextDueDate,
        nextDueMileage,
      },
      include: { vehicle: { select: vehicleSelect } },
    });

    if (!isScheduled) {
      const completedBefore = endOfLocalToday();
      const latestCompleted = await tx.maintenanceService.findFirst({
        where: {
          vehicleId: input.vehicleId,
          performedAt: { lte: completedBefore },
        },
        orderBy: { performedAt: "desc" },
      });

      await tx.vehicle.update({
        where: { id: input.vehicleId },
        data: {
          ...(input.mileageAtService > vehicle.currentMileage
            ? { currentMileage: input.mileageAtService }
            : {}),
          ...(latestCompleted && latestCompleted.id === created.id
            ? { lastServiceDate: input.performedAt }
            : {}),
        },
      });
    }

    return created;
  });

  return serializeService(service as ServiceRecord);
}

export async function updateMaintenanceService(
  userId: string,
  serviceId: string,
  input: UpdateMaintenanceServiceInput,
) {
  const existing = await prisma.maintenanceService.findFirst({
    where: { id: serviceId, vehicle: { userId } },
    include: { vehicle: { select: vehicleSelect } },
  });

  if (!existing) return null;

  const vehicleId = input.vehicleId ?? existing.vehicleId;
  const vehicle = await getOwnedVehicle(userId, vehicleId);
  if (!vehicle) {
    throw new Error("VEHICLE_NOT_FOUND");
  }

  const performedAt = input.performedAt ?? existing.performedAt;
  const isScheduled = isScheduledServiceDate(performedAt);
  const scheduledTime = isScheduled
    ? input.scheduledTime !== undefined
      ? input.scheduledTime ?? null
      : existing.scheduledTime
    : null;
  const mileageAtService = input.mileageAtService ?? existing.mileageAtService;
  const serviceType = input.serviceType ?? existing.serviceType;
  const customTypeLabel =
    input.customTypeLabel !== undefined
      ? input.customTypeLabel
      : existing.customTypeLabel;

  if (serviceType === "OTHER" && !customTypeLabel) {
    throw new Error("CUSTOM_TYPE_REQUIRED");
  }

  const { nextDueDate, nextDueMileage } = computeNextDue(
    performedAt,
    mileageAtService,
    vehicle.maintenanceFrequencyMonths,
    vehicle.maintenanceIntervalKm,
  );

  const service = await prisma.$transaction(async (tx) => {
    return tx.maintenanceService.update({
      where: { id: serviceId },
      data: {
        ...(input.vehicleId !== undefined ? { vehicleId: input.vehicleId } : {}),
        ...(input.serviceType !== undefined
          ? { serviceType: input.serviceType }
          : {}),
        ...(input.customTypeLabel !== undefined
          ? { customTypeLabel: input.customTypeLabel ?? null }
          : {}),
        ...(input.performedAt !== undefined
          ? { performedAt: input.performedAt }
          : {}),
        scheduledTime,
        ...(input.mileageAtService !== undefined
          ? { mileageAtService: input.mileageAtService }
          : {}),
        ...(input.cost !== undefined ? { cost: input.cost ?? null } : {}),
        ...(input.provider !== undefined
          ? { provider: input.provider ?? null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
        nextDueDate,
        nextDueMileage,
      },
      include: { vehicle: { select: vehicleSelect } },
    });
  });

  await syncVehicleAfterServiceChange(vehicleId);
  if (existing.vehicleId !== vehicleId) {
    await syncVehicleAfterServiceChange(existing.vehicleId);
  }

  return serializeService(service as ServiceRecord);
}

export async function deleteMaintenanceService(userId: string, serviceId: string) {
  const existing = await prisma.maintenanceService.findFirst({
    where: { id: serviceId, vehicle: { userId } },
  });

  if (!existing) return false;

  await prisma.$transaction(async (tx) => {
    await tx.maintenanceService.delete({ where: { id: serviceId } });
    await syncVehicleAfterServiceChange(existing.vehicleId);
  });

  return true;
}
