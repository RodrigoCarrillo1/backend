import { Router } from "express";
import { healthRouter } from "./health.route.js";
import { authRouter } from "../modules/auth/auth.route.js";
import { vehiclesRouter } from "../modules/vehicles/vehicle.route.js";
import { maintenanceServicesRouter } from "../modules/maintenance-services/maintenance-service.route.js";
import { notificationsRouter } from "../modules/notifications/notifications.route.js";
import { userPreferencesRouter } from "../modules/notifications/user-preferences.route.js";
import { analyticsRouter } from "../modules/analytics/analytics.route.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/vehicles", vehiclesRouter);
apiRouter.use("/maintenance-services", maintenanceServicesRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/users", userPreferencesRouter);
apiRouter.use("/analytics", analyticsRouter);
