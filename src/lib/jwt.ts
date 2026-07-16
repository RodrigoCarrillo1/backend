import jwt from "jsonwebtoken";
import { env } from "./env.js";

type AccessPayload = {
  sub: string;
  email: string;
};

type RefreshPayload = {
  sub: string;
  tokenId: string;
  deviceId: string;
};

export function signAccessToken(payload: AccessPayload) {
  const expiresIn = env.jwtAccessTtl as jwt.SignOptions["expiresIn"];
  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn,
  });
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, env.jwtAccessSecret) as AccessPayload & jwt.JwtPayload;
}

export function signRefreshToken(payload: RefreshPayload) {
  const expiresIn = env.jwtRefreshTtl as jwt.SignOptions["expiresIn"];
  return jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn,
  });
}

export function verifyRefreshToken(token: string) {
  return jwt.verify(token, env.jwtRefreshSecret) as RefreshPayload & jwt.JwtPayload;
}
