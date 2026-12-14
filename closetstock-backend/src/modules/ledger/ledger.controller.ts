import type { Request, Response } from "express";

import {
    ledgerParamsSchema,
    ledgerQuerySchema,
} from "./ledger.validation";

import {
    getCustomerLedger,
    LedgerNotFoundError,
} from "./ledger.service";

export async function getCustomerLedgerController(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const paramsResult = ledgerParamsSchema.safeParse(req.params);

        if (!paramsResult.success) {
            res.status(400).json({
                success: false,
                message: "Invalid customer ID",
                errors: paramsResult.error.flatten().fieldErrors,
            });
            return;
        }

        const queryResult = ledgerQuerySchema.safeParse(req.query);

        if (!queryResult.success) {
            res.status(400).json({
                success: false,
                message: "Invalid ledger query parameters",
                errors: queryResult.error.flatten().fieldErrors,
            });
            return;
        }

        const customerId = paramsResult.data.customerId;

        const ledger = await getCustomerLedger(
            customerId,
            queryResult.data
        );

        res.status(200).json({
            success: true,
            message: "Customer ledger retrieved successfully",
            data: ledger,
        });
    } catch (error) {
        if (error instanceof LedgerNotFoundError) {
            res.status(404).json({
                success: false,
                message: error.message,
            });
            return;
        }

        console.error("Get customer ledger error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve customer ledger",
        });
    }
}