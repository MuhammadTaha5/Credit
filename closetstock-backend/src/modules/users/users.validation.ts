import { z } from "zod";

export const getUsersQuerySchema = z.object({
    page: z.coerce
        .number()
        .int()
        .min(1)
        .default(1),

    limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .default(10),

    search: z.string().trim().max(100).optional(),

    role: z.enum(["superadmin", "admin", "user"]).optional(),

    status: z.enum(["active", "inactive"]).optional(),

    sortBy: z
        .enum(["username", "fullName", "role", "lastLogin", "createdAt"])
        .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type GetUsersQuery = z.infer<typeof getUsersQuerySchema>;