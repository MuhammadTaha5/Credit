
import type { Request, Response } from "express";

import {
    createCreditSchema,
    updateCreditSchema,
} from "./credits.validation";

import {
    createCreditEntry,
    getCreditById,
    updateCreditEntry,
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

function getPositiveId(value: string): number | null {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseJsonField(value: unknown): unknown | null {
    if (typeof value !== "string") return null;

    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
}

export async function createCreditController(
    req: Request,
    res: Response
) {
    const temporaryImagePath = req.file?.path;

    try {
        const customerId = getPositiveId(req.params.customerId);

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID",
            });
        }

        const parsedData = parseJsonField(req.body.data);

        if (!parsedData) {
            return res.status(400).json({
                success: false,
                message: "The data field is required and must contain valid JSON",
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
            imageExtension = await validateBillImage(temporaryImagePath);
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
        await deleteTemporaryFile(temporaryImagePath);
    }
}

export async function getCreditController(
    req: Request,
    res: Response
) {
    try {
        const customerId = getPositiveId(req.params.customerId);
        const creditId = getPositiveId(req.params.creditId);

        if (!customerId || !creditId) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer or credit ID",
            });
        }

        const credit = await getCreditById(customerId, creditId);

        return res.status(200).json({
            success: true,
            data: credit,
        });
    } catch (error) {
        return handleError(error, res);
    }
}

export async function updateCreditController(
    req: Request,
    res: Response
) {
    const temporaryImagePath = req.file?.path;

    try {
        const customerId = getPositiveId(req.params.customerId);
        const creditId = getPositiveId(req.params.creditId);

        if (!customerId || !creditId) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer or credit ID",
            });
        }

        const parsedData = parseJsonField(req.body.data);

        if (!parsedData) {
            return res.status(400).json({
                success: false,
                message: "The data field is required and must contain valid JSON",
            });
        }

        const validation = updateCreditSchema.safeParse(parsedData);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        if (temporaryImagePath && validation.data.removeBillImage) {
            return res.status(400).json({
                success: false,
                message: "Cannot upload and remove a bill image in the same request",
            });
        }

        let imageExtension: string | undefined;

        if (temporaryImagePath) {
            imageExtension = await validateBillImage(temporaryImagePath);
        }

        const userId = req.authUser?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const credit = await updateCreditEntry(
            customerId,
            creditId,
            validation.data,
            userId,
            req.ip ?? null,
            temporaryImagePath,
            imageExtension
        );

        return res.status(200).json({
            success: true,
            message: "Credit entry updated successfully",
            data: credit,
        });
    } catch (error) {
        return handleError(error, res);
    } finally {
        await deleteTemporaryFile(temporaryImagePath);
    }
}

export async function getCreditImageController(
    req: Request,
    res: Response
) {
    try {
        const customerId = getPositiveId(req.params.customerId);
        const creditId = getPositiveId(req.params.creditId);

        if (!customerId || !creditId) {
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
