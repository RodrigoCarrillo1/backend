import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  deletePushTokenSchema,
  registerPushTokenSchema,
} from "./notifications.schemas.js";
import {
  deletePushToken,
  registerPushToken,
  sendTestPushNotification,
} from "./notifications.service.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.post("/push-token", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = registerPushTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const token = await registerPushToken(req.authUser.id, parsed.data);
    res.status(201).json({ token });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_PUSH_TOKEN") {
      res.status(400).json({ error: "Invalid Expo push token" });
      return;
    }
    throw error;
  }
});

notificationsRouter.delete("/push-token", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = deletePushTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  await deletePushToken(req.authUser.id, parsed.data);
  res.status(204).send();
});

notificationsRouter.post("/test", async (req, res) => {
  console.log("test push notification request");
  if (!req.authUser?.id) {
    console.log("unauthorized");
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    console.log("sending test push notification");
    const result = await sendTestPushNotification(req.authUser.id);
    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "PUSH_DISABLED") {
      console.log("push notifications disabled");
      res.status(400).json({ error: "Push notifications disabled" });
      return;
    }
    if (error instanceof Error && error.message === "NO_PUSH_TOKENS") {
      console.log("no push tokens registered");
      res.status(400).json({ error: "No push tokens registered" });
      return;
    }
    console.error("error sending test push notification", error);
    throw error;
  }
});
