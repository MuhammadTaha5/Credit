
import type { Request, Response } from "express";

import {
    createPaymentsSchema,
} from "./payments.validation";
import { bulkPaymentsSchema } from "./payments.validation";

import {
    generateBulkPaymentTemplate,
    parseBulkPaymentExcel,
} from "./payments.excel.service";

import { deleteTemporaryExcel } from "./payments.excel.upload";

import {
    validatePaymentProof,
    deleteTemporaryPaymentProof,
} from "./payments.upload";
import {
    createPayments,
    previewBulkPayments,
    confirmBulkPayments,
    PaymentServiceError,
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


export async function previewBulkPaymentsController(
    req: Request,
    res: Response
) {
    const files = getUploadedFiles(req);

    try {
        // Parse the multipart JSON field.
        const rawData = parseJsonField(req.body.data);

        // Validate the request.
        const parsed = bulkPaymentsSchema.safeParse(rawData);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: parsed.error.flatten(),
            });
        }

        // Map uploaded files by their field names.
        const proofFiles = new Map<
            string,
            { tempPath: string; extension: string }
        >();

        for (const file of files) {
            if (proofFiles.has(file.fieldname)) {
                throw new PaymentServiceError(
                    `Duplicate proof field: ${file.fieldname}`
                );
            }

            const extension = await validatePaymentProof(file.path);

            proofFiles.set(file.fieldname, {
                tempPath: file.path,
                extension,
            });
        }

        // Calculate the preview without writing to the database.
        const result = await previewBulkPayments({
            data: parsed.data,
            proofFiles,
        });

        return res.status(200).json({
            success: true,
            message: "Bulk payment preview generated successfully",
            data: result,
        });
    } catch (error) {
        return handleError(error, res);
    } finally {
        // Preview proofs are temporary and must never be retained.
        await Promise.all(
            files.map((file) =>
                deleteTemporaryPaymentProof(file.path)
            )
        );
    }
}
export async function confirmBulkPaymentsController(
    req: Request,
    res: Response
) {
    const files = getUploadedFiles(req);

    try {
        const userId = req.authUser?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const rawData = parseJsonField(req.body.data);
        const parsed = bulkPaymentsSchema.safeParse(rawData);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: parsed.error.flatten(),
            });
        }

        const proofFiles = new Map<
            string,
            { tempPath: string; extension: string }
        >();

        for (const file of files) {
            if (proofFiles.has(file.fieldname)) {
                throw new PaymentServiceError(
                    `Duplicate proof field: ${file.fieldname}`
                );
            }

            const extension = await validatePaymentProof(file.path);

            proofFiles.set(file.fieldname, {
                tempPath: file.path,
                extension,
            });
        }

        const result = await confirmBulkPayments({
            data: parsed.data,
            userId,
            ipAddress: req.ip,
            proofFiles,
        });

        return res.status(201).json({
            success: true,
            message: "Bulk payments confirmed successfully",
            data: result,
        });
    } catch (error) {
        return handleError(error, res);
    } finally {
        await Promise.all(
            files.map((file) =>
                deleteTemporaryPaymentProof(file.path)
            )
        );
    }
}


export async function downloadBulkPaymentTemplateController(
    _req: Request,
    res: Response
) {
    try {
        const buffer = await generateBulkPaymentTemplate();

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            'attachment; filename="closetstock-bulk-payments-template.xlsx"'
        );

        return res.send(buffer);
    } catch (error) {
        console.error("Excel template generation error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate Excel template",
        });
    }
}

export async function importBulkPaymentsExcelController(
    req: Request,
    res: Response
) {
    const file = req.file;

    try {
        if (!file) {
            return res.status(400).json({
                success: false,
                message: "Please upload an Excel file using the 'file' field.",
            });
        }

        const result = await parseBulkPaymentExcel(file.path);

        return res.status(200).json({
            success: true,
            message: result.summary.invalidRows === 0
                ? "Excel file imported successfully"
                : "Excel file imported with validation errors",
            data: {
                ...result,
                canPreview: result.summary.invalidRows === 0
                    && result.summary.validRows > 0,
            },
        });
    } catch (error) {
        console.error("Bulk payment Excel import error:", error);

        return res.status(400).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Failed to import Excel file",
        });
    } finally {
        await deleteTemporaryExcel(file?.path);
    }
}
