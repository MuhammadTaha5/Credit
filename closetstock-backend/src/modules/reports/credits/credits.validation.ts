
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

const customerIdSchema = z.string()
    .regex(/^[1-9]\d*$/, "Customer ID must be a positive integer")
    .transform(Number)
    .refine(Number.isSafeInteger, "Invalid customer ID");

// Existing Credit Summary Report validation
export const creditReportQuerySchema = z.object({
    from: dateSchema,
    to: dateSchema,
    customerId: customerIdSchema.optional(),
}).superRefine((data, ctx) => {
    if (data.from > data.to) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["from"],
            message: "From date cannot be after To date",
        });
    }
});

export type CreditReportQuery = z.infer<
    typeof creditReportQuerySchema
>;

// Credit Entries Detail Report validation
export const creditEntriesReportQuerySchema = z.object({
    from: dateSchema,
    to: dateSchema,
    customerId: customerIdSchema.optional(),

    page: z.coerce.number()
        .int()
        .min(1)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20),
}).superRefine((data, ctx) => {
    if (data.from > data.to) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["from"],
            message: "From date cannot be after To date",
        });
    }
});

export type CreditEntriesReportQuery = z.infer<
    typeof creditEntriesReportQuerySchema
>;
