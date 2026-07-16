import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  createVehicleSchema,
  updateVehicleSchema,
  vehicleIdSchema,
} from "./vehicle.schemas.js";
import {
  createVehicle,
  deleteVehicle,
  getVehicle,
  listVehicles,
  updateVehicle,
} from "./vehicle.service.js";

export const vehiclesRouter = Router();

vehiclesRouter.use(requireAuth);

vehiclesRouter.get("/", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const vehicles = await listVehicles(req.authUser.id);
  res.json({ vehicles });
});

vehiclesRouter.post("/", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = createVehicleSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const vehicle = await createVehicle(req.authUser.id, parsed.data);
    res.status(201).json({ vehicle });
  } catch (error) {
    if (error instanceof Error && error.message === "LICENSE_PLATE_EXISTS") {
      res.status(409).json({ error: "License plate already registered" });
      return;
    }
    throw error;
  }
});

vehiclesRouter.get("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = vehicleIdSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid vehicle id" });
    return;
  }

  const vehicle = await getVehicle(req.authUser.id, parsed.data.id);

  if (!vehicle) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  res.json({ vehicle });
});

vehiclesRouter.patch("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const idParsed = vehicleIdSchema.safeParse(req.params);

  if (!idParsed.success) {
    res.status(400).json({ error: "Invalid vehicle id" });
    return;
  }

  const parsed = updateVehicleSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const vehicle = await updateVehicle(
      req.authUser.id,
      idParsed.data.id,
      parsed.data,
    );

    if (!vehicle) {
      res.status(404).json({ error: "Vehicle not found" });
      return;
    }

    res.json({ vehicle });
  } catch (error) {
    if (error instanceof Error && error.message === "LICENSE_PLATE_EXISTS") {
      res.status(409).json({ error: "License plate already registered" });
      return;
    }
    if (error instanceof Error && error.message === "MILEAGE_DECREASE_NOT_ALLOWED") {
      res.status(400).json({
        error: "Mileage cannot be decreased without confirmation",
      });
      return;
    }
    throw error;
  }
});

vehiclesRouter.delete("/:id", async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = vehicleIdSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid vehicle id" });
    return;
  }

  const deleted = await deleteVehicle(req.authUser.id, parsed.data.id);

  if (!deleted) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  res.status(204).send();
});
