
import { z } from "zod";

const decimalPattern = /^-?\d{1,10}(\.\d{1,2})?$/;
const nonNegativeDecimalPattern = /^\d{1,10}(\.\d{1,2})?$/;

export const getCustomersQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),

    search: z.string().trim().max(100).optional(),

    balanceType: z
        .enum(["all", "receivable", "advance", "settled"])
        .default("all"),

    sortBy: z
        .enum(["name", "balance", "createdAt"])
        .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const customerIdParamSchema = z.object({
    id: z.coerce.number().int().positive(),
});

export const createCustomerSchema = z
    .object({
        name: z.string().trim().min(2).max(150),

        phone: z.string().trim().min(1).max(20),

        address: z.string().trim().max(255).nullable().optional(),

        openingBalance: z
            .string()
            .regex(decimalPattern, "Opening balance must be a valid decimal amount")
            .default("0.00"),

        openingDate: z
            .string()
            .date()
            .nullable()
            .optional(),

        creditLimit: z
            .string()
            .regex(
                nonNegativeDecimalPattern,
                "Credit limit must be zero or a positive decimal amount"
            )
            .nullable()
            .optional(),

        defaultDueDays: z
            .number()
            .int()
            .min(0)
            .nullable()
            .optional(),
    })
    .strict();

export type GetCustomersQuery = z.infer<
    typeof getCustomersQuerySchema
>;

export type CreateCustomerInput = z.infer<
    typeof createCustomerSchema
>;




const dateSchema = z.string().refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}, "Invalid date");

export const updateOpeningBalanceSchema = z.object({
    openingBalance: z.string()
        .regex(/^-?\d+(\.\d{1,2})?$/, "Invalid opening balance")
        .refine(
            (value) => Math.abs(Number(value)) <= 9999999999.99,
            "Opening balance exceeds the allowed amount"
        ),

    openingDate: dateSchema.nullable().optional(),

    reason: z.string()
        .trim()
        .min(3, "Reason must be at least 3 characters")
        .max(500, "Reason cannot exceed 500 characters"),
}).strict();

export type UpdateOpeningBalanceInput =
    z.infer<typeof updateOpeningBalanceSchema>;


export const createDiscountSchema = z.object({
    amount: z.string()
        .regex(
            /^\d{1,10}(\.\d{1,2})?$/,
            "Discount amount must be a valid positive decimal amount"
        )
        .refine(
            (value) => Number(value) > 0,
            "Discount amount must be greater than zero"
        ),

    adjustmentDate: dateSchema,

    reason: z.string()
        .trim()
        .min(3, "Reason must be at least 3 characters")
        .max(500, "Reason cannot exceed 500 characters"),
}).strict();

export type CreateDiscountInput =
    z.infer<typeof createDiscountSchema>;