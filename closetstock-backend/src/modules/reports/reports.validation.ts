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

export const creditReportQuerySchema = z.object({
    from: dateSchema,
    to: dateSchema,

    customerId: z.string()
        .regex(/^[1-9]\d*$/, "Customer ID must be a positive integer")
        .transform(Number)
        .refine(Number.isSafeInteger, "Invalid customer ID")
        .optional(),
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