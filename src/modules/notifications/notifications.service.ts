import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import type { NotificationKind } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import {
  addDaysToIsoDate,
  isWithinWindow,
  localDateTimeToUtc,
} from "../../lib/timezone.js";
import type {
  DeletePushTokenInput,
  RegisterPushTokenInput,
  UpdateNotificationPreferencesInput,
} from "./notifications.schemas.js";
import {
  buildMaintenanceReminders,
  getNearestUpcomingReminder,
  type MaintenanceReminder,
} from "./reminder-engine.js";

const expoAccessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
const expo = new Expo(expoAccessToken ? { accessToken: expoAccessToken } : {});

const DEFAULT_PREFERENCES = {
  reminderDaysAhead: 7,
  proximoKmThreshold: 500,
  pushEnabled: false,
  defaultNotificationTime: "09:00",
  hoursBeforeReminder: 24,
  timezone: "America/Mexico_City",
} as const;

function serializePreferences(
  prefs: {
    reminderDaysAhead: number;
    proximoKmThreshold: number;
    pushEnabled: boolean;
    defaultNotificationTime: string;
    hoursBeforeReminder: number;
    timezone: string;
    createdAt: Date;
    updatedAt: Date;
  },
) {
  return {
    reminderDaysAhead: prefs.reminderDaysAhead,
    proximoKmThreshold: prefs.proximoKmThreshold,
    pushEnabled: prefs.pushEnabled,
    defaultNotificationTime: prefs.defaultNotificationTime,
    hoursBeforeReminder: prefs.hoursBeforeReminder,
    timezone: prefs.timezone,
    createdAt: prefs.createdAt.toISOString(),
    updatedAt: prefs.updatedAt.toISOString(),
  };
}

export async function getOrCreateNotificationPreferences(userId: string) {
  const existing = await prisma.userNotificationPreferences.findUnique({
    where: { userId },
  });

  if (existing) {
    return serializePreferences(existing);
  }

  const created = await prisma.userNotificationPreferences.create({
    data: {
      userId,
      ...DEFAULT_PREFERENCES,
    },
  });

  return serializePreferences(created);
}

export async function updateNotificationPreferences(
  userId: string,
  input: UpdateNotificationPreferencesInput,
) {
  const prefs = await prisma.userNotificationPreferences.upsert({
    where: { userId },
    create: {
      userId,
      ...DEFAULT_PREFERENCES,
      ...input,
    },
    update: input,
  });

  return serializePreferences(prefs);
}

export async function registerPushToken(
  userId: string,
  input: RegisterPushTokenInput,
) {
  if (!Expo.isExpoPushToken(input.expoPushToken)) {
    throw new Error("INVALID_PUSH_TOKEN");
  }

  const token = await prisma.pushToken.upsert({
    where: {
      userId_deviceId: {
        userId,
        deviceId: input.deviceId,
      },
    },
    create: {
      userId,
      expoPushToken: input.expoPushToken,
      platform: input.platform,
      deviceId: input.deviceId,
    },
    update: {
      expoPushToken: input.expoPushToken,
      platform: input.platform,
      lastSeenAt: new Date(),
    },
  });

  return {
    id: token.id,
    platform: token.platform,
    deviceId: token.deviceId,
    lastSeenAt: token.lastSeenAt.toISOString(),
  };
}

export async function deletePushToken(userId: string, input: DeletePushTokenInput) {
  const result = await prisma.pushToken.deleteMany({
    where: {
      userId,
      deviceId: input.deviceId,
    },
  });

  return result.count > 0;
}

export async function deleteAllPushTokensForUser(userId: string) {
  await prisma.pushToken.deleteMany({ where: { userId } });
}

function reminderServiceTime(
  reminder: MaintenanceReminder,
  defaultNotificationTime: string,
): string {
  if (
    (reminder.kind === "service_scheduled" || reminder.kind === "scheduled_date") &&
    reminder.scheduledTime
  ) {
    return reminder.scheduledTime;
  }
  return defaultNotificationTime;
}

function buildPushBody(reminder: MaintenanceReminder) {
  const vehicle = `${reminder.vehicle.brand} ${reminder.vehicle.model} (${reminder.vehicle.licensePlate})`;
  const label = reminder.serviceLabel ?? "Mantenimiento preventivo";
  return `${label} · ${vehicle} · ${reminder.date}`;
}

type ScheduledNotification = {
  kind: NotificationKind;
  sendAt: Date;
  anchorReminderId: string;
  anchorDate: string;
  title: string;
  body: string;
};

function buildScheduledNotifications(
  reminder: MaintenanceReminder,
  prefs: {
    reminderDaysAhead: number;
    defaultNotificationTime: string;
    hoursBeforeReminder: number;
    timezone: string;
  },
): ScheduledNotification[] {
  const serviceTime = reminderServiceTime(reminder, prefs.defaultNotificationTime);
  const dueDateTime = localDateTimeToUtc(reminder.date, serviceTime, prefs.timezone);
  const daysBeforeDate = addDaysToIsoDate(reminder.date, -prefs.reminderDaysAhead);
  const daysBeforeAt = localDateTimeToUtc(
    daysBeforeDate,
    prefs.defaultNotificationTime,
    prefs.timezone,
  );
  const hoursBeforeAt = new Date(
    dueDateTime.getTime() - prefs.hoursBeforeReminder * 60 * 60 * 1000,
  );
  const dueAt = localDateTimeToUtc(
    reminder.date,
    prefs.defaultNotificationTime,
    prefs.timezone,
  );

  const body = buildPushBody(reminder);
  const title =
    reminder.status === "VENCIDO" ? "Mantenimiento vencido" : "Mantenimiento próximo";

  return [
    {
      kind: "DAYS_BEFORE",
      sendAt: daysBeforeAt,
      anchorReminderId: reminder.id,
      anchorDate: reminder.date,
      title,
      body,
    },
    {
      kind: "HOURS_BEFORE",
      sendAt: hoursBeforeAt,
      anchorReminderId: reminder.id,
      anchorDate: reminder.date,
      title,
      body,
    },
    {
      kind: "DUE",
      sendAt: dueAt,
      anchorReminderId: reminder.id,
      anchorDate: reminder.date,
      title: reminder.status === "VENCIDO" ? "Mantenimiento vencido" : "Mantenimiento hoy",
      body,
    },
  ];
}

async function loadUserReminderData(userId: string) {
  const [vehicles, services, prefs] = await Promise.all([
    prisma.vehicle.findMany({ where: { userId } }),
    prisma.maintenanceService.findMany({
      where: { vehicle: { userId } },
      orderBy: { performedAt: "desc" },
    }),
    prisma.userNotificationPreferences.findUnique({ where: { userId } }),
  ]);

  const thresholds = {
    proximoDays: prefs?.reminderDaysAhead ?? DEFAULT_PREFERENCES.reminderDaysAhead,
    proximoKm: prefs?.proximoKmThreshold ?? DEFAULT_PREFERENCES.proximoKmThreshold,
  };

  const reminders = buildMaintenanceReminders(vehicles, services, thresholds);
  const nearest = getNearestUpcomingReminder(reminders);

  return {
    nearest,
    prefs: {
      reminderDaysAhead: prefs?.reminderDaysAhead ?? DEFAULT_PREFERENCES.reminderDaysAhead,
      defaultNotificationTime:
        prefs?.defaultNotificationTime ?? DEFAULT_PREFERENCES.defaultNotificationTime,
      hoursBeforeReminder:
        prefs?.hoursBeforeReminder ?? DEFAULT_PREFERENCES.hoursBeforeReminder,
      timezone: prefs?.timezone ?? DEFAULT_PREFERENCES.timezone,
    },
  };
}

async function hasDelivery(
  userId: string,
  kind: NotificationKind,
  anchorReminderId: string,
) {
  const existing = await prisma.notificationDelivery.findUnique({
    where: {
      userId_kind_anchorReminderId: {
        userId,
        kind,
        anchorReminderId,
      },
    },
  });
  return Boolean(existing);
}

async function recordDelivery(
  userId: string,
  kind: NotificationKind,
  anchorReminderId: string,
  anchorDate: string,
) {
  await prisma.notificationDelivery.create({
    data: {
      userId,
      kind,
      anchorReminderId,
      anchorDate: new Date(`${anchorDate}T12:00:00`),
    },
  });
}

type PushPayload = Omit<ExpoPushMessage, "to">;

async function sendPushToUser(userId: string, payload: PushPayload) {
  const tokens = await prisma.pushToken.findMany({ where: { userId } });
  if (tokens.length === 0) return;

  const validTokens = tokens.filter((token) => Expo.isExpoPushToken(token.expoPushToken));
  const invalidTokenIds = tokens
    .filter((token) => !Expo.isExpoPushToken(token.expoPushToken))
    .map((token) => token.id);

  if (invalidTokenIds.length > 0) {
    await prisma.pushToken.deleteMany({ where: { id: { in: invalidTokenIds } } });
  }

  if (validTokens.length === 0) return;

  const chunks = expo.chunkPushNotifications(
    validTokens.map((token) => ({
      ...payload,
      to: token.expoPushToken,
    })),
  );

  for (const chunk of chunks) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk);
      for (let index = 0; index < tickets.length; index += 1) {
        const ticket = tickets[index];
        if (ticket.status === "error") {
          const detail = ticket.details;
          if (detail?.error === "DeviceNotRegistered") {
            const tokenRecord = validTokens[index];
            if (tokenRecord) {
              await prisma.pushToken.delete({ where: { id: tokenRecord.id } });
            }
          }
          console.error("[notification-worker] push error:", ticket.message);
        }
      }
    } catch (error) {
      console.error("[notification-worker] failed to send push:", error);
    }
  }
}

export async function sendTestPushNotification(userId: string) {
  console.log("sendTestPushNotification", userId);
  const prefsRow = await prisma.userNotificationPreferences.findUnique({
    where: { userId },
  });

  console.log("prefsRow", prefsRow);

  if (!prefsRow?.pushEnabled) {
    throw new Error("PUSH_DISABLED");
  }

  const tokenCount = await prisma.pushToken.count({ where: { userId } });
  console.log("tokenCount", tokenCount);
  if (tokenCount === 0) {
    throw new Error("NO_PUSH_TOKENS");
  }
  console.log("sending push");

  await sendPushToUser(userId, {
    sound: "default",
    title: "Notificación de prueba",
    body: "Si ves esto, las notificaciones push están configuradas correctamente.",
    data: { screen: "/calendario" },
  });

  return { sent: true as const };
}

export async function processUserNotifications(userId: string, now = new Date()) {
  const prefsRow = await prisma.userNotificationPreferences.findUnique({
    where: { userId },
  });

  if (!prefsRow?.pushEnabled) return;

  const tokenCount = await prisma.pushToken.count({ where: { userId } });
  if (tokenCount === 0) return;

  const { nearest, prefs } = await loadUserReminderData(userId);
  if (!nearest) return;

  const scheduled = buildScheduledNotifications(nearest, prefs);

  for (const notification of scheduled) {
    if (!isWithinWindow(notification.sendAt, now)) continue;

    const alreadySent = await hasDelivery(
      userId,
      notification.kind,
      notification.anchorReminderId,
    );
    if (alreadySent) continue;

    await sendPushToUser(userId, {
      sound: "default",
      title: notification.title,
      body: notification.body,
      data: { screen: "/calendario" },
    });

    await recordDelivery(
      userId,
      notification.kind,
      notification.anchorReminderId,
      notification.anchorDate,
    );

    console.log(
      `[notification-worker] sent ${notification.kind} to user ${userId} for ${notification.anchorReminderId}`,
    );
  }
}

export async function runNotificationWorkerCycle(now = new Date()) {
  const users = await prisma.userNotificationPreferences.findMany({
    where: { pushEnabled: true },
    select: { userId: true },
  });

  for (const { userId } of users) {
    try {
      await processUserNotifications(userId, now);
    } catch (error) {
      console.error(`[notification-worker] error for user ${userId}:`, error);
    }
  }
}
