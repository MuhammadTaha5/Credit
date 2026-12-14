
import type { Request, Response } from "express";

import {
    createPaymentsSchema,
} from "./payments.validation";

import {
    createPayments,
    PaymentServiceError,
} from "./payments.service";

import {
    validatePaymentProof,
    deleteTemporaryPaymentProof,
} from "./payments.upload";
import {
    getPaymentProofFile,
    PaymentProofNotFoundError,
} from "./payments.service";

function getUploadedFiles(req: Request): Express.Multer.File[] {
    return (req.files ?? []) as Express.Multer.File[];
}

function parseJsonField(value: unknown): unknown {
    if (typeof value !== "string") {
        throw new Error("The multipart request must include a JSON 'data' field");
    }

    try {
        return JSON.parse(value);
    } catch {
        throw new Error("The 'data' field contains invalid JSON");
    }
}

function handleError(error: unknown, res: Response) {
    if (error instanceof PaymentServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Payment error:", error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred while processing payments",
    });
}

export async function createPaymentsController(
    req: Request,
    res: Response
) {
    const files = getUploadedFiles(req);

    try {
        const customerId = Number(req.params.customerId);
        const userId = req.authUser?.id;

        if (
            !Number.isSafeInteger(customerId) ||
            customerId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID",
            });
        }

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const parsedJson = parseJsonField(req.body.data);
        const validation = createPaymentsSchema.safeParse(parsedJson);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Payment validation failed",
                errors: validation.error.flatten(),
            });
        }

        const data = validation.data;

        // Match uploaded files with their multipart field names.
        const proofFiles = new Map<
            string,
            { tempPath: string; extension: string }
        >();

        for (const file of files) {
            if (proofFiles.has(file.fieldname)) {
                return res.status(400).json({
                    success: false,
                    message: `Duplicate proof upload: ${file.fieldname}`,
                });
            }

            let extension: string;

            try {
                extension = await validatePaymentProof(file.path);
            } catch (error) {
                return res.status(400).json({
                    success: false,
                    message: error instanceof Error
                        ? error.message
                        : "Invalid payment proof image",
                });
            }

            proofFiles.set(file.fieldname, {
                tempPath: file.path,
                extension,
            });
        }

        const result = await createPayments({
            customerId,
            userId,
            ipAddress: req.ip,
            data,
            proofFiles,
        });

        return res.status(201).json({
            success: true,
            message: "Payments created and allocated successfully",
            data: result,
        });
    } catch (error) {
        return handleError(error, res);
    } finally {
        // Safe even when the service has already moved the files.
        await Promise.all(
            files.map((file) =>
                deleteTemporaryPaymentProof(file.path)
            )
        );
    }
}
export async function getPaymentProofController(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const customerId = Number(req.params.customerId);
        const paymentId = Number(req.params.paymentId);

        if (
            !Number.isInteger(customerId) ||
            customerId <= 0 ||
            !Number.isInteger(paymentId) ||
            paymentId <= 0
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid customer or payment ID",
            });
            return;
        }

        const imagePath = await getPaymentProofFile(
            customerId,
            paymentId
        );

        res.sendFile(
            imagePath,
            {
                headers: {
                    "Cache-Control": "private, no-store",
                    "X-Content-Type-Options": "nosniff",
                },
            },
            (error) => {
                if (error && !res.headersSent) {
                    res.status(404).json({
                        success: false,
                        message: "Payment proof image could not be retrieved",
                    });
                }
            }
        );
    } catch (error) {
        if (error instanceof PaymentProofNotFoundError) {
            res.status(404).json({
                success: false,
                message: error.message,
            });
            return;
        }

        console.error("Get payment proof error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                message: "Failed to retrieve payment proof image",
            });
        }
    }
}