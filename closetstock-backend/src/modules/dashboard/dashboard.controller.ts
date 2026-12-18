import type { Request, Response } from "express";
import { dashboardQuerySchema } from "./dashboard.validation";

import {
    getDashboardOverview,
    getDashboardCustomers,
    getDashboardRecentActivity,
    getDashboardTrends,
} from "./dashboard.service";
export async function getDashboardController(
    req: Request,
    res: Response
) {
    try {
        const validation = dashboardQuerySchema.safeParse(req.query);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        const [overview, customers, recentActivity, trends] =
    await Promise.all([
        getDashboardOverview(),
        getDashboardCustomers(),
        getDashboardRecentActivity(),
        getDashboardTrends(validation.data.period),
    ]);

       return res.status(200).json({
    success: true,
    message: "Dashboard data retrieved successfully",
    data: {
        overview,
        trends,
        customers,
        recentActivity,
        meta: {
            period: validation.data.period,
            currency: "PKR",
        },
    },
});
    } catch (error) {
        console.error("Dashboard API error:", error);

        return res.status(500).json({
            success: false,
            message: "An unexpected error occurred",
        });
    }
}