import { z } from "zod";

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");

export const registerPushTokenSchema = z.object({
  expoPushToken: z.string().trim().min(1).max(255),
  platform: z.enum(["ios", "android", "web"]),
  deviceId: z.string().trim().min(1).max(191),
});

export const deletePushTokenSchema = z.object({
  deviceId: z.string().trim().min(1).max(191),
});

export const updateNotificationPreferencesSchema = z
  .object({
    reminderDaysAhead: z.coerce.number().int().min(1).max(90).optional(),
    proximoKmThreshold: z.coerce.number().int().min(50).max(50_000).optional(),
    pushEnabled: z.boolean().optional(),
    defaultNotificationTime: timeSchema.optional(),
    hoursBeforeReminder: z.coerce.number().int().min(1).max(168).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one preference field is required",
  });

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;
export type DeletePushTokenInput = z.infer<typeof deletePushTokenSchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
