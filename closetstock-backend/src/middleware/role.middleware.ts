
import type { RequestHandler } from 'express';
import type { UserRole } from '../types/express';

export function authorizeRoles(...allowedRoles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this resource',
      });
    }

    next();
  };
}
