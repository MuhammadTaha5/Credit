
import { Router } from "express";
import { authenticate } from "../../../middleware/auth.middleware";

import {
    getPaymentReportController,
} from "./payments.controller";

const router = Router();

router.get(
    "/",
    authenticate,
    getPaymentReportController
);

export default router;
