import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { updateNotificationPreferencesSchema } from "./notifications.schemas.js";
import {
  getOrCreateNotificationPreferences,
  updateNotificationPreferences,
} from "./notifications.service.js";

export const userPreferencesRouter = Router();

userPreferencesRouter.use(requireAuth);

userPreferencesRouter.get("/me/notification-preferences", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const preferences = await getOrCreateNotificationPreferences(req.authUser.id);
  res.json({ preferences });
});

userPreferencesRouter.patch("/me/notification-preferences", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = updateNotificationPreferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const preferences = await updateNotificationPreferences(req.authUser.id, parsed.data);
  res.json({ preferences });
});
