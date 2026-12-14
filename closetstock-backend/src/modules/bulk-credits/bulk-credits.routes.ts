import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRoles } from "../../middleware/role.middleware";

import {
    validateBulkCreditsController,
    createBulkCreditsController,
} from "./bulk-credits.controller";

import {
    downloadBulkCreditTemplateController,
    previewBulkCreditExcelController,
} from "./bulk-credits.excel.controller";

import { uploadBulkCreditExcel } from "./bulk-credits.upload";

const router = Router();

router.use(authenticate);
router.use(authorizeRoles("admin", "superadmin", "user"));

// Excel endpoints
router.get("/bulk/template", downloadBulkCreditTemplateController);
router.post(
    "/bulk/preview",
    uploadBulkCreditExcel,
    previewBulkCreditExcelController
);

// Manual bulk endpoints
router.post("/bulk/validate", validateBulkCreditsController);
router.post("/bulk", createBulkCreditsController);

export default router;