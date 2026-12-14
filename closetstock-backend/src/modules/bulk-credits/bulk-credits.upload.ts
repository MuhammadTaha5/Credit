import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
    },
    fileFilter: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();

        if (extension !== ".xlsx") {
            return callback(
                new Error("Only .xlsx Excel files are allowed")
            );
        }

        callback(null, true);
    },
});

export function uploadBulkCreditExcel(
    req: Request,
    res: Response,
    next: NextFunction
) {
    upload.single("file")(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? "Excel file cannot exceed 5 MB"
                    : error.message;

            return res.status(400).json({
                success: false,
                message,
            });
        }

        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        next();
    });
}