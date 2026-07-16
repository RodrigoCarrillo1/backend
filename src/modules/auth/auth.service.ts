import { prisma } from "../../lib/prisma.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../lib/jwt.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { sha256 } from "../../lib/token-hash.js";

type PublicUser = {
  id: string;
  email: string;
  displayName: string | null;
  isActive: boolean;
};

type SessionPayload = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresIn: string;
  lastOnlineAt: string;
};

const ACCESS_TOKEN_EXPIRES_IN = "15m";
const REFRESH_TOKEN_EXPIRES_IN = "30d";

function toPublicUser(user: {
  id: string;
  email: string;
  displayName: string | null;
  isActive: boolean;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
  };
}

async function createSession(params: {
  userId: string;
  email: string;
  displayName: string | null;
  isActive: boolean;
  deviceId: string;
  userAgent?: string;
}) {
  const tokenRow = await prisma.refreshToken.create({
    data: {
      userId: params.userId,
      tokenHash: "pending",
      deviceId: params.deviceId,
      userAgent: params.userAgent,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    },
  });

  const refreshToken = signRefreshToken({
    sub: params.userId,
    tokenId: tokenRow.id,
    deviceId: params.deviceId,
  });

  const accessToken = signAccessToken({
    sub: params.userId,
    email: params.email,
  });

  await prisma.refreshToken.update({
    where: { id: tokenRow.id },
    data: { tokenHash: sha256(refreshToken) },
  });

  const sessionPayload: SessionPayload = {
    user: {
      id: params.userId,
      email: params.email,
      displayName: params.displayName,
      isActive: params.isActive,
    },
    accessToken,
    refreshToken,
    accessTokenExpiresIn: ACCESS_TOKEN_EXPIRES_IN,
    refreshTokenExpiresIn: REFRESH_TOKEN_EXPIRES_IN,
    lastOnlineAt: new Date().toISOString(),
  };

  return sessionPayload;
}

export async function signup(input: {
  email: string;
  password: string;
  displayName?: string;
  deviceId: string;
  userAgent?: string;
}) {
  const existing = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
  });

  if (existing) {
    throw new Error("Invalid credentials");
  }

  const user = await prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      passwordHash: await hashPassword(input.password),
      displayName: input.displayName,
      lastLoginAt: new Date(),
    },
  });

  return createSession({
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
    deviceId: input.deviceId,
    userAgent: input.userAgent,
  });
}

export async function login(input: {
  email: string;
  password: string;
  deviceId: string;
  userAgent?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
  });

  if (!user || !user.isActive) {
    throw new Error("Invalid credentials");
  }

  const valid = await verifyPassword(user.passwordHash, input.password);

  if (!valid) {
    throw new Error("Invalid credentials");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return createSession({
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
    deviceId: input.deviceId,
    userAgent: input.userAgent,
  });
}

export async function refresh(input: { refreshToken: string; deviceId: string }) {
  const payload = verifyRefreshToken(input.refreshToken);
  const tokenHash = sha256(input.refreshToken);
  const tokenId = payload.tokenId;

  const record = await prisma.refreshToken.findFirst({
    where: {
      id: tokenId,
      tokenHash,
      deviceId: input.deviceId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });

  if (!record || !record.user.isActive) {
    throw new Error("Invalid credentials");
  }

  await prisma.refreshToken.update({
    where: { id: record.id },
    data: { revokedAt: new Date() },
  });

  return createSession({
    userId: record.user.id,
    email: record.user.email,
    displayName: record.user.displayName,
    isActive: record.user.isActive,
    deviceId: input.deviceId,
  });
}

export async function logout(input: { refreshToken: string; deviceId: string }) {
  const payload = verifyRefreshToken(input.refreshToken);
  const tokenHash = sha256(input.refreshToken);

  await prisma.refreshToken.updateMany({
    where: {
      id: payload.tokenId,
      tokenHash,
      deviceId: input.deviceId,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  return { ok: true };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      isActive: true,
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  return toPublicUser(user);
}
