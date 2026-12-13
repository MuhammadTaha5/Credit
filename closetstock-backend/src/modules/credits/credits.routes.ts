
import { Router } from "express";

import {
    createCreditController,
    getCreditImageController,
} from "./credits.controller";

import { uploadBillImage } from "./credits.upload";

const router = Router();

// POST /api/v1/customers/:customerId/credits
router.post(
    "/:customerId/credits",
    uploadBillImage,
    createCreditController
);

// GET /api/v1/customers/:customerId/credits/:creditId/image
router.get(
    "/:customerId/credits/:creditId/image",
    getCreditImageController
);

export default router;
