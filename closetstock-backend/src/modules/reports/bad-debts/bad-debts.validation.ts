import { z } from "zod";

export const badDebtsQuerySchema = z.object({
    months: z.coerce
        .number()
        .refine(
            (value) => [6, 12, 24, 36].includes(value),
            "Months must be one of: 6, 12, 24, or 36"
        ),

    minBalance: z.coerce
        .number()
        .finite()
        .min(0, "Minimum balance cannot be negative")
        .default(0),
});

export type BadDebtsQuery = z.infer<typeof badDebtsQuerySchema>;