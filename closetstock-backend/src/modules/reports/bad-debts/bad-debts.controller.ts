import type { Request, Response } from "express";
import { badDebtsQuerySchema } from "./bad-debts.validation";
import { getBadDebtsReport } from "./bad-debts.service";

export async function getBadDebtsReportController(
    req: Request,
    res: Response
) {
    try {
        const validation = badDebtsQuerySchema.safeParse(req.query);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const report = await getBadDebtsReport(validation.data);

        return res.status(200).json({
            success: true,
            message: "Bad debt report generated successfully",
            data: report,
        });
    } catch (error) {
        console.error("Bad Debt Report API error:", error);

        return res.status(500).json({
            success: false,
            message: "An unexpected error occurred",
        });
    }
}