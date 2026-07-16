import { runNotificationWorkerCycle } from "../modules/notifications/notifications.service.js";

const WORKER_INTERVAL_MS = 15 * 60 * 1000;

let intervalHandle: ReturnType<typeof setInterval> | null = null;

export function startNotificationWorker() {
  if (intervalHandle) return;

  console.log("[notification-worker] starting (every 15 minutes)");

  void runNotificationWorkerCycle().catch((error) => {
    console.error("[notification-worker] initial cycle failed:", error);
  });

  intervalHandle = setInterval(() => {
    void runNotificationWorkerCycle().catch((error) => {
      console.error("[notification-worker] cycle failed:", error);
    });
  }, WORKER_INTERVAL_MS);
}

export function stopNotificationWorker() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
