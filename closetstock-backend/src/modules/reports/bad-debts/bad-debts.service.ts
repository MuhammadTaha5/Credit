import { Prisma } from "@prisma/client";
import { prisma } from "../../../config/prisma";
import type { BadDebtsQuery } from "./bad-debts.validation";

export class BadDebtsServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number = 400
    ) {
        super(message);
        this.name = "BadDebtsServiceError";
    }
}

function getCutoffDate(months: number): Date {
    const today = new Date();

    // Use UTC date-only values to avoid time-of-day and timezone issues.
    const year = today.getUTCFullYear();
    const month = today.getUTCMonth();
    const day = today.getUTCDate();

    // Move to the target month, then clamp the day to that month's last day.
    const targetMonth = month - months;
    const firstDayOfTargetMonth = new Date(
        Date.UTC(year, targetMonth, 1)
    );

    const lastDayOfTargetMonth = new Date(
        Date.UTC(
            firstDayOfTargetMonth.getUTCFullYear(),
            firstDayOfTargetMonth.getUTCMonth() + 1,
            0
        )
    ).getUTCDate();

    return new Date(
        Date.UTC(
            firstDayOfTargetMonth.getUTCFullYear(),
            firstDayOfTargetMonth.getUTCMonth(),
            Math.min(day, lastDayOfTargetMonth)
        )
    );
}

function formatDate(date: Date | null): string | null {
    if (!date) return null;

    return date.toISOString().slice(0, 10);
}

function formatMoney(value: Prisma.Decimal | number): string {
    return Number(value).toFixed(2);
}

export async function getBadDebtsReport(query: BadDebtsQuery) {
    const cutoffDate = getCutoffDate(query.months);

    // 1. Get customers with a positive outstanding balance.
    const balances = await prisma.customer_balance.findMany({
        where: {
            balance: {
                gt: new Prisma.Decimal(0),
                gte: new Prisma.Decimal(query.minBalance),
            },
        },
        select: {
            id: true,
            name: true,
            phone: true,
            balance: true,
        },
    });

    if (balances.length === 0) {
        return {
            totalBadDebt: "0.00",
            totalCustomers: 0,
            cutoffDate: formatDate(cutoffDate),
            months: query.months,
            minBalance: formatMoney(query.minBalance),
            message: `No payment since ${formatDate(cutoffDate)}`,
            customers: [],
        };
    }

    // 2. Get the latest payment date for each customer.
    const latestPayments = await prisma.payments.groupBy({
        by: ["customer_id"],
        _max: {
            pay_date: true,
        },
    });

    const latestPaymentMap = new Map<number, Date | null>(
        latestPayments.map((payment) => [
            payment.customer_id,
            payment._max.pay_date,
        ])
    );

    // 3. Keep customers who have not paid on or after the cutoff date.
    const badDebtCustomers = balances
        .filter((customer) => {
            const lastPaymentDate =
                latestPaymentMap.get(customer.id) ?? null;

            return (
                lastPaymentDate === null ||
                lastPaymentDate.getTime() < cutoffDate.getTime()
            );
        })
        .map((customer) => {
            const lastPaymentDate =
                latestPaymentMap.get(customer.id) ?? null;

            return {
                id: customer.id,
                name: customer.name,
                phone: customer.phone,
                outstandingBalance: formatMoney(customer.balance),
                lastPaymentDate: formatDate(lastPaymentDate),
            };
        })
        .sort(
            (a, b) =>
                Number(b.outstandingBalance) -
                Number(a.outstandingBalance)
        );

    // 4. Calculate the total bad debt.
    const totalBadDebt = badDebtCustomers.reduce(
        (total, customer) =>
            total.plus(new Prisma.Decimal(customer.outstandingBalance)),
        new Prisma.Decimal(0)
    );

    return {
        totalBadDebt: formatMoney(totalBadDebt),
        totalCustomers: badDebtCustomers.length,
        cutoffDate: formatDate(cutoffDate),
        months: query.months,
        minBalance: formatMoney(query.minBalance),
        message: `No payment since ${formatDate(cutoffDate)}`,
        customers: badDebtCustomers,
    };
}