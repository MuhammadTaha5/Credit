import { Router } from "express";
import { getCustomerLedgerController } from "./ledger.controller";

const router = Router();

router.get("/:customerId/ledger", getCustomerLedgerController);

export default router;