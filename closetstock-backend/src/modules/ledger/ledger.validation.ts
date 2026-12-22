import { z } from "zod";

const dateSchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
    .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);

        return (
            !Number.isNaN(date.getTime()) &&
            date.toISOString().slice(0, 10) === value
        );
    }, "Invalid calendar date");

export const ledgerParamsSchema = z.object({
    customerId: z.coerce
        .number()
        .int()
        .positive("Customer ID must be a positive integer"),
});

export const ledgerQuerySchema = z
    .object({
        from: dateSchema.optional(),
        to: dateSchema.optional(),

        type: z
            .enum(["all", "opening", "credit", "payment", "discount"])
            .default("all"),

        page: z.coerce.number().int().positive().default(1),

        limit: z.coerce.number().int().min(1).max(100).default(25),
    })
    .refine(
        (data) => {
            if (data.from && data.to) {
                return data.from <= data.to;
            }

            return true;
        },
        {
            message: "'from' date cannot be after 'to' date",
            path: ["from"],
        }
    );

export type LedgerParams = z.infer<typeof ledgerParamsSchema>;
export type LedgerQuery = z.infer<typeof ledgerQuerySchema>;