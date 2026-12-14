import { z } from "zod";

/**
 * Validate YYYY-MM-DD and ensure it is a real calendar date.
 */
const dateSchema = z
    .string()
    .regex(
        /^\d{4}-\d{2}-\d{2}$/,
        "Date must use YYYY-MM-DD format"
    )
    .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);

        return (
            !Number.isNaN(date.getTime()) &&
            date.toISOString().slice(0, 10) === value
        );
    }, "Invalid calendar date");

/**
 * Money is accepted as a decimal string to avoid
 * JavaScript floating-point precision problems.
 */
const amountSchema = z
    .string()
    .trim()
    .regex(
        /^\d{1,10}(\.\d{1,2})?$/,
        "Amount must be a positive number with up to 2 decimal places"
    )
    .refine(
        (value) => Number(value) > 0,
        "Amount must be greater than zero"
    );

export const bulkCreditRowSchema = z
    .object({
        customerId: z
            .number()
            .int()
            .positive("Customer ID must be a positive integer"),

        date: dateSchema,

        billNo: z
            .string()
            .trim()
            .min(1, "Bill number is required")
            .max(50, "Bill number cannot exceed 50 characters"),

        invoiceNo: z
            .string()
            .trim()
            .max(50, "Invoice number cannot exceed 50 characters")
            .nullable()
            .optional(),

        amount: amountSchema,

        description: z
            .string()
            .trim()
            .max(255, "Description cannot exceed 255 characters")
            .nullable()
            .optional(),

        dueDate: dateSchema.nullable().optional(),
    })
    .superRefine((row, ctx) => {
        if (row.dueDate && row.dueDate < row.date) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["dueDate"],
                message: "Due date cannot be earlier than credit date",
            });
        }
    });

export const bulkCreditRequestSchema = z
    .object({
        allowCreditLimitExceeded: z.boolean().default(false),

        credits: z
            .array(bulkCreditRowSchema)
            .min(1, "At least one credit row is required")
            .max(100, "A maximum of 100 credit rows is allowed"),
    })
    .strict();

export type BulkCreditRow = z.infer<typeof bulkCreditRowSchema>;

export type BulkCreditRequest = z.infer<
    typeof bulkCreditRequestSchema
>;