
import { Router } from "express";

import creditsRoutes from "./credits/credits.routes";
//import paymentsRoutes from "./payments/payments.routes";

const router = Router();

router.use("/reports/credits", creditsRoutes);
//router.use("/reports/payments", paymentsRoutes);

export default router;
