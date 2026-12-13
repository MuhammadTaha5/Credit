
import { Router } from "express";

import {
    getAllUsers,
    getUserDetails,
    updateUserDetails,
    updateUserRole,
    updateUserPassword,
    updateUserAccountStatus,
    createNewUser,
} from "./users.controller";

import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRoles } from "../../middleware/role.middleware";

const router = Router();

// All routes require authentication.
router.use(authenticate);

// Admin and Superadmin can view users.
router.get(
    "/",
    authorizeRoles("superadmin", "admin"),
    getAllUsers
);
// Superadmin only: create a new user.
router.post(
    "/",
    authorizeRoles("superadmin"),
    createNewUser
);

router.get(
    "/:id",
    authorizeRoles("superadmin", "admin"),
    getUserDetails
);

// Superadmin-only account management.
router.patch(
    "/:id",
    authorizeRoles("superadmin"),
    updateUserDetails
);

router.patch(
    "/:id/role",
    authorizeRoles("superadmin"),
    updateUserRole
);

router.patch(
    "/:id/password",
    authorizeRoles("superadmin"),
    updateUserPassword
);

router.patch(
    "/:id/status",
    authorizeRoles("superadmin"),
    updateUserAccountStatus
);


export default router;
