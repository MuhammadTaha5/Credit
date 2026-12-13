
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import { env } from "../config/env";
import { prisma } from "../config/prisma";

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = req.cookies?.access_token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  let decoded: string | jwt.JwtPayload;

  // Verify the JWT separately from database operations.
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  if (typeof decoded === "string" || !decoded.sub) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
  }

  const userId = Number(decoded.sub);

  if (!Number.isSafeInteger(userId) || userId < 0) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
  }

  try {
    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        full_name: true,
        role: true,
        is_active: true,
      },
    });

    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: "Account is unavailable",
      });
    }

    // Use the current database role, not the JWT role.
    req.authUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    };

    return next();
  } catch (error) {
    console.error("Authentication database error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to authenticate request",
    });
  }
}
