import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { createVehicleSchema, updateVehicleSchema } from "./vehicle.schemas.js";
import type { z } from "zod";

type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

function serializeVehicle(vehicle: {
  id: string;
  userId: string;
  brand: string;
  model: string;
  year: number;
  trim: string;
  color: string;
  licensePlate: string;
  vin: string | null;
  engineNumber: string | null;
  vehicleType: string;
  fuelType: string;
  transmission: string;
  displacement: string | null;
  tankCapacityLiters: Prisma.Decimal | null;
  currentMileage: number;
  lastServiceDate: Date | null;
  maintenanceFrequencyMonths: number;
  maintenanceIntervalKm: number | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: vehicle.id,
    userId: vehicle.userId,
    brand: vehicle.brand,
    model: vehicle.model,
    year: vehicle.year,
    trim: vehicle.trim,
    color: vehicle.color,
    licensePlate: vehicle.licensePlate,
    vin: vehicle.vin,
    engineNumber: vehicle.engineNumber,
    vehicleType: vehicle.vehicleType,
    fuelType: vehicle.fuelType,
    transmission: vehicle.transmission,
    displacement: vehicle.displacement,
    tankCapacityLiters:
      vehicle.tankCapacityLiters === null
        ? null
        : Number(vehicle.tankCapacityLiters),
    currentMileage: vehicle.currentMileage,
    lastServiceDate: vehicle.lastServiceDate
      ? vehicle.lastServiceDate.toISOString().slice(0, 10)
      : null,
    maintenanceFrequencyMonths: vehicle.maintenanceFrequencyMonths,
    maintenanceIntervalKm: vehicle.maintenanceIntervalKm,
    notes: vehicle.notes,
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function listVehicles(userId: string) {
  const vehicles = await prisma.vehicle.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  return vehicles.map(serializeVehicle);
}

export async function getVehicle(userId: string, vehicleId: string) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, userId },
  });

  if (!vehicle) {
    return null;
  }

  return serializeVehicle(vehicle);
}

export async function createVehicle(userId: string, input: CreateVehicleInput) {
  try {
    const vehicle = await prisma.vehicle.create({
      data: {
        userId,
        brand: input.brand,
        model: input.model,
        year: input.year,
        trim: input.trim,
        color: input.color,
        licensePlate: input.licensePlate.toUpperCase(),
        vin: input.vin ?? null,
        engineNumber: input.engineNumber ?? null,
        vehicleType: input.vehicleType,
        fuelType: input.fuelType,
        transmission: input.transmission,
        displacement: input.displacement ?? null,
        tankCapacityLiters:
          input.tankCapacityLiters === undefined
            ? null
            : input.tankCapacityLiters,
        currentMileage: input.currentMileage,
        lastServiceDate: input.lastServiceDate ?? null,
        maintenanceFrequencyMonths: input.maintenanceFrequencyMonths,
        maintenanceIntervalKm: input.maintenanceIntervalKm ?? null,
        notes: input.notes ?? null,
      },
    });

    return serializeVehicle(vehicle);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new Error("LICENSE_PLATE_EXISTS");
    }
    throw error;
  }
}

export async function updateVehicle(
  userId: string,
  vehicleId: string,
  input: UpdateVehicleInput,
) {
  const existing = await prisma.vehicle.findFirst({
    where: { id: vehicleId, userId },
  });

  if (!existing) {
    return null;
  }

  if (
    input.currentMileage !== undefined &&
    input.currentMileage < existing.currentMileage &&
    !input.allowMileageDecrease
  ) {
    throw new Error("MILEAGE_DECREASE_NOT_ALLOWED");
  }

  try {
    const vehicle = await prisma.vehicle.update({
      where: { id: vehicleId },
      data: {
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.model !== undefined ? { model: input.model } : {}),
        ...(input.year !== undefined ? { year: input.year } : {}),
        ...(input.trim !== undefined ? { trim: input.trim } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.licensePlate !== undefined
          ? { licensePlate: input.licensePlate.toUpperCase() }
          : {}),
        ...(input.vin !== undefined ? { vin: input.vin ?? null } : {}),
        ...(input.engineNumber !== undefined
          ? { engineNumber: input.engineNumber ?? null }
          : {}),
        ...(input.vehicleType !== undefined
          ? { vehicleType: input.vehicleType }
          : {}),
        ...(input.fuelType !== undefined ? { fuelType: input.fuelType } : {}),
        ...(input.transmission !== undefined
          ? { transmission: input.transmission }
          : {}),
        ...(input.displacement !== undefined
          ? { displacement: input.displacement ?? null }
          : {}),
        ...(input.tankCapacityLiters !== undefined
          ? { tankCapacityLiters: input.tankCapacityLiters ?? null }
          : {}),
        ...(input.currentMileage !== undefined
          ? { currentMileage: input.currentMileage }
          : {}),
        ...(input.lastServiceDate !== undefined
          ? { lastServiceDate: input.lastServiceDate ?? null }
          : {}),
        ...(input.maintenanceFrequencyMonths !== undefined
          ? {
              maintenanceFrequencyMonths: input.maintenanceFrequencyMonths,
            }
          : {}),
        ...(input.maintenanceIntervalKm !== undefined
          ? { maintenanceIntervalKm: input.maintenanceIntervalKm ?? null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
      },
    });

    return serializeVehicle(vehicle);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new Error("LICENSE_PLATE_EXISTS");
    }
    throw error;
  }
}

export async function deleteVehicle(userId: string, vehicleId: string) {
  const existing = await prisma.vehicle.findFirst({
    where: { id: vehicleId, userId },
  });

  if (!existing) {
    return false;
  }

  await prisma.vehicle.delete({ where: { id: vehicleId } });
  return true;
}
