import { prisma } from "../../config/prisma";
import type { LedgerQuery } from "./ledger.validation";

type LedgerType = "opening" | "credit" | "payment";

interface LedgerTransaction {
    id: string;
    date: string;
    type: LedgerType;
    billNo: string | null;
    invoiceNo: string | null;
    description: string | null;
    debit: string;
    credit: string;
    balance: string;
    dueDate: string | null;
    status: "Unpaid" | "Partially Paid" | "Paid" | null;
    proofUrl: string | null;
    sortId: number;
}

interface LedgerFilters {
    from?: string;
    to?: string;
    type: LedgerQuery["type"];
    page: number;
    limit: number;
}

// Convert database decimal values to integer cents.
// This avoids floating-point arithmetic for money.
function toCents(value: { toFixed: (digits: number) => string } | string | number): bigint {
    const decimal =
        typeof value === "object" ? value.toFixed(2) : Number(value).toFixed(2);

    const match = /^(-?)(\d+)\.(\d{2})$/.exec(decimal);

    if (!match) {
        throw new Error(`Invalid monetary value: ${decimal}`);
    }

    const sign = match[1] === "-" ? -1n : 1n;
    const whole = BigInt(match[2]);
    const fraction = BigInt(match[3]);

    return sign * (whole * 100n + fraction);
}

function fromCents(value: bigint): string {
    const sign = value < 0n ? "-" : "";
    const absolute = value < 0n ? -value : value;

    const whole = absolute / 100n;
    const fraction = (absolute % 100n).toString().padStart(2, "0");

    return `${sign}${whole}.${fraction}`;
}

function formatDate(value: Date | null): string | null {
    if (!value) return null;

    return value.toISOString().slice(0, 10);
}

function compareTransactions(
    a: LedgerTransaction,
    b: LedgerTransaction
): number {
    if (a.date !== b.date) {
        return a.date.localeCompare(b.date);
    }

    const order: Record<LedgerType, number> = {
        opening: 0,
        credit: 1,
        payment: 2,
    };

    if (order[a.type] !== order[b.type]) {
        return order[a.type] - order[b.type];
    }

    return a.sortId - b.sortId;
}

export class LedgerNotFoundError extends Error {
    constructor() {
        super("Customer not found");
        this.name = "LedgerNotFoundError";
    }
}

export async function getCustomerLedger(
    customerId: number,
    filters: LedgerFilters
) {
    const customer = await prisma.customers.findUnique({
        where: { id: customerId },
        select: {
            id: true,
            opening_balance: true,
            opening_date: true,
            created_at: true,
        },
    });

    if (!customer) {
        throw new LedgerNotFoundError();
    }

    const [credits, payments] = await Promise.all([
        prisma.credit_entries.findMany({
            where: { customer_id: customerId },
            include: {
                payment_allocations: {
                    select: {
                        allocated_amount: true,
                    },
                },
            },
            orderBy: [{ entry_date: "asc" }, { id: "asc" }],
        }),

        prisma.payments.findMany({
            where: { customer_id: customerId },
            orderBy: [{ pay_date: "asc" }, { id: "asc" }],
        }),
    ]);

    const transactions: LedgerTransaction[] = [];

    // 1. Opening balance
    const openingBalance = toCents(customer.opening_balance);

    if (openingBalance !== 0n) {
        const openingDate =
            customer.opening_date ?? customer.created_at;

        if (openingDate) {
            transactions.push({
                id: `opening-${customer.id}`,
                date: formatDate(openingDate)!,
                type: "opening",
                billNo: null,
                invoiceNo: null,

                description: "Opening balance from manual system",
                debit: openingBalance > 0n
                    ? fromCents(openingBalance)
                    : "0.00",
                credit: openingBalance < 0n
                    ? fromCents(-openingBalance)
                    : "0.00",

                balance: "0.00",
                dueDate: null,
                status: null,
                proofUrl: null,
                sortId: 0,
            });
        }
    }

    // 2. Credit entries
    // Apply the opening advance virtually to outstanding credits in FIFO order.
    // A negative opening_balance represents a customer advance.
    let remainingOpeningAdvance =
        openingBalance < 0n ? -openingBalance : 0n;

    for (const credit of credits) {
        const amount = toCents(credit.amount);

        const actualAllocatedAmount = credit.payment_allocations.reduce(
            (total, allocation) => total + toCents(allocation.allocated_amount),
            0n
        );

        const outstandingBeforeOpening =
            amount > actualAllocatedAmount ? amount - actualAllocatedAmount : 0n;

        const openingAdvanceApplied =
            remainingOpeningAdvance < outstandingBeforeOpening
                ? remainingOpeningAdvance
                : outstandingBeforeOpening;

        remainingOpeningAdvance -= openingAdvanceApplied;

        const totalAllocatedAmount = actualAllocatedAmount + openingAdvanceApplied;
        const outstanding = amount - totalAllocatedAmount;

        let status: LedgerTransaction["status"];
        if (outstanding <= 0n) status = "Paid";
        else if (totalAllocatedAmount > 0n) status = "Partially Paid";
        else status = "Unpaid";

        transactions.push({
            id: `credit-${credit.id}`,
            date: formatDate(credit.entry_date)!,
            type: "credit",
            billNo: credit.bill_no,
            invoiceNo: credit.invoice_no,
            description: credit.description,
            debit: fromCents(amount),
            credit: "0.00",
            balance: "0.00",
            dueDate: formatDate(credit.due_date),
            status,
            proofUrl: credit.bill_image
                ? `/api/v1/customers/${customerId}/credits/${credit.id}/image`
                : null,
            sortId: credit.id,
        });
    }
    // 3. Payments
    for (const payment of payments) {
        const amount = toCents(payment.amount);

        transactions.push({
            id: `payment-${payment.id}`,
            date: formatDate(payment.pay_date)!,
            type: "payment",
            billNo: payment.mode,
            invoiceNo: null,
            description: payment.description,
            debit: "0.00",
            credit: fromCents(amount),
            balance: "0.00",
            dueDate: null,
            status: null,
            // Payment proof URL will be populated when the authenticated
            // payment-proof image endpoint is registered.
            proofUrl: payment.proof_image
                ? `/api/v1/customers/${customerId}/payments/${payment.id}/image`
                : null,
            sortId: payment.id,
        });
    }

    // 4. Sort the complete timeline before calculating balances.
    transactions.sort(compareTransactions);

    let runningBalance = 0n;

    for (const transaction of transactions) {
        runningBalance += toCents(transaction.debit);
        runningBalance -= toCents(transaction.credit);

        transaction.balance = fromCents(runningBalance);
    }

    // 5. Apply the date range after calculating all balances.
    const dateFilteredTransactions = transactions.filter((transaction) => {
        if (filters.from && transaction.date < filters.from) {
            return false;
        }

        if (filters.to && transaction.date > filters.to) {
            return false;
        }

        return true;
    });

    // Summary is date-filtered, but independent of the type filter.
    const totalDebit = dateFilteredTransactions.reduce(
        (total, transaction) => total + toCents(transaction.debit),
        0n
    );

    const totalCredit = dateFilteredTransactions.reduce(
        (total, transaction) => total + toCents(transaction.credit),
        0n
    );

    // Find the closing balance at the end of the selected period.
    // If no 'to' date is supplied, use the latest available transaction.
    const cutoffDate =
        filters.to ??
        transactions.reduce<string | null>(
            (latest, transaction) =>
                latest === null || transaction.date > latest
                    ? transaction.date
                    : latest,
            null
        );

    let closingBalance = 0n;

    if (cutoffDate) {
        const closingTransaction = [...transactions]
            .reverse()
            .find((transaction) => transaction.date <= cutoffDate);

        if (closingTransaction) {
            closingBalance = toCents(closingTransaction.balance);
        }
    }

    // 6. Apply the type filter after summary and balances are calculated.
    const filteredTransactions =
        filters.type === "all"
            ? dateFilteredTransactions
            : dateFilteredTransactions.filter(
                (transaction) => transaction.type === filters.type
            );

    // 7. Pagination
    const totalRecords = filteredTransactions.length;
    const totalPages = Math.ceil(totalRecords / filters.limit);
    const offset = (filters.page - 1) * filters.limit;

    const paginatedTransactions = filteredTransactions.slice(
        offset,
        offset + filters.limit
    );

    return {
        summary: {
            totalDebit: fromCents(totalDebit),
            totalCredit: fromCents(totalCredit),
            closingBalance: fromCents(closingBalance),
        },

        pagination: {
            page: filters.page,
            limit: filters.limit,
            totalRecords,
            totalPages,
        },

        transactions: paginatedTransactions.map(
            ({ sortId: _sortId, ...transaction }) => transaction
        ),
    };
}