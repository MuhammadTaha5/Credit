
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import { env } from '../../config/env';
import { loginSchema } from './auth.validation';
import { loginUser } from './auth.service';

const COOKIE_NAME = 'access_token';

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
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
