import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRoles } from "../../middleware/role.middleware";
import creditsRoutes from "../credits/credits.routes";
import paymentsRoutes from "../payments/payments.routes";
import ledgerRoutes from "../ledger/ledger.routes";
import {
    createCustomerController,
    getCustomerDetailsController,
    getCustomerSummaryController,
    getCustomersController,
    updateOpeningBalanceController,
    createCustomerDiscountController
} from "./customers.controller";
const router = Router();

router.use(authenticate);
router.use(authorizeRoles("admin", "superadmin", "user"));

router.get("/summary", getCustomerSummaryController);
router.get("/", getCustomersController);

// Credit routes
router.use(creditsRoutes);
// Payment routes
router.use(paymentsRoutes);
router.use(ledgerRoutes);
router.get("/:id", getCustomerDetailsController);

router.post(
    "/",
    authorizeRoles("admin", "superadmin"),
    createCustomerController
);
router.patch(
    "/:id/opening-balance",
    authorizeRoles("superadmin"),
    updateOpeningBalanceController
);
router.post(
    "/:id/discount",
    authorizeRoles("superadmin"),
    createCustomerDiscountController,
);

export default router;