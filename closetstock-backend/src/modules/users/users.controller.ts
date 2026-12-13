
import type { Request, Response } from "express";

import {
    getUsersQuerySchema,
    userIdParamSchema,
    updateUserSchema,
    changeUserRoleSchema,
    resetUserPasswordSchema,
    updateUserStatusSchema,
    createUserSchema,
} from "./users.validation";

import {
    getUsers,
    getUserById,
    updateUser,
    changeUserRole,
    resetUserPassword,
    updateUserStatus,
    createUser,
    UserManagementError,
} from "./users.service";

function handleError(
    res: Response,
    error: unknown,
    operation: string
) {
    if (error instanceof UserManagementError) {
        return res.status(error.statusCode).json({
            success: false,
            code: error.code,
            message: error.message,
        });
    }

    console.error(`${operation} error:`, error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

function validateUserId(req: Request, res: Response) {
    const result = userIdParamSchema.safeParse(req.params);

    if (!result.success) {
        res.status(400).json({
            success: false,
            message: "Invalid user ID",
            errors: result.error.flatten().fieldErrors,
        });

        return null;
    }

    return result.data.id;
}

// --------------------------------------------------
// GET ALL USERS
// GET /api/v1/users
// --------------------------------------------------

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
        return handleError(res, error, "Get users");
    }
}

// --------------------------------------------------
// GET USER DETAILS
// GET /api/v1/users/:id
// --------------------------------------------------

export async function getUserDetails(req: Request, res: Response) {
    const id = validateUserId(req, res);
    if (id === null) return;

    try {
        const user = await getUserById(id);

        return res.status(200).json({
            success: true,
            message: "User details retrieved successfully",
            data: { user },
        });
    } catch (error) {
        return handleError(res, error, "Get user details");
    }
}

// --------------------------------------------------
// UPDATE USER
// PATCH /api/v1/users/:id
// --------------------------------------------------

export async function updateUserDetails(req: Request, res: Response) {
    const id = validateUserId(req, res);
    if (id === null) return;

    const validation = updateUserSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid user information",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const user = await updateUser(id, validation.data);

        return res.status(200).json({
            success: true,
            message: "User updated successfully",
            data: { user },
        });
    } catch (error) {
        return handleError(res, error, "Update user");
    }
}

// --------------------------------------------------
// CHANGE USER ROLE
// PATCH /api/v1/users/:id/role
// --------------------------------------------------

export async function updateUserRole(req: Request, res: Response) {
    const id = validateUserId(req, res);
    if (id === null) return;

    const validation = changeUserRoleSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid role",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    if (!req.authUser) {
        return res.status(401).json({
            success: false,
            message: "Authentication required",
        });
    }

    try {
        const user = await changeUserRole(
            id,
            req.authUser.id,
            validation.data.role
        );

        return res.status(200).json({
            success: true,
            message: "User role updated successfully",
            data: { user },
        });
    } catch (error) {
        return handleError(res, error, "Change user role");
    }
}

// --------------------------------------------------
// RESET USER PASSWORD
// PATCH /api/v1/users/:id/password
// --------------------------------------------------

export async function updateUserPassword(req: Request, res: Response) {
    const id = validateUserId(req, res);
    if (id === null) return;

    const validation = resetUserPasswordSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid password information",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const result = await resetUserPassword(
            id,
            validation.data.newPassword
        );

        return res.status(200).json({
            success: true,
            message: "User password reset successfully",
            data: result,
        });
    } catch (error) {
        return handleError(res, error, "Reset user password");
    }
}

// --------------------------------------------------
// BLOCK / UNBLOCK USER
// PATCH /api/v1/users/:id/status
// --------------------------------------------------

export async function updateUserAccountStatus(
    req: Request,
    res: Response
) {
    const id = validateUserId(req, res);
    if (id === null) return;

    const validation = updateUserStatusSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid account status",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    if (!req.authUser) {
        return res.status(401).json({
            success: false,
            message: "Authentication required",
        });
    }

    try {
        const user = await updateUserStatus(
            id,
            req.authUser.id,
            validation.data.isActive
        );

        return res.status(200).json({
            success: true,
            message: validation.data.isActive
                ? "User account unblocked successfully"
                : "User account blocked successfully",
            data: { user },
        });
    } catch (error) {
        return handleError(res, error, "Update user status");
    }
}

// --------------------------------------------------
// CREATE USER
// POST /api/v1/users
// --------------------------------------------------

export async function createNewUser(req: Request, res: Response) {
    const validation = createUserSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid user information",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const user = await createUser(validation.data);

        return res.status(201).json({
            success: true,
            message: "User account created successfully",
            data: { user },
        });
    } catch (error) {
        return handleError(res, error, "Create user");
    }
}
