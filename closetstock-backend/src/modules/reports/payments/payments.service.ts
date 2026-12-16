
import { Prisma } from "@prisma/client";
import { prisma } from "../../../config/prisma";

import type { PaymentReportQuery } from "./payments.validation";
import { PAYMENT_MODES } from "./payments.validation";

export class PaymentReportServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "PaymentReportServiceError";
    }
}

function toUtcDate(dateString: string): Date {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(Date.UTC(year, month - 1, day));
}

function formatMoney(value: Prisma.Decimal): string {
    return value.toFixed(2);
}

function dateKey(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export async function getPaymentReport(
    query: PaymentReportQuery
) {
    const {
        from,
        to,
        customerId,
        mode,
        page,
        limit,
    } = query;

    const fromDate = toUtcDate(from);
    const toDate = toUtcDate(to);

    const where: Prisma.paymentsWhereInput = {
        pay_date: {
            gte: fromDate,
            lte: toDate,
        },
    };

    // Verify selected customer exists.
    if (customerId !== undefined) {
        const customer = await prisma.customers.findUnique({
            where: { id: customerId },
            select: { id: true },
        });

        if (!customer) {
            throw new PaymentReportServiceError(
                "Customer not found",
                404
            );
        }

        where.customer_id = customerId;
    }

    // Apply optional payment mode filter.
    if (mode !== undefined) {
        where.mode = mode;
    }

    const skip = (page - 1) * limit;

    const [
        totals,
        totalPayments,
        modeGroups,
        payments,
    ] = await Promise.all([
        // Total received.
        prisma.payments.aggregate({
            where,
            _sum: {
                amount: true,
            },
        }),

        // Total matching payments.
        prisma.payments.count({
            where,
        }),

        // Group payments by mode.
        prisma.payments.groupBy({
            by: ["mode"],
            where,
            _sum: {
                amount: true,
            },
            _count: {
                _all: true,
            },
        }),

        // Retrieve current page.
        prisma.payments.findMany({
            where,
            select: {
                id: true,
                customer_id: true,
                pay_date: true,
                amount: true,
                mode: true,
                description: true,
                proof_image: true,
                batch_id: true,

                customers: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                    },
                },
            },
            orderBy: [
                { pay_date: "desc" },
                { id: "desc" },
            ],
            skip,
            take: limit,
        }),
    ]);

    const totalReceived =
        totals._sum.amount ?? new Prisma.Decimal(0);

    // Initialize every supported mode with zero values.
    const modeMap = new Map(
        PAYMENT_MODES.map((paymentMode) => [
            paymentMode,
            {
                amount: new Prisma.Decimal(0),
                count: 0,
            },
        ])
    );

    // Populate actual mode totals.
    for (const item of modeGroups) {
        const existing = modeMap.get(
            item.mode as typeof PAYMENT_MODES[number]
        );

        if (existing) {
            existing.amount =
                item._sum.amount ?? new Prisma.Decimal(0);

            existing.count = item._count._all;
        }
    }

    const modeBreakdown = PAYMENT_MODES.map((paymentMode) => {
        const values = modeMap.get(paymentMode)!;

        return {
            mode: paymentMode,
            amount: formatMoney(values.amount),
            count: values.count,
        };
    });

    return {
        filters: {
            from,
            to,
            customerId: customerId ?? null,
            mode: mode ?? null,
        },

        summary: {
            totalReceived: formatMoney(totalReceived),
            totalPayments,
            modeBreakdown,
        },

        payments: payments.map((payment) => ({
            id: payment.id,

            date: dateKey(payment.pay_date),

            customer: {
                id: payment.customers.id,
                name: payment.customers.name,
                phone: payment.customers.phone,
            },

            mode: payment.mode,
            description: payment.description,
            batchId: payment.batch_id,

            amount: formatMoney(payment.amount),

            hasProof: Boolean(payment.proof_image),

            proofUrl: payment.proof_image
                ? `/api/v1/${payment.customer_id}/payments/${payment.id}/image`
                : null,
        })),

        pagination: {
            page,
            limit,
            total: totalPayments,
            totalPages: Math.ceil(totalPayments / limit),
        },
    };
}
