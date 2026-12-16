import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";

import {
    getCreditReportController,
} from "./reports.controller";

const router = Router();

router.get(
    "/reports/credits",
    authenticate,
    getCreditReportController
);

export default router;