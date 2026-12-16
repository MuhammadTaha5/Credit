
import type { Request, Response } from "express";

import { paymentReportQuerySchema } from "./payments.validation";

import {
    getPaymentReport,
    PaymentReportServiceError,
} from "./payments.service";

function handleError(error: unknown, res: Response) {
    if (error instanceof PaymentReportServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Payment Reports API error:", error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

export async function getPaymentReportController(
    req: Request,
    res: Response
) {
    try {
        const validation = paymentReportQuerySchema.safeParse(
            req.query
        );

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const report = await getPaymentReport(validation.data);

        return res.status(200).json({
            success: true,
            message: "Payment report generated successfully",
            data: report,
        });
    } catch (error) {
        return handleError(error, res);
    }
}
