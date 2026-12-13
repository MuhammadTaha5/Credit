import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRoles } from "../../middleware/role.middleware";

import {
    createCustomerController,
    getCustomerDetailsController,
    getCustomerSummaryController,
    getCustomersController,
} from "./customers.controller";

const router = Router();

router.use(authenticate);

// All authenticated roles can view customers.
router.use(authorizeRoles("admin", "superadmin", "user"));

router.get("/summary", getCustomerSummaryController);
router.get("/", getCustomersController);
router.get("/:id", getCustomerDetailsController);

// Only Admin and Superadmin can create customers.
router.post(
    "/",
    authorizeRoles("admin", "superadmin"),
    createCustomerController
);

export default router;