import type { Request, Response } from "express";

import { creditReportQuerySchema } from "./reports.validation";
import {
    getCreditReport,
    ReportServiceError,
} from "./reports.service";

function handleError(error: unknown, res: Response) {
    if (error instanceof ReportServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error("Reports API error:", error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

export async function getCreditReportController(
    req: Request,
    res: Response
) {
    try {
        const validation = creditReportQuerySchema.safeParse(
            req.query
        );

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const report = await getCreditReport(validation.data);

        return res.status(200).json({
            success: true,
            message: "Credit report generated successfully",
            data: report,
        });
    } catch (error) {
        return handleError(error, res);
    }
}