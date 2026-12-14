
import type { Request, Response } from "express";
import { ZodError } from "zod";

import { bulkCreditRequestSchema } from "./bulk-credits.validation";

import {
    BulkCreditServiceError,
    createBulkCreditEntries,
    validateBulkCreditEntries,
} from "./bulk-credits.service";

function handleError(error: unknown, res: Response) {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.flatten().fieldErrors,
        });
    }

    if (error instanceof BulkCreditServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Bulk credit API error:", error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

export async function validateBulkCreditsController(
    req: Request,
    res: Response
) {
    try {
        const validation = bulkCreditRequestSchema.safeParse(req.body);

        if (!validation.success) {
            return handleError(validation.error, res);
        }

        const result = await validateBulkCreditEntries(validation.data);

        return res.status(200).json({
            success: true,
            message: "Bulk credit rows validated successfully",
            data: result,
        });
    } catch (error) {
        return handleError(error, res);
    }
}

export async function createBulkCreditsController(
    req: Request,
    res: Response
) {
    try {
        const validation = bulkCreditRequestSchema.safeParse(req.body);

        if (!validation.success) {
            return handleError(validation.error, res);
        }

        // Match the existing authentication middleware.
        const userId = req.authUser?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const result = await createBulkCreditEntries(
            validation.data,
            userId,
            req.ip ?? null
        );

        return res.status(201).json({
            success: true,
            message: "Bulk credit entries created successfully",
            data: result,
        });
    } catch (error) {
        return handleError(error, res);
    }
}
