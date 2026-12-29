import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import type { CreateUserInput } from "./users.validation";


import { prisma } from "../../config/prisma";
import type { GetUsersQuery } from "./users.validation";

export class UserManagementError extends Error {
    constructor(
        public code: string,
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "UserManagementError";
    }
}

function throwUserNotFound(): never {
    throw new UserManagementError(
        "USER_NOT_FOUND",
        "User not found",
        404
    );
}

const publicUserSelect = {
    id: true,
    username: true,
    full_name: true,
    role: true,
    is_active: true,
    last_login: true,
    created_at: true,
} satisfies Prisma.usersSelect;

function mapUser(user: {
    id: number;
    username: string;
    full_name: string;
    role: string;
    is_active: boolean;
    last_login: Date | null;
    created_at: Date;
}) {
    return {
        id: user.id,
        username: user.username,
        fullName: user.full_name,
        role: user.role,
        status: user.is_active ? "active" : "inactive",
        lastLogin: user.last_login,
        createdAt: user.created_at,
    };
}

// --------------------------------------------------
// 1. GET ALL USERS
// --------------------------------------------------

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

    const orderBy: Prisma.usersOrderByWithRelationInput = {
        [sortFieldMap[sortBy]]: sortOrder,
    };

    const skip = (page - 1) * limit;

    const [users, totalItems, active, inactive] = await prisma.$transaction([
        prisma.users.findMany({
            where,
            select: publicUserSelect,
            orderBy,
            skip,
            take: limit,
        }),

        prisma.users.count({ where }),

        prisma.users.count({ where: { is_active: true } }),
        prisma.users.count({ where: { is_active: false } }),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
        users: users.map(mapUser),

        pagination: {
            page,
            limit,
            totalItems,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
        },
        stats: {
            total: active + inactive,
            active,
            inactive,
        },
    };
}

// --------------------------------------------------
// 2. GET USER DETAILS
// --------------------------------------------------

export async function getUserById(id: number) {
    const user = await prisma.users.findUnique({
        where: { id },
        select: publicUserSelect,
    });

    if (!user) {
        throwUserNotFound();
    }

    return mapUser(user);
}

// --------------------------------------------------
// 3. UPDATE USERNAME AND FULL NAME
// --------------------------------------------------

export async function updateUser(
    id: number,
    input: {
        username: string;
        fullName: string;
    }
) {
    const existingUser = await prisma.users.findUnique({
        where: { id },
        select: { id: true },
    });

    if (!existingUser) {
        throwUserNotFound();
    }

    // Check whether another account already uses this username.
    const duplicateUsername = await prisma.users.findFirst({
        where: {
            username: input.username,
            id: { not: id },
        },
        select: { id: true },
    });

    if (duplicateUsername) {
        throw new UserManagementError(
            "USERNAME_ALREADY_EXISTS",
            "This username is already in use",
            409
        );
    }

    try {
        const updatedUser = await prisma.users.update({
            where: { id },
            data: {
                username: input.username,
                full_name: input.fullName,
            },
            select: publicUserSelect,
        });

        return mapUser(updatedUser);
    } catch (error) {
        // Protect against concurrent duplicate username requests.
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            throw new UserManagementError(
                "USERNAME_ALREADY_EXISTS",
                "This username is already in use",
                409
            );
        }

        throw error;
    }
}

// --------------------------------------------------
// 4. CHANGE USER ROLE
// --------------------------------------------------

export async function changeUserRole(
    targetUserId: number,
    actorUserId: number,
    newRole: "superadmin" | "admin" | "user"
) {
    if (targetUserId === actorUserId) {
        throw new UserManagementError(
            "SELF_ROLE_CHANGE_NOT_ALLOWED",
            "You cannot change your own role",
            403
        );
    }

    const targetUser = await prisma.users.findUnique({
        where: { id: targetUserId },
        select: { id: true, role: true },
    });

    if (!targetUser) {
        throwUserNotFound();
    }

    if (targetUser.role === newRole) {
        throw new UserManagementError(
            "ROLE_UNCHANGED",
            "The user already has this role",
            400
        );
    }

    const updatedUser = await prisma.users.update({
        where: { id: targetUserId },
        data: { role: newRole },
        select: publicUserSelect,
    });

    return mapUser(updatedUser);
}

// --------------------------------------------------
// 5. RESET USER PASSWORD
// --------------------------------------------------

export async function resetUserPassword(
    targetUserId: number,
    newPassword: string
) {
    const targetUser = await prisma.users.findUnique({
        where: { id: targetUserId },
        select: {
            id: true,
            password_hash: true,
        },
    });

    if (!targetUser) {
        throwUserNotFound();
    }

    // Preserve compatibility with existing PHP bcrypt hashes.
    const compatibleHash = targetUser.password_hash.replace(
        /^\$2y\$/,
        "$2b$"
    );

    const samePassword = await bcrypt.compare(
        newPassword,
        compatibleHash
    );

    if (samePassword) {
        throw new UserManagementError(
            "SAME_PASSWORD",
            "The new password must be different from the current password",
            400
        );
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await prisma.users.update({
        where: { id: targetUserId },
        data: {
            password_hash: newPasswordHash,
        },
    });

    return {
        userId: targetUserId,
        passwordReset: true,
    };
}

// --------------------------------------------------
// 6. BLOCK / UNBLOCK USER
// --------------------------------------------------

export async function updateUserStatus(
    targetUserId: number,
    actorUserId: number,
    isActive: boolean
) {
    if (targetUserId === actorUserId) {
        throw new UserManagementError(
            "SELF_STATUS_CHANGE_NOT_ALLOWED",
            "You cannot block or unblock your own account",
            403
        );
    }

    const targetUser = await prisma.users.findUnique({
        where: { id: targetUserId },
        select: {
            id: true,
            is_active: true,
        },
    });

    if (!targetUser) {
        throwUserNotFound();
    }

    if (targetUser.is_active === isActive) {
        throw new UserManagementError(
            "STATUS_UNCHANGED",
            `User is already ${isActive ? "active" : "blocked"}`,
            400
        );
    }

    const updatedUser = await prisma.users.update({
        where: { id: targetUserId },
        data: {
            is_active: isActive,
        },
        select: publicUserSelect,
    });

    return mapUser(updatedUser);
}

// --------------------------------------------------
// 7. CREATE USER
// --------------------------------------------------

export async function createUser(input: CreateUserInput) {
    const username = input.username.trim();

    // Hash before entering the database transaction.
    const passwordHash = await bcrypt.hash(input.password, 12);

    // Retry serialization conflicts caused by simultaneous user creation.
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            return await prisma.$transaction(
                async (tx) => {
                    // Check username availability inside the transaction.
                    const existingUser = await tx.users.findFirst({
                        where: { username },
                        select: { id: true },
                    });

                    if (existingUser) {
                        throw new UserManagementError(
                            "USERNAME_ALREADY_EXISTS",
                            "This username is already in use",
                            409
                        );
                    }

                    // Your existing users.id column has no AUTO_INCREMENT.
                    // Allocate the next ID inside a serializable transaction.
                    const lastUser = await tx.users.findFirst({
                        orderBy: { id: "desc" },
                        select: { id: true },
                    });

                    const nextId = (lastUser?.id ?? -1) + 1;

                    const user = await tx.users.create({
                        data: {
                            id: nextId,
                            username,
                            full_name: username,
                            password_hash: passwordHash,
                            role: input.role,
                            is_active: true,
                        },
                        select: publicUserSelect,
                    });

                    return mapUser(user);
                },
                {
                    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
                }
            );
        } catch (error) {
            if (error instanceof UserManagementError) {
                throw error;
            }

            // Retry transaction conflicts.
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2034" &&
                attempt < 3
            ) {
                continue;
            }

            // Handle a database uniqueness constraint if one exists.
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002"
            ) {
                throw new UserManagementError(
                    "USERNAME_ALREADY_EXISTS",
                    "This username is already in use",
                    409
                );
            }

            throw error;
        }
    }

    throw new UserManagementError(
        "USER_CREATION_CONFLICT",
        "Unable to create the account due to a database conflict. Please try again.",
        409
    );
}
