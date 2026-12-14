import type { Request, Response } from "express";

import { prisma } from "../../config/prisma";

import { bulkCreditRowSchema } from "./bulk-credits.validation";


import {
    BulkCreditExcelError,
    parseBulkCreditExcel,
} from "./bulk-credits.excel";

import {
    BulkCreditServiceError,
    validateBulkCreditEntries,
} from "./bulk-credits.service";

function handleExcelError(error: unknown, res: Response) {
    if (error instanceof BulkCreditExcelError) {
        return res.status(400).json({
            success: false,
            message: error.message,
        });
    }

    if (error instanceof BulkCreditServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Bulk credit Excel error:", error);

    return res.status(500).json({
        success: false,
        message: "Unable to process Excel file",
    });
}

export async function downloadBulkCreditTemplateController(
    _req: Request,
    res: Response
) {
    try {
        const { generateBulkCreditTemplate } = await import("./bulk-credits.excel.js");

        const buffer = await generateBulkCreditTemplate();

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            'attachment; filename="bulk-credit-template.xlsx"'
        );

        return res.status(200).send(buffer);
    } catch (error) {
        return handleExcelError(error, res);
    }
}

export async function previewBulkCreditExcelController(
    req: Request,
    res: Response
) {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Excel file is required in the "file" field',
            });
        }

        const parsedRows = await parseBulkCreditExcel(req.file.buffer);

        const phones = [
            ...new Set(parsedRows.map((row) => row.customerPhone.trim())),
        ];

        const customers = await prisma.customers.findMany({
            where: {
                phone: { in: phones },
            },
            select: {
                id: true,
                name: true,
                phone: true,
            },
        });

        const customerByPhone = new Map(
            customers.map((customer) => [customer.phone, customer])
        );

        const previewRows: Array<{
            rowNumber: number;
            customerPhone: string;
            customerName: string | null;
            data: unknown | null;
            valid: boolean;
            errors: string[];
        }> = [];

        const normalizedCredits: Array<{
            customerId: number;
            date: string;
            billNo: string;
            invoiceNo: string | null;
            amount: string;
            description: string | null;
            dueDate: string | null;
        }> = [];

        for (const row of parsedRows) {
            const errors: string[] = [];

            const customer = customerByPhone.get(row.customerPhone.trim());

            if (!row.customerPhone) {
                errors.push("Customer phone is required");
            } else if (!customer) {
                errors.push(
                    `No customer found with phone number ${row.customerPhone}`
                );
            }

            const validation = bulkCreditRowSchema.safeParse({
                customerId: customer?.id ?? 0,
                date: row.date,
                billNo: row.billNo,
                invoiceNo: row.invoiceNo,
                amount: row.amount,
                description: row.description,
                dueDate: row.dueDate,
            });

            if (!validation.success) {
                errors.push(
                    ...validation.error.issues.map(
                        (issue) =>
                            `${issue.path.join(".") || "row"}: ${issue.message}`
                    )
                );
            }

            const valid = errors.length === 0;

            if (validation.success) {
                normalizedCredits.push({
                    customerId: validation.data.customerId,
                    date: validation.data.date,
                    billNo: validation.data.billNo,
                    invoiceNo: validation.data.invoiceNo ?? null,
                    amount: validation.data.amount,
                    description: validation.data.description ?? null,
                    dueDate: validation.data.dueDate ?? null,
                });
            }

            previewRows.push({
                rowNumber: row.rowNumber,
                customerPhone: row.customerPhone,
                customerName: customer?.name ?? null,
                data: valid && validation.success
                    ? validation.data
                    : null,
                valid,
                errors,
            });
        }

        const invalidRows = previewRows.filter((row) => !row.valid).length;

        if (invalidRows > 0) {
            return res.status(200).json({
                success: true,
                message: "Excel preview completed. Some rows need correction.",
                data: {
                    valid: false,
                    totalRows: previewRows.length,
                    validRows: previewRows.length - invalidRows,
                    invalidRows,
                    rows: previewRows,
                    customerBalances: [],
                    warnings: [],
                },
            });
        }

        const allowCreditLimitExceeded =
            req.body.allowCreditLimitExceeded === "true";

        try {
            const validationResult = await validateBulkCreditEntries({
                allowCreditLimitExceeded,
                credits: normalizedCredits,
            });

            return res.status(200).json({
                success: true,
                message: "Excel preview completed successfully",
                data: {
                    valid: true,
                    totalRows: previewRows.length,
                    validRows: previewRows.length,
                    invalidRows: 0,
                    rows: previewRows,
                    customerBalances: validationResult.customerBalances,
                    warnings: validationResult.warnings,
                },
            });
        } catch (error) {
            if (error instanceof BulkCreditServiceError) {
                return res.status(200).json({
                    success: true,
                    message: "Excel preview completed. Business validation failed.",
                    data: {
                        valid: false,
                        totalRows: previewRows.length,
                        validRows: previewRows.length,
                        invalidRows: 0,
                        rows: previewRows,
                        customerBalances: [],
                        warnings: [],
                        validationError: error.message,
                    },
                });
            }

            throw error;
        }
    } catch (error) {
        return handleExcelError(error, res);
    }
}