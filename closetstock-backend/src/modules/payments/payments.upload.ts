import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";

const TEMP_DIR = path.resolve(process.cwd(), "uploads/temp");

fs.mkdirSync(TEMP_DIR, { recursive: true });

const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, TEMP_DIR);
    },

    filename: (_req, _file, cb) => {
        cb(null, randomUUID());
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 20,
    },
    fileFilter: (_req, file, cb) => {
        if (!/^proof_\d+$/.test(file.fieldname)) {
            return cb(new Error("Invalid payment proof field name"));
        }

        if (!allowedMimeTypes.includes(file.mimetype)) {
            return cb(new Error("Only JPG, PNG, and WEBP images are allowed"));
        }

        cb(null, true);
    },
});

export function uploadPaymentProofs(
    req: Request,
    res: Response,
    next: NextFunction
) {
    upload.any()(req, res, (error: unknown) => {
        if (!error) {
            return next();
        }

        const files = (req.files ?? []) as Express.Multer.File[];

        for (const file of files) {
            fs.promises.unlink(file.path).catch(() => undefined);
        }

        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? "Each payment proof cannot exceed 5 MB"
                    : error.code === "LIMIT_FILE_COUNT"
                        ? "A maximum of 20 proof images is allowed"
                        : error.message;

            return res.status(400).json({
                success: false,
                message,
            });
        }

        return res.status(400).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Payment proof upload failed",
        });
    });
}

export async function validatePaymentProof(
    filePath: string
): Promise<string> {
    const { fileTypeFromFile } = await import("file-type");

    const fileType = await fileTypeFromFile(filePath);

    if (!fileType) {
        throw new Error("Invalid or unsupported payment proof image");
    }

    const extensions: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };

    const extension = extensions[fileType.mime];

    if (!extension) {
        throw new Error("Only JPG, PNG, and WEBP images are allowed");
    }

    return extension;
}

export async function deleteTemporaryPaymentProof(
    filePath?: string
): Promise<void> {
    if (!filePath) return;

    await fs.promises.unlink(filePath).catch(() => undefined);
}

export function generatePaymentProofName(extension: string): string {
    return `${randomUUID()}.${extension}`;
}