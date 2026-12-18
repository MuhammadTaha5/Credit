
import { Router } from "express";

import creditsRoutes from "./credits/credits.routes";
import paymentsRoutes from "./payments/payments.routes";
import badDebtsRoutes from "./bad-debts/bad-debts.routes";
const router = Router();

router.use("/reports/credits", creditsRoutes);
router.use("/reports/payments", paymentsRoutes);
router.use("/reports/bad-debts", badDebtsRoutes);
export default router;
