import { Router } from "express";

import {
    createPaymentsController,
} from "./payments.controller";
import {
    getPaymentProofController
} from "./payments.controller"

import {
    uploadPaymentProofs,
} from "./payments.upload";

const router = Router();

// POST /:customerId/payments
// All authenticated roles can create payments.
router.post(
    "/:customerId/payments",
    uploadPaymentProofs,
    createPaymentsController
);
router.get(
    "/:customerId/payments/:paymentId/image",
    getPaymentProofController
);

export default router;