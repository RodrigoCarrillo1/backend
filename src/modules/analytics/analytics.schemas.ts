import { z } from "zod";

export const maintenanceAnalyticsQuerySchema = z.object({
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
  months: z.coerce.number().int().min(1).max(24).optional().default(6),
});

export type MaintenanceAnalyticsQuery = z.infer<typeof maintenanceAnalyticsQuerySchema>;
