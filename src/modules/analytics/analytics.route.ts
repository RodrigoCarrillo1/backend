import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { maintenanceAnalyticsQuerySchema } from "./analytics.schemas.js";
import { getMaintenanceAnalytics } from "./analytics.service.js";

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get("/maintenance", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = maintenanceAnalyticsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid query",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const analytics = await getMaintenanceAnalytics(req.authUser.id, parsed.data);
  res.json({ analytics });
});
