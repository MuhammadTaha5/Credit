
import { z } from "zod";

function isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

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

    billNo: z.string()
        .trim()
        .min(1, "Bill number is required")
        .max(50),

    invoiceNo: z.string()
        .trim()
        .max(50)
        .optional()
        .nullable(),

    amount: z.string()
        .regex(
            /^\d{1,10}(\.\d{1,2})?$/,
            "Amount must have up to 10 integer digits and 2 decimal places"
        )
        .refine(
            (value) => Number(value) > 0,
            "Amount must be greater than zero"
        ),

    dueDate: dateSchema.optional(),

    description: z.string()
        .trim()
        .max(255)
        .optional()
        .nullable(),
}).superRefine((data, ctx) => {
    if (data.dueDate && data.dueDate < data.entryDate) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dueDate"],
            message: "Due date cannot be before entry date",
        });
    }
});

export type CreateCreditInput = z.infer<typeof createCreditSchema>;
