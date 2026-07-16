import { z } from "zod";

import { formatLocalIsoDate, toServiceDate } from "../../lib/date-only.js";

export const serviceTypeSchema = z.enum([
  "OIL_CHANGE",
  "FILTERS",
  "BRAKES",
  "TIRES",
  "ALIGNMENT",
  "GENERAL_INSPECTION",
  "OTHER",
]);

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value === "" ? undefined : value));

const scheduledTimeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "scheduledTime must be HH:mm")
  .optional()
  .transform((value) => (value === "" ? undefined : value));

const serviceFieldsSchema = z.object({
  vehicleId: z.string().trim().min(1),
  serviceType: serviceTypeSchema,
  customTypeLabel: optionalTrimmedString(80),
  performedAt: z
    .union([z.string().date(), z.coerce.date()])
    .transform((value) => toServiceDate(value)),
  scheduledTime: scheduledTimeSchema,
  mileageAtService: z.coerce.number().int().min(0).max(9_999_999),
  cost: z
    .union([z.coerce.number().min(0).max(9_999_999), z.null()])
    .optional()
    .transform((value) => (value === null ? undefined : value)),
  provider: optionalTrimmedString(120),
  notes: optionalTrimmedString(2000),
});

function validateOtherServiceType(
  data: { serviceType?: z.infer<typeof serviceTypeSchema>; customTypeLabel?: string },
  ctx: z.RefinementCtx,
) {
  if (data.serviceType === "OTHER" && !data.customTypeLabel) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "customTypeLabel is required when serviceType is OTHER",
      path: ["customTypeLabel"],
    });
  }
}

function validateScheduledTime(
  data: { performedAt?: Date; scheduledTime?: string },
  ctx: z.RefinementCtx,
) {
  if (!data.scheduledTime || !data.performedAt) return;

  const performedIso = formatLocalIsoDate(data.performedAt);
  const todayIso = formatLocalIsoDate(new Date());

  if (performedIso < todayIso) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "scheduledTime is only allowed for today or future service dates",
      path: ["scheduledTime"],
    });
  }
}

export const createMaintenanceServiceSchema = serviceFieldsSchema
  .superRefine(validateOtherServiceType)
  .superRefine(validateScheduledTime);

export const updateMaintenanceServiceSchema = serviceFieldsSchema
  .partial()
  .omit({ vehicleId: true })
  .extend({
    vehicleId: z.string().trim().min(1).optional(),
  })
  .superRefine(validateOtherServiceType)
  .superRefine(validateScheduledTime);

export const maintenanceServiceIdSchema = z.object({
  id: z.string().trim().min(1),
});

export const listMaintenanceServicesQuerySchema = z.object({
  vehicleId: z.string().trim().min(1).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  serviceTypes: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      const raw = Array.isArray(value) ? value : value.split(",");
      return raw.map((item) => item.trim()).filter(Boolean);
    }),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});
