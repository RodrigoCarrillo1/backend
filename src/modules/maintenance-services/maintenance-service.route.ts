import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  createMaintenanceServiceSchema,
  listMaintenanceServicesQuerySchema,
  maintenanceServiceIdSchema,
  updateMaintenanceServiceSchema,
} from "./maintenance-service.schemas.js";
import {
  createMaintenanceService,
  deleteMaintenanceService,
  getMaintenanceService,
  getVehicleServiceSummary,
  listMaintenanceServices,
  updateMaintenanceService,
} from "./maintenance-service.service.js";

export const maintenanceServicesRouter = Router();

maintenanceServicesRouter.use(requireAuth);

maintenanceServicesRouter.get("/", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = listMaintenanceServicesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid query",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const services = await listMaintenanceServices(req.authUser.id, parsed.data);
  res.json({ services });
});

maintenanceServicesRouter.get("/summary/:vehicleId", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const vehicleId = req.params.vehicleId?.trim();
  if (!vehicleId) {
    res.status(400).json({ error: "Invalid vehicle id" });
    return;
  }

  const summary = await getVehicleServiceSummary(req.authUser.id, vehicleId);
  if (!summary) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  res.json({ summary });
});

maintenanceServicesRouter.post("/", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = createMaintenanceServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const service = await createMaintenanceService(req.authUser.id, parsed.data);
    res.status(201).json({ service });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "VEHICLE_NOT_FOUND") {
        res.status(404).json({ error: "Vehicle not found" });
        return;
      }
      if (error.message === "FUTURE_SERVICE_DATE") {
        res.status(400).json({ error: "Service date cannot be in the future" });
        return;
      }
    }
    throw error;
  }
});

maintenanceServicesRouter.get("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = maintenanceServiceIdSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid service id" });
    return;
  }

  const service = await getMaintenanceService(req.authUser.id, parsed.data.id);
  if (!service) {
    res.status(404).json({ error: "Service not found" });
    return;
  }

  res.json({ service });
});

maintenanceServicesRouter.patch("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const idParsed = maintenanceServiceIdSchema.safeParse(req.params);
  if (!idParsed.success) {
    res.status(400).json({ error: "Invalid service id" });
    return;
  }

  const parsed = updateMaintenanceServiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const service = await updateMaintenanceService(
      req.authUser.id,
      idParsed.data.id,
      parsed.data,
    );

    if (!service) {
      res.status(404).json({ error: "Service not found" });
      return;
    }

    res.json({ service });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "VEHICLE_NOT_FOUND") {
        res.status(404).json({ error: "Vehicle not found" });
        return;
      }
      if (error.message === "FUTURE_SERVICE_DATE") {
        res.status(400).json({ error: "Service date cannot be in the future" });
        return;
      }
      if (error.message === "CUSTOM_TYPE_REQUIRED") {
        res.status(400).json({ error: "Custom type label is required for OTHER" });
        return;
      }
    }
    throw error;
  }
});

maintenanceServicesRouter.delete("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = maintenanceServiceIdSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid service id" });
    return;
  }

  const deleted = await deleteMaintenanceService(req.authUser.id, parsed.data.id);
  if (!deleted) {
    res.status(404).json({ error: "Service not found" });
    return;
  }

  res.status(204).send();
});
