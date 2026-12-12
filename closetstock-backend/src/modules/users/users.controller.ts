import type { Request, Response } from "express";
import { getUsersQuerySchema } from "./users.validation";
import { getUsers } from "./users.service";

export async function getAllUsers(req: Request, res: Response) {
    const validation = getUsersQuerySchema.safeParse(req.query);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid query parameters",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const result = await getUsers(validation.data);

        return res.status(200).json({
            success: true,
            message: "Users retrieved successfully",
            data: result,
        });
    } catch (error) {
        console.error("Get users error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve users",
        });
    }
}