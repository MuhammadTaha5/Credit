
import { Router } from "express";

import { authorizeRoles } from "../../middleware/role.middleware";

import {
    createCreditController,
    getCreditController,
    updateCreditController,
    getCreditImageController,
} from "./credits.controller";

import { uploadBillImage } from "./credits.upload";

const router = Router();

// POST /:customerId/credits
// All authenticated roles can create credit entries.
router.post(
    "/:customerId/credits",
    uploadBillImage,
    createCreditController
);

// GET /:customerId/credits/:creditId
// All authenticated roles can view a single credit.
router.get(
    "/:customerId/credits/:creditId",
    getCreditController
);

// PATCH /:customerId/credits/:creditId
// Only Superadmin can edit credit entries.
router.patch(
    "/:customerId/credits/:creditId",
    authorizeRoles("superadmin"),
    uploadBillImage,
    updateCreditController
);

// GET /:customerId/credits/:creditId/image
// All authenticated roles can view the bill image.
router.get(
    "/:customerId/credits/:creditId/image",
    getCreditImageController
);

export default router;
