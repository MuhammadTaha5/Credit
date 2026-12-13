
import { z } from "zod";

function isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

const dateSchema = z.string().refine(isValidDate, {
    message: "Date must be a valid date in YYYY-MM-DD format",
});

export const createCreditSchema = z.object({
    entryDate: dateSchema,
    billNo: z.string().trim().min(1).max(50),
    invoiceNo: z.string().trim().max(50).optional().nullable(),
    amount: z.string()
        .regex(/^\d{1,10}(\.\d{1,2})?$/)
        .refine(value => Number(value) > 0),
    dueDate: dateSchema.optional(),
    description: z.string().trim().max(255).optional().nullable(),
}).superRefine((data, ctx) => {
    if (data.dueDate && data.dueDate < data.entryDate) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dueDate"],
            message: "Due date cannot be before entry date",
        });
    }
});

export const updateCreditSchema = z.object({
    reason: z.string()
        .trim()
        .min(3, "An edit reason is required")
        .max(500),

    entryDate: dateSchema.optional(),
    billNo: z.string().trim().min(1).max(50).optional(),
    invoiceNo: z.string().trim().max(50).nullable().optional(),

    amount: z.string()
        .regex(/^\d{1,10}(\.\d{1,2})?$/)
        .refine(value => Number(value) > 0)
        .optional(),

    dueDate: dateSchema.nullable().optional(),
    description: z.string().trim().max(255).nullable().optional(),

    removeBillImage: z.boolean().optional().default(false),
}).superRefine((data, ctx) => {
    const editableFields = [
        "entryDate",
        "billNo",
        "invoiceNo",
        "amount",
        "dueDate",
        "description",
    ] as const;

    const hasFieldChange = editableFields.some(
        field => data[field] !== undefined
    );

    if (!hasFieldChange && !data.removeBillImage) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Provide at least one field to update",
        });
    }
});

export type CreateCreditInput = z.infer<typeof createCreditSchema>;
export type UpdateCreditInput = z.infer<typeof updateCreditSchema>;
