import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import type { DashboardQuery } from "./dashboard.validation";

const BUSINESS_TIME_ZONE = "Asia/Karachi";

function getBusinessDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: BUSINESS_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);

    const get = (type: string) =>
        Number(parts.find((part) => part.type === type)?.value);

    return {
        year: get("year"),
        month: get("month"),
        day: get("day"),
    };
}

function toDatabaseDate(year: number, month: number, day: number) {
    return new Date(Date.UTC(year, month - 1, day));
}

function formatMoney(value: Prisma.Decimal | null | undefined): string {
    return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

export async function getDashboardOverview() {
    const { year, month, day } = getBusinessDateParts();

    // MySQL DATE columns are queried using date-only UTC values.
    const today = toDatabaseDate(year, month, day);

    const monthStart = toDatabaseDate(year, month, 1);

    const [
        receivableResult,
        totalCustomers,
        todayCreditResult,
        todayPaymentsResult,
        monthlyCreditResult,
        monthlyPaymentsResult,
    ] = await Promise.all([
        // Positive customer balances only.
        prisma.customer_balance.aggregate({
            where: {
                balance: {
                    gt: new Prisma.Decimal(0),
                },
            },
            _sum: {
                balance: true,
            },
        }),

        prisma.customers.count(),

        prisma.credit_entries.aggregate({
            where: {
                entry_date: today,
            },
            _sum: {
                amount: true,
            },
        }),

        prisma.payments.aggregate({
            where: {
                pay_date: today,
            },
            _sum: {
                amount: true,
            },
        }),

        prisma.credit_entries.aggregate({
            where: {
                entry_date: {
                    gte: monthStart,
                    lte: today,
                },
            },
            _sum: {
                amount: true,
            },
        }),

        prisma.payments.aggregate({
            where: {
                pay_date: {
                    gte: monthStart,
                    lte: today,
                },
            },
            _sum: {
                amount: true,
            },
        }),
    ]);

    return {
        totalReceivable: formatMoney(
            receivableResult._sum.balance
        ),

        totalCustomers,

        todayCredit: formatMoney(
            todayCreditResult._sum.amount
        ),

        todayPayments: formatMoney(
            todayPaymentsResult._sum.amount
        ),

        monthlyCredit: formatMoney(
            monthlyCreditResult._sum.amount
        ),

        monthlyPayments: formatMoney(
            monthlyPaymentsResult._sum.amount
        ),
    };
}

function getBusinessDateOffset(days: number): Date {
    const { year, month, day } = getBusinessDateParts();

    const today = toDatabaseDate(year, month, day);

    today.setUTCDate(today.getUTCDate() - days);

    return today;
}

function formatDate(date: Date | null): string | null {
    if (!date) return null;

    return date.toISOString().slice(0, 10);
}

export async function getDashboardCustomers() {
    const cutoffDate = getBusinessDateOffset(90);

    const [balances, latestPayments] = await Promise.all([
        prisma.customer_balance.findMany({
            where: {
                balance: {
                    gt: new Prisma.Decimal(0),
                },
            },
            orderBy: {
                balance: "desc",
            },
            select: {
                id: true,
                name: true,
                phone: true,
                balance: true,
            },
        }),

        prisma.payments.groupBy({
            by: ["customer_id"],
            _max: {
                pay_date: true,
            },
        }),
    ]);

    const latestPaymentMap = new Map(
        latestPayments.map((payment) => [
            payment.customer_id,
            payment._max.pay_date,
        ])
    );

    const highestBalances = balances
        .slice(0, 5)
        .map((customer) => ({
            customerId: customer.id,
            name: customer.name,
            phone: customer.phone,
            balance: customer.balance.toFixed(2),
            lastPaymentDate: formatDate(
                latestPaymentMap.get(customer.id) ?? null
            ),
        }));

    const inactiveCustomers = balances
        .filter((customer) => {
            const lastPayment =
                latestPaymentMap.get(customer.id) ?? null;

            return (
                lastPayment === null ||
                lastPayment.getTime() < cutoffDate.getTime()
            );
        })
        .slice(0, 5)
        .map((customer) => ({
            customerId: customer.id,
            name: customer.name,
            phone: customer.phone,
            balance: customer.balance.toFixed(2),
            lastPaymentDate: formatDate(
                latestPaymentMap.get(customer.id) ?? null
            ),
        }));

    return {
        highestBalances,

        noRecentPayments: {
            thresholdDays: 90,
            cutoffDate: formatDate(cutoffDate),
            customers: inactiveCustomers,
        },
    };
}

export async function getDashboardRecentActivity() {
    const [credits, payments] = await Promise.all([
        prisma.credit_entries.findMany({
            take: 10,
            orderBy: [
                { entry_date: "desc" },
                { id: "desc" },
            ],
            select: {
                id: true,
                customer_id: true,
                entry_date: true,
                bill_no: true,
                amount: true,
                customers: {
                    select: {
                        name: true,
                    },
                },
            },
        }),

        prisma.payments.findMany({
            take: 10,
            orderBy: [
                { pay_date: "desc" },
                { id: "desc" },
            ],
            select: {
                id: true,
                customer_id: true,
                pay_date: true,
                mode: true,
                amount: true,
                customers: {
                    select: {
                        name: true,
                    },
                },
            },
        }),
    ]);

    const creditActivities = credits.map((credit) => ({
        id: credit.id,
        type: "CREDIT" as const,
        date: formatDate(credit.entry_date),
        customerId: credit.customer_id,
        customerName: credit.customers.name,
        details: credit.bill_no,
        amount: credit.amount.toFixed(2),
    }));

    const paymentActivities = payments.map((payment) => ({
        id: payment.id,
        type: "PAYMENT" as const,
        date: formatDate(payment.pay_date),
        customerId: payment.customer_id,
        customerName: payment.customers.name,
        details: payment.mode,
        amount: payment.amount.toFixed(2),
    }));

    return [...creditActivities, ...paymentActivities]
        .sort((a, b) => {
            const dateComparison = b.date!.localeCompare(a.date!);

            if (dateComparison !== 0) {
                return dateComparison;
            }

            return b.id - a.id;
        })
        .slice(0, 10);
}

type TrendPeriod = "7d" | "30d" | "3m" | "6m" | "1y";

function formatTrendDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function getTrendRange(period: TrendPeriod) {
    const { year, month, day } = getBusinessDateParts();
    const today = toDatabaseDate(year, month, day);

    const isDaily = period === "7d" || period === "30d";

    let startDate: Date;
    let bucketCount: number;

    if (period === "7d") {
        startDate = new Date(today);
        startDate.setUTCDate(startDate.getUTCDate() - 6);
        bucketCount = 7;
    } else if (period === "30d") {
        startDate = new Date(today);
        startDate.setUTCDate(startDate.getUTCDate() - 29);
        bucketCount = 30;
    } else {
        const months =
            period === "3m" ? 3 :
            period === "6m" ? 6 : 12;

        startDate = toDatabaseDate(year, month - months + 1, 1);
        bucketCount = months;
    }

    return {
        today,
        startDate,
        bucketCount,
        grouping: isDaily ? "daily" as const : "monthly" as const,
    };
}

function getTrendBuckets(
    startDate: Date,
    count: number,
    grouping: "daily" | "monthly"
) {
    return Array.from({ length: count }, (_, index) => {
        const date = new Date(startDate);

        if (grouping === "daily") {
            date.setUTCDate(date.getUTCDate() + index);
        } else {
            date.setUTCMonth(date.getUTCMonth() + index);
        }

        return {
            key: grouping === "daily"
                ? formatTrendDate(date)
                : formatTrendDate(date).slice(0, 7),
        };
    });
}

export async function getDashboardTrends(period: TrendPeriod) {
    const {
        today,
        startDate,
        bucketCount,
        grouping,
    } = getTrendRange(period);

    const dateFormat =
        grouping === "daily" ? "%Y-%m-%d" : "%Y-%m";

    const [creditResults, paymentResults] = await Promise.all([
        prisma.$queryRaw<
            { bucket: string; total: Prisma.Decimal }[]
        >`
            SELECT
                bucket,
                COALESCE(SUM(amount), 0) AS total
            FROM (
                SELECT
                    DATE_FORMAT(entry_date, ${dateFormat}) AS bucket,
                    amount
                FROM credit_entries
                WHERE entry_date >= ${startDate}
                  AND entry_date <= ${today}
            ) AS credit_data
            GROUP BY bucket
            ORDER BY bucket ASC
        `,

        prisma.$queryRaw<
            { bucket: string; total: Prisma.Decimal }[]
        >`
            SELECT
                bucket,
                COALESCE(SUM(amount), 0) AS total
            FROM (
                SELECT
                    DATE_FORMAT(pay_date, ${dateFormat}) AS bucket,
                    amount
                FROM payments
                WHERE pay_date >= ${startDate}
                  AND pay_date <= ${today}
            ) AS payment_data
            GROUP BY bucket
            ORDER BY bucket ASC
        `,
    ]);

    const creditsMap = new Map(
        creditResults.map((item) => [
            item.bucket,
            formatMoney(item.total),
        ])
    );

    const paymentsMap = new Map(
        paymentResults.map((item) => [
            item.bucket,
            formatMoney(item.total),
        ])
    );

    const buckets = getTrendBuckets(
        startDate,
        bucketCount,
        grouping
    );

    return {
        grouping,
        creditVsPayments: buckets.map(({ key }) => ({
            date: key,
            credits: creditsMap.get(key) ?? "0.00",
            payments: paymentsMap.get(key) ?? "0.00",
        })),
    };
}