import { z } from "zod";

const passwordRule =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,72}$/;

export const signupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z
    .string()
    .regex(
      passwordRule,
      "Password must include upper, lower, number and symbol.",
    ),
  displayName: z.string().trim().min(2).max(80).optional(),
  deviceId: z.string().trim().min(3).max(255),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  deviceId: z.string().trim().min(3).max(255),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
  deviceId: z.string().trim().min(3).max(255),
});

export const logoutSchema = refreshSchema;
