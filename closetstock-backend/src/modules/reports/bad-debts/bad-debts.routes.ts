import { Router } from "express";
import { authenticate } from "../../../middleware/auth.middleware";
import { getBadDebtsReportController } from "./bad-debts.controller";

const router = Router();

router.get("/", authenticate, getBadDebtsReportController);

export default router;