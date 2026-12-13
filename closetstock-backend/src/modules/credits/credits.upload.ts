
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
        files: 1,
    },

    fileFilter: (_req, file, cb) => {
        if (!allowedMimeTypes.includes(file.mimetype)) {
            return cb(new Error("Only JPG, PNG, and WEBP images are allowed"));
        }

        cb(null, true);
    },
});

export function uploadBillImage(
    req: Request,
    res: Response,
    next: NextFunction
) {
    upload.single("billImage")(req, res, (error: unknown) => {
        if (!error) {
            return next();
        }

        if (req.file?.path) {
            fs.promises.unlink(req.file.path).catch(() => undefined);
        }

        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? "Bill image cannot exceed 5 MB"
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
                : "Bill image upload failed",
        });
    });
}

export async function validateBillImage(filePath: string): Promise<string> {
    const { fileTypeFromFile } = await import("file-type");

    const fileType = await fileTypeFromFile(filePath);

    if (!fileType) {
        throw new Error("Invalid or unsupported image file");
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

export async function deleteTemporaryFile(filePath?: string) {
    if (!filePath) return;

    await fs.promises.unlink(filePath).catch(() => undefined);
}

export function generateBillImageName(extension: string): string {
    return `${randomUUID()}.${extension}`;
}
