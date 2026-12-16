
import { Router } from "express";
import { authenticate } from "../../../middleware/auth.middleware";

import {
    getCreditReportController,
    getCreditEntriesReportController,
} from "./credits.controller";

const router = Router();

// Credit Summary Report
router.get(
    "/",
    authenticate,
    getCreditReportController
);

// Credit Entries Detail Report
router.get(
    "/entries",
    authenticate,
    getCreditEntriesReportController
);

export default router;
