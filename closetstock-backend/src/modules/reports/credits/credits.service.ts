import { Prisma } from "@prisma/client";
import { prisma } from "../../../config/prisma";
import type { CreditReportQuery, CreditEntriesReportQuery } from "../credits/credits.validation";

export class ReportServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "ReportServiceError";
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

export async function getCreditReport(query: CreditReportQuery) {
    const { from, to, customerId } = query;

    const fromDate = toUtcDate(from);
    const toDate = toUtcDate(to);

    const creditWhere: Prisma.credit_entriesWhereInput = {
        entry_date: {
            gte: fromDate,
            lte: toDate,
        },
    };

    const paymentWhere: Prisma.paymentsWhereInput = {
        pay_date: {
            gte: fromDate,
            lte: toDate,
        },
    };

    if (customerId !== undefined) {
        // Verify that the selected customer exists.
        const customer = await prisma.customers.findUnique({
            where: { id: customerId },
            select: { id: true },
        });

        if (!customer) {
            throw new ReportServiceError(
                "Customer not found",
                404
            );
        }

        creditWhere.customer_id = customerId;
        paymentWhere.customer_id = customerId;
    }

    const [
        creditTotals,
        paymentTotals,
        dailyCredits,
        dailyPayments,
        customersWithCredit,
    ] = await Promise.all([
        // Total credits given.
        prisma.credit_entries.aggregate({
            where: creditWhere,
            _sum: {
                amount: true,
            },
        }),

        // Total payments received.
        prisma.payments.aggregate({
            where: paymentWhere,
            _sum: {
                amount: true,
            },
        }),

        // Daily credit totals.
        prisma.credit_entries.groupBy({
            by: ["entry_date"],
            where: creditWhere,
            _sum: {
                amount: true,
            },
        }),

        // Daily payment totals.
        prisma.payments.groupBy({
            by: ["pay_date"],
            where: paymentWhere,
            _sum: {
                amount: true,
            },
        }),

        // Distinct customers who received credit.
        prisma.credit_entries.groupBy({
            by: ["customer_id"],
            where: creditWhere,
        }),
    ]);

    const totalCredits =
        creditTotals._sum.amount ?? new Prisma.Decimal(0);

    const totalPayments =
        paymentTotals._sum.amount ?? new Prisma.Decimal(0);

    const netMovement = totalPayments.minus(totalCredits);

    let movementType: "DECREASED" | "INCREASED" | "UNCHANGED";

    if (netMovement.greaterThan(0)) {
        movementType = "DECREASED";
    } else if (netMovement.lessThan(0)) {
        movementType = "INCREASED";
    } else {
        movementType = "UNCHANGED";
    }

    // Combine credit and payment totals by date.
    const dailyMap = new Map<
        string,
        {
            creditGiven: Prisma.Decimal;
            paymentsReceived: Prisma.Decimal;
        }
    >();

    for (const item of dailyCredits) {
        const date = dateKey(item.entry_date);

        dailyMap.set(date, {
            creditGiven:
                item._sum.amount ?? new Prisma.Decimal(0),
            paymentsReceived: new Prisma.Decimal(0),
        });
    }

    for (const item of dailyPayments) {
        const date = dateKey(item.pay_date);

        const existing = dailyMap.get(date);

        if (existing) {
            existing.paymentsReceived =
                item._sum.amount ?? new Prisma.Decimal(0);
        } else {
            dailyMap.set(date, {
                creditGiven: new Prisma.Decimal(0),
                paymentsReceived:
                    item._sum.amount ?? new Prisma.Decimal(0),
            });
        }
    }

    const dailyBreakdown = Array.from(dailyMap.entries())
        .map(([date, values]) => {
            const net = values.paymentsReceived.minus(
                values.creditGiven
            );

            return {
                date,
                creditGiven: formatMoney(values.creditGiven),
                paymentsReceived: formatMoney(
                    values.paymentsReceived
                ),
                netMovement: formatMoney(net),
            };
        })
        .sort((a, b) => b.date.localeCompare(a.date));

    return {
        filters: {
            from,
            to,
            customerId: customerId ?? null,
        },

        summary: {
            totalCredits: formatMoney(totalCredits),
            totalPayments: formatMoney(totalPayments),
            netMovement: formatMoney(netMovement),
            movementType,
            customersWithNewCredit: customersWithCredit.length,
        },

        dailyBreakdown,
    };
}

export async function getCreditEntriesReport(
    query: CreditEntriesReportQuery
) {
    const { from, to, customerId, page, limit } = query;

    const fromDate = toUtcDate(from);
    const toDate = toUtcDate(to);

    const where: Prisma.credit_entriesWhereInput = {
        entry_date: {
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
            throw new ReportServiceError(
                "Customer not found",
                404
            );
        }

        where.customer_id = customerId;
    }

    const skip = (page - 1) * limit;

    const [
        totals,
        totalEntries,
        entries,
    ] = await Promise.all([
        // Summary: total credit amount.
        prisma.credit_entries.aggregate({
            where,
            _sum: {
                amount: true,
            },
        }),

        // Total matching records, independent of pagination.
        prisma.credit_entries.count({
            where,
        }),

        // Current page of credit entries.
        prisma.credit_entries.findMany({
            where,
            select: {
                id: true,
                customer_id: true,
                entry_date: true,
                bill_no: true,
                invoice_no: true,
                description: true,
                amount: true,
                bill_image: true,

                customers: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                    },
                },
            },
            orderBy: [
                { entry_date: "desc" },
                { id: "desc" },
            ],
            skip,
            take: limit,
        }),
    ]);

    const totalCredit =
        totals._sum.amount ?? new Prisma.Decimal(0);

    return {
        filters: {
            from,
            to,
            customerId: customerId ?? null,
        },

        summary: {
            totalCredit: formatMoney(totalCredit),
            totalEntries,
        },

        entries: entries.map((entry) => ({
            id: entry.id,

            date: dateKey(entry.entry_date),

            customer: {
                id: entry.customers.id,
                name: entry.customers.name,
                phone: entry.customers.phone,
            },

            billNo: entry.bill_no,
            invoiceNo: entry.invoice_no,
            description: entry.description,

            amount: formatMoney(entry.amount),

            hasImage: Boolean(entry.bill_image),

            // The frontend can construct the existing image route.
            imageUrl: entry.bill_image
                ? `/api/v1/${entry.customer_id}/credits/${entry.id}/image`
                : null,
        })),

        pagination: {
            page,
            limit,
            total: totalEntries,
            totalPages: Math.ceil(totalEntries / limit),
        },
    };
}


