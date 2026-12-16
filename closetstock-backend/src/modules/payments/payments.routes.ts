import { Router } from "express";

import {
    createPaymentsController,
    previewBulkPaymentsController,
    confirmBulkPaymentsController,
    getPaymentProofController,
    downloadBulkPaymentTemplateController,
    importBulkPaymentsExcelController,
} from "./payments.controller";
import { uploadPaymentExcel } from "./payments.excel.upload";

import { uploadPaymentProofs } from "./payments.upload";
import { authenticate } from "../../middleware/auth.middleware";

const router = Router();

// Single customer payments
router.post(
    "/:customerId/payments",
    authenticate,
    uploadPaymentProofs,
    createPaymentsController
);

router.get(
    "/:customerId/payments/:paymentId/image",
    authenticate,
    getPaymentProofController
);

// Bulk payment preview — authenticated
router.post(
    "/payments/bulk/preview",
    authenticate,
    uploadPaymentProofs,
    previewBulkPaymentsController
);

// Bulk payment confirmation — authenticated
router.post(
    "/payments/bulk/confirm",
    authenticate,
    uploadPaymentProofs,
    confirmBulkPaymentsController
);
// Bulk payment Excel template
router.get(
    "/payments/bulk/template",
    authenticate,
    downloadBulkPaymentTemplateController
);

// Import and validate Excel payments
router.post(
    "/payments/bulk/import",
    authenticate,
    uploadPaymentExcel,
    importBulkPaymentsExcelController
);

export default router;