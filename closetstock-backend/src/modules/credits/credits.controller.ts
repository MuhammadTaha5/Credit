
import type { Request, Response } from "express";

import { createCreditSchema } from "./credits.validation";
import {
    createCreditEntry,
    getCreditImagePath,
    CreditServiceError,
} from "./credits.service";

import {
    validateBillImage,
    deleteTemporaryFile,
} from "./credits.upload";

function handleError(error: unknown, res: Response) {
    if (error instanceof CreditServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Credit API error:", error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

export async function createCreditController(
    req: Request,
    res: Response
) {
    const temporaryImagePath = req.file?.path;

    try {
        const customerId = Number(req.params.customerId);

        if (!Number.isSafeInteger(customerId) || customerId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID",
            });
        }

        if (typeof req.body.data !== "string") {
            return res.status(400).json({
                success: false,
                message: "The data field is required and must contain JSON",
            });
        }

        let parsedData: unknown;

        try {
            parsedData = JSON.parse(req.body.data);
        } catch {
            return res.status(400).json({
                success: false,
                message: "Invalid JSON in data field",
            });
        }

        const validation = createCreditSchema.safeParse(parsedData);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        let imageExtension: string | undefined;

        if (temporaryImagePath) {
            try {
                imageExtension = await validateBillImage(
                    temporaryImagePath
                );
            } catch (error) {
                return res.status(400).json({
                    success: false,
                    message: error instanceof Error
                        ? error.message
                        : "Invalid bill image",
                });
            }
        }

        const credit = await createCreditEntry(
            customerId,
            validation.data,
            temporaryImagePath,
            imageExtension
        );

        return res.status(201).json({
            success: true,
            message: "Credit entry created successfully",
            data: credit,
        });
    } catch (error) {
        return handleError(error, res);
    } finally {
        // Safe even if the service already moved the file.
        await deleteTemporaryFile(temporaryImagePath);
    }
}

export async function getCreditImageController(
    req: Request,
    res: Response
) {
    try {
        const customerId = Number(req.params.customerId);
        const creditId = Number(req.params.creditId);

        if (
            !Number.isSafeInteger(customerId) ||
            customerId <= 0 ||
            !Number.isSafeInteger(creditId) ||
            creditId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer or credit ID",
            });
        }

        const imagePath = await getCreditImagePath(
            customerId,
            creditId
        );

        return res.sendFile(imagePath);
    } catch (error) {
        return handleError(error, res);
    }
}
