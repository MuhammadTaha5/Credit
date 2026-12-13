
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

// Both Admin and Superadmin can access customer management.
router.use(authorizeRoles("admin", "superadmin"));

router.get("/summary", getCustomerSummaryController);
router.get("/", getCustomersController);
router.get("/:id", getCustomerDetailsController);
router.post("/", createCustomerController);

export default router;
