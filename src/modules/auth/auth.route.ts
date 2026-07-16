import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { loginSchema, logoutSchema, refreshSchema, signupSchema } from "./auth.schemas.js";
import { getMe, login, logout, refresh, signup } from "./auth.service.js";

export const authRouter = Router();

const authRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
});

authRouter.post("/signup", authRateLimit, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const session = await signup({
      ...parsed.data,
      userAgent: req.header("user-agent"),
    });
    res.status(201).json(session);
  } catch {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

authRouter.post("/login", authRateLimit, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const session = await login({
      ...parsed.data,
      userAgent: req.header("user-agent"),
    });
    res.json(session);
  } catch {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

authRouter.post("/refresh", async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const session = await refresh(parsed.data);
    res.json(session);
  } catch {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

authRouter.post("/logout", async (req, res) => {
  const parsed = logoutSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid payload",
      issues: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    await logout(parsed.data);
    res.status(204).send();
  } catch {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

authRouter.get("/me", requireAuth, async (req, res) => {
  if (!req.authUser?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const me = await getMe(req.authUser.id);
    res.json(me);
  } catch {
    res.status(404).json({ error: "User not found" });
  }
});
