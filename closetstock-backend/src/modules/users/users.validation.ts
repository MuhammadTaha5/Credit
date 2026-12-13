
import { z } from "zod";

export const getUsersQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    role: z.enum(["superadmin", "admin", "user"]).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    sortBy: z.enum([
        "username",
        "fullName",
        "role",
        "lastLogin",
        "createdAt",
    ]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const userIdParamSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const updateUserSchema = z.object({
    username: z.string()
        .trim()
        .min(3)
        .max(50)
        .regex(/^[a-zA-Z0-9_.-]+$/, "Username contains invalid characters"),

    fullName: z.string()
        .trim()
        .min(2)
        .max(100),
}).strict();

export const changeUserRoleSchema = z.object({
    role: z.enum(["superadmin", "admin", "user"]),
}).strict();

export const resetUserPasswordSchema = z.object({
    newPassword: z.string()
        .min(8)
        .max(128),

    confirmPassword: z.string()
        .min(8)
        .max(128),
})
    .strict()
    .refine(
        (data) => data.newPassword === data.confirmPassword,
        {
            message: "Passwords do not match",
            path: ["confirmPassword"],
        }
    );

export const updateUserStatusSchema = z.object({
    isActive: z.boolean(),
}).strict();

export type GetUsersQuery = z.infer<typeof getUsersQuerySchema>;

export const createUserSchema = z.object({
    username: z.string()
        .trim()
        .min(3, "Username must contain at least 3 characters")
        .max(50, "Username cannot exceed 50 characters")
        .regex(
            /^[a-zA-Z0-9_.-]+$/,
            "Username can only contain letters, numbers, dots, underscores, and hyphens"
        ),

    password: z.string()
        .min(8, "Password must contain at least 8 characters")
        .max(128, "Password cannot exceed 128 characters"),

    confirmPassword: z.string()
        .min(8, "Confirm password must contain at least 8 characters")
        .max(128),

    role: z.enum(["superadmin", "admin", "user"]),
})
    .strict()
    .refine(
        (data) => data.password === data.confirmPassword,
        {
            message: "Passwords do not match",
            path: ["confirmPassword"],
        }
    );

export type CreateUserInput = z.infer<typeof createUserSchema>;

