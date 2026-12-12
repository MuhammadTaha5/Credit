import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import type { GetUsersQuery } from "./users.validation";

export async function getUsers(query: GetUsersQuery) {
    const {
        page,
        limit,
        search,
        role,
        status,
        sortBy,
        sortOrder,
    } = query;

    const where: Prisma.usersWhereInput = {
        ...(search
            ? {
                OR: [
                    { username: { contains: search } },
                    { full_name: { contains: search } },
                ],
            }
            : {}),

        ...(role ? { role } : {}),

        ...(status
            ? { is_active: status === "active" }
            : {}),
    };

    const sortFieldMap = {
        username: "username",
        fullName: "full_name",
        role: "role",
        lastLogin: "last_login",
        createdAt: "created_at",
    } as const;

    const orderBy = {
        [sortFieldMap[sortBy]]: sortOrder,
    };

    const skip = (page - 1) * limit;

    const [users, totalItems] = await prisma.$transaction([
        prisma.users.findMany({
            where,
            select: {
                id: true,
                username: true,
                full_name: true,
                role: true,
                is_active: true,
                last_login: true,
                created_at: true,
            },
            orderBy,
            skip,
            take: limit,
        }),

        prisma.users.count({ where }),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
        users: users.map((user) => ({
            id: user.id,
            username: user.username,
            fullName: user.full_name,
            role: user.role,
            status: user.is_active ? "active" : "inactive",
            lastLogin: user.last_login,
            createdAt: user.created_at,
        })),

        pagination: {
            page,
            limit,
            totalItems,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
        },
    };
}