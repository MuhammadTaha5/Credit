
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";

const TEMP_DIR = path.resolve(process.cwd(), "uploads/temp");

fs.mkdirSync(TEMP_DIR, { recursive: true });

const allowedMimeTypes = [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
];

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, TEMP_DIR),
        filename: (_req, _file, cb) => cb(null, randomUUID()),
    }),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
    },
    fileFilter: (_req, file, cb) => {
        const validExtension = path.extname(file.originalname).toLowerCase() === ".xlsx";

        if (!validExtension || !allowedMimeTypes.includes(file.mimetype)) {
            return cb(new Error("Please upload a valid .xlsx Excel file"));
        }

        cb(null, true);
    },
});

export function uploadPaymentExcel(
    req: Request,
    res: Response,
    next: NextFunction
) {
    upload.single("file")(req, res, (error: unknown) => {
        if (!error) return next();

        if (error instanceof multer.MulterError) {
            return res.status(400).json({
                success: false,
                message: error.code === "LIMIT_FILE_SIZE"
                    ? "Excel file cannot exceed 5 MB"
                    : error.message,
            });
        }

        return res.status(400).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Excel upload failed",
        });
    });
}

export async function deleteTemporaryExcel(
    filePath?: string
): Promise<void> {
    if (!filePath) return;

    await fs.promises.unlink(filePath).catch(() => undefined);
}
