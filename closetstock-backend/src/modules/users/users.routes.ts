import { Router } from "express";
import { getAllUsers } from "./users.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRoles } from "../../middleware/role.middleware";

const router = Router();

router.get(
    "/",
    authenticate,
    authorizeRoles("superadmin", "admin"),
    getAllUsers
);

export default router;