import bcrypt from "bcryptjs";
import { prisma } from "../../config/prisma";
import type { ChangePasswordInput } from "./auth.validation";

export async function changeUserPassword(
    userId: number,
    input: ChangePasswordInput
) {
    const user = await prisma.users.findUnique({
        where: { id: userId },
        select: {
            id: true,
            password_hash: true,
            is_active: true,
        },
    });

    if (!user || !user.is_active) {
        return { status: "NOT_FOUND" as const };
    }

    // Support existing PHP bcrypt hashes ($2y$).
    const compatibleHash = user.password_hash.replace(/^\$2y\$/, "$2b$");

    const currentPasswordMatches = await bcrypt.compare(
        input.currentPassword,
        compatibleHash
    );

    if (!currentPasswordMatches) {
        return { status: "INVALID_CURRENT_PASSWORD" as const };
    }

    // Prevent reusing the current password.
    const samePassword = await bcrypt.compare(
        input.newPassword,
        compatibleHash
    );

    if (samePassword) {
        return { status: "SAME_PASSWORD" as const };
    }

    // Generate a new bcrypt hash. Never store plain-text passwords.
    const newPasswordHash = await bcrypt.hash(input.newPassword, 12);

    await prisma.users.update({
        where: { id: userId },
        data: {
            password_hash: newPasswordHash,
        },
    });

    return { status: "SUCCESS" as const };
}