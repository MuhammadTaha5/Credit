import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const amountRegex = /^\d{1,10}(\.\d{1,2})?$/;

const paymentModes = [
    "Cash",
    "UPI",
    "Bank Transfer",
    "Cheque",
    "Card",
    "Other",
] as const;

const paymentItemSchema = z.object({
    amount: z.string()
        .regex(amountRegex, "Amount must be a valid decimal with up to 2 decimal places")
        .refine((value) => Number(value) > 0, "Amount must be greater than zero"),

    mode: z.enum(paymentModes),

    description: z.string()
        .trim()
        .max(255, "Description cannot exceed 255 characters")
        .optional()
        .or(z.literal("")),

    proofField: z.string()
        .regex(/^proof_\d+$/, "Invalid proof field name")
        .optional(),
}).superRefine((payment, ctx) => {
    if (payment.mode !== "Cash" && !payment.proofField) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["proofField"],
            message: "A proof image is required for this payment mode",
        });
    }
});

export const createPaymentsSchema = z.object({
    payDate: z.string()
        .regex(dateRegex, "Payment date must use YYYY-MM-DD format")
        .refine((value) => {
            const date = new Date(`${value}T00:00:00.000Z`);
            return !Number.isNaN(date.getTime())
                && date.toISOString().slice(0, 10) === value;
        }, "Invalid payment date"),

    payments: z.array(paymentItemSchema)
        .min(1, "At least one payment is required")
        .max(20, "A maximum of 20 payments can be submitted at once"),
}).superRefine((data, ctx) => {
    const proofFields = data.payments
        .map((payment) => payment.proofField)
        .filter((field): field is string => Boolean(field));

    if (new Set(proofFields).size !== proofFields.length) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["payments"],
            message: "Each payment must use a different proof field",
        });
    }
});

export type CreatePaymentsInput = z.infer<typeof createPaymentsSchema>;

const bulkPaymentItemSchema = z.object({
    customerId: z.number().int().positive().safe(),

    payDate: z.string()
        .regex(dateRegex, "Date must be in YYYY-MM-DD format")
        .refine((value) => {
            const date = new Date(`${value}T00:00:00.000Z`);

            return !Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value;
        }, "Invalid calendar date"),

    amount: z.string()
        .regex(amountRegex, "Amount must be a valid monetary value")
        .refine((value) => Number(value) > 0, "Amount must be greater than zero"),

    mode: z.enum(paymentModes),

    description: z.string()
        .trim()
        .max(255)
        .optional()
        .or(z.literal("")),

    proofField: z.string()
        .regex(/^proof_\d+$/)
        .optional(),
}).superRefine((payment, ctx) => {
    if (payment.mode !== "Cash" && !payment.proofField) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Proof image is required for non-Cash payments",
            path: ["proofField"],
        });
    }
});

export const bulkPaymentsSchema = z.object({
    payments: z.array(bulkPaymentItemSchema)
        .min(1, "At least one payment is required")
        .max(20, "A maximum of 20 payments is allowed"),
}).superRefine((data, ctx) => {
    const proofFields = data.payments
        .map((payment) => payment.proofField)
        .filter((field): field is string => Boolean(field));

    if (new Set(proofFields).size !== proofFields.length) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Each payment must have a unique proof field",
            path: ["payments"],
        });
    }
});

export type BulkPaymentsInput = z.infer<typeof bulkPaymentsSchema>;
