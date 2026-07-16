import { z } from "zod";

const currentYear = new Date().getFullYear();

export const vehicleTypeSchema = z.enum([
  "SEDAN",
  "SUV",
  "PICKUP",
  "MOTORCYCLE",
]);

export const fuelTypeSchema = z.enum([
  "GASOLINE",
  "DIESEL",
  "HYBRID",
  "ELECTRIC",
]);

export const transmissionSchema = z.enum(["MANUAL", "AUTOMATIC"]);

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value === "" ? undefined : value));

const vehicleBodySchema = z.object({
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.coerce.number().int().min(1900).max(currentYear + 1),
  trim: z.string().trim().min(1).max(80),
  color: z.string().trim().min(1).max(40),
  licensePlate: z.string().trim().min(2).max(20),
  vin: optionalTrimmedString(17),
  engineNumber: optionalTrimmedString(40),
  vehicleType: vehicleTypeSchema,
  fuelType: fuelTypeSchema,
  transmission: transmissionSchema,
  displacement: optionalTrimmedString(20),
  tankCapacityLiters: z
    .union([z.coerce.number().positive().max(9999), z.null()])
    .optional()
    .transform((value) => (value === null ? undefined : value)),
  currentMileage: z.coerce.number().int().min(0).max(9_999_999),
  lastServiceDate: z
    .union([z.string().date(), z.coerce.date(), z.null()])
    .optional()
    .transform((value) => {
      if (value === null || value === undefined || value === "") {
        return undefined;
      }
      return value instanceof Date ? value : new Date(value);
    }),
  maintenanceFrequencyMonths: z.coerce.number().int().min(1).max(120),
  maintenanceIntervalKm: z
    .union([z.coerce.number().int().positive().max(999_999), z.null()])
    .optional()
    .transform((value) => (value === null ? undefined : value)),
  notes: optionalTrimmedString(2000),
});

export const createVehicleSchema = vehicleBodySchema;

export const updateVehicleSchema = vehicleBodySchema.partial().extend({
  allowMileageDecrease: z.boolean().optional(),
});

export const vehicleIdSchema = z.object({
  id: z.string().trim().min(1),
});
