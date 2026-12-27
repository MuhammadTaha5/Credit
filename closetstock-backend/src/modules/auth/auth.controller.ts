
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import { env } from '../../config/env';
import { loginSchema } from './auth.validation';
import { loginUser } from './auth.service';
import { changePasswordSchema } from "./auth.validation";
import { changeUserPassword } from "./change-password.service";

const COOKIE_NAME = 'access_token';

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' as const : 'lax' as const,
  path: '/',
};

export async function login(req: Request, res: Response) {
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: 'Invalid login details',
      errors: validation.error.flatten().fieldErrors,
    });
  }

  try {
    const result = await loginUser(validation.data);

    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password',
      });
    }

    const decoded = jwt.decode(result.accessToken);

    const maxAge =
      decoded &&
        typeof decoded !== 'string' &&
        decoded.exp
        ? Math.max(0, decoded.exp * 1000 - Date.now())
        : 15 * 60 * 1000;

    res.cookie(COOKIE_NAME, result.accessToken, {
      ...cookieOptions,
      maxAge,
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      message: 'An unexpected error occurred',
    });
  }
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(COOKIE_NAME, cookieOptions);

  return res.status(200).json({
    success: true,
    message: 'Logout successful',
  });
}

export function getMe(req: Request, res: Response) {
  return res.status(200).json({
    success: true,
    data: {
      user: req.authUser,
    },
  });
}

export async function changePassword(req: Request, res: Response) {
  const validation = changePasswordSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Password validation failed",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const result = await changeUserPassword(
      req.authUser.id,
      validation.data
    );

    switch (result.status) {
      case "NOT_FOUND":
        return res.status(404).json({
          success: false,
          message: "User account not found",
        });

      case "INVALID_CURRENT_PASSWORD":
        return res.status(401).json({
          success: false,
          message: "Current password is incorrect",
        });

      case "SAME_PASSWORD":
        return res.status(400).json({
          success: false,
          message: "New password must be different from current password",
        });

      case "SUCCESS":
        // Clear the current login cookie so the user signs in again.
        res.clearCookie("access_token", cookieOptions);

        return res.status(200).json({
          success: true,
          message: "Password changed successfully. Please log in again.",
        });
    }
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to change password. Please try again later.",
    });
  }
}
