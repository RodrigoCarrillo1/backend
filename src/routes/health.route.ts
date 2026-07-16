import { Router } from "express";
import { prisma } from "../lib/prisma.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "ok",
      timestamp,
      database: "connected",
    });
  } catch {
    res.status(503).json({
      status: "degraded",
      timestamp,
      database: "disconnected",
    });
  }
});
