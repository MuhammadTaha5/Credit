import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import type { BulkCreditRequest } from "./bulk-credits.validation";

export class BulkCreditServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "BulkCreditServiceError";
    }
}

function toDatabaseDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

function addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return result;
}

function formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function getBalanceType(balance: Prisma.Decimal) {
    if (balance.greaterThan(0)) return "receivable";
    if (balance.lessThan(0)) return "advance";
    return "settled";
}

function formatCredit(credit: {
    id: number;
    customer_id: number;
    entry_date: Date;
    due_date: Date | null;
    bill_no: string;
    invoice_no: string | null;
    amount: Prisma.Decimal;
    description: string | null;
    bill_image: string | null;
    created_at: Date | null;
}) {
    return {
        id: credit.id,
        customerId: credit.customer_id,
        entryDate: formatDate(credit.entry_date),
        dueDate: credit.due_date ? formatDate(credit.due_date) : null,
        billNo: credit.bill_no,
        invoiceNo: credit.invoice_no,
        amount: credit.amount.toFixed(2),
        description: credit.description,
        billImage: credit.bill_image,
        hasBillImage: Boolean(credit.bill_image),
        createdAt: credit.created_at,
    };
}

export async function createBulkCreditEntries(
    input: BulkCreditRequest,
    userId: number,
    ipAddress: string | null
) {
    return prisma.$transaction(
        async (tx) => {
            /*
             * 1. Collect unique customer IDs.
             */
            const customerIds = [
                ...new Set(input.credits.map((credit) => credit.customerId)),
            ];

            /*
             * 2. Confirm that all customers exist and retrieve credit limits.
             */
            const customers = await tx.customers.findMany({
                where: {
                    id: { in: customerIds },
                },
                select: {
                    id: true,
                    name: true,
                    credit_limit: true,
                },
            });

            const customerMap = new Map(
                customers.map((customer) => [customer.id, customer])
            );

            const missingCustomerIds = customerIds.filter(
                (id) => !customerMap.has(id)
            );

            if (missingCustomerIds.length > 0) {
                throw new BulkCreditServiceError(
                    `Customer(s) not found: ${missingCustomerIds.join(", ")}`,
                    404
                );
            }

            /*
             * 3. Reject duplicate bill numbers within this batch.
             * Bill numbers are compared case-insensitively.
             */
            const batchBillNumbers = new Set<string>();

            for (const credit of input.credits) {
                const key = `${credit.customerId}:${credit.billNo.trim().toLowerCase()}`;

                if (batchBillNumbers.has(key)) {
                    throw new BulkCreditServiceError(
                        `Duplicate bill number "${credit.billNo}" for customer ID ${credit.customerId} in this batch`,
                        400
                    );
                }

                batchBillNumbers.add(key);
            }

            /*
             * 4. Check bill numbers against existing credit entries.
             */
            const existingCredits = await tx.credit_entries.findMany({
                where: {
                    OR: input.credits.map((credit) => ({
                        customer_id: credit.customerId,
                        bill_no: credit.billNo.trim(),
                    })),
                },
                select: {
                    customer_id: true,
                    bill_no: true,
                },
            });

            if (existingCredits.length > 0) {
                const duplicate = existingCredits[0];

                throw new BulkCreditServiceError(
                    `Bill number "${duplicate.bill_no}" already exists for customer ID ${duplicate.customer_id}`,
                    409
                );
            }

            /*
             * 5. Read current balances.
             */
            const balanceRecords = await tx.customer_balance.findMany({
                where: {
                    id: { in: customerIds },
                },
                select: {
                    id: true,
                    balance: true,
                },
            });

            const currentBalanceMap = new Map(
                balanceRecords.map((record) => [
                    record.id,
                    new Prisma.Decimal(record.balance.toString()),
                ])
            );

            /*
             * 6. Calculate total new credit per customer.
             */
            const additionalCreditMap = new Map<number, Prisma.Decimal>();

            for (const credit of input.credits) {
                const currentTotal =
                    additionalCreditMap.get(credit.customerId) ??
                    new Prisma.Decimal(0);

                additionalCreditMap.set(
                    credit.customerId,
                    currentTotal.plus(new Prisma.Decimal(credit.amount))
                );
            }

            /*
             * 7. Check credit limits using the projected balances.
             */
            const warnings: Array<{
                customerId: number;
                customerName: string;
                creditLimit: string;
                currentBalance: string;
                additionalCredit: string;
                projectedBalance: string;
                message: string;
            }> = [];

            for (const [customerId, additionalCredit] of additionalCreditMap) {
                const customer = customerMap.get(customerId)!;

                const currentBalance =
                    currentBalanceMap.get(customerId) ??
                    new Prisma.Decimal(0);

                const projectedBalance = currentBalance.plus(additionalCredit);
                const creditLimit = customer.credit_limit
                    ? new Prisma.Decimal(customer.credit_limit.toString())
                    : null;

                if (
                    creditLimit &&
                    projectedBalance.greaterThan(creditLimit)
                ) {
                    const warning = {
                        customerId,
                        customerName: customer.name,
                        creditLimit: creditLimit.toFixed(2),
                        currentBalance: currentBalance.toFixed(2),
                        additionalCredit: additionalCredit.toFixed(2),
                        projectedBalance: projectedBalance.toFixed(2),
                        message: `Projected balance exceeds the credit limit for ${customer.name}.`,
                    };

                    if (!input.allowCreditLimitExceeded) {
                        throw new BulkCreditServiceError(
                            `${warning.message} Credit limit: ${warning.creditLimit}, projected balance: ${warning.projectedBalance}.`,
                            400
                        );
                    }

                    warnings.push(warning);
                }
            }

            /*
             * 8. Create all credit entries and audit logs.
             * Both operations are inside the same transaction.
             */
            const createdCredits = [];

            for (const creditInput of input.credits) {
                const entryDate = toDatabaseDate(creditInput.date);

                const dueDate = creditInput.dueDate
                    ? toDatabaseDate(creditInput.dueDate)
                    : addDays(entryDate, 30);

                const credit = await tx.credit_entries.create({
                    data: {
                        customer_id: creditInput.customerId,
                        entry_date: entryDate,
                        due_date: dueDate,
                        bill_no: creditInput.billNo.trim(),
                        invoice_no: creditInput.invoiceNo || null,
                        amount: creditInput.amount,
                        description: creditInput.description || null,
                        bill_image: null,
                    },
                    select: {
                        id: true,
                        customer_id: true,
                        entry_date: true,
                        due_date: true,
                        bill_no: true,
                        invoice_no: true,
                        amount: true,
                        description: true,
                        bill_image: true,
                        created_at: true,
                    },
                });

                await tx.audit_logs.create({
                    data: {
                        user_id: userId,
                        customer_id: creditInput.customerId,
                        entity_type: "credit",
                        entity_id: credit.id,
                        action: "created",
                        old_values: null,
                        new_values: JSON.stringify({
                            entryDate: formatDate(entryDate),
                            dueDate: formatDate(dueDate),
                            billNo: creditInput.billNo.trim(),
                            invoiceNo: creditInput.invoiceNo || null,
                            amount: creditInput.amount,
                            description: creditInput.description || null,
                            source: "bulk",
                        }),
                        reason: "Bulk credit creation",
                        ip_address: ipAddress,
                    },
                });

                createdCredits.push(formatCredit(credit));
            }

            /*
             * 9. Retrieve updated balances after all inserts.
             */
            const updatedBalanceRecords = await tx.customer_balance.findMany({
                where: {
                    id: { in: customerIds },
                },
                select: {
                    id: true,
                    balance: true,
                },
            });

            const customerBalances = updatedBalanceRecords.map((record) => {
                const balance = new Prisma.Decimal(record.balance.toString());
                const customer = customerMap.get(record.id)!;

                return {
                    customerId: record.id,
                    customerName: customer.name,
                    balance: balance.toFixed(2),
                    balanceType: getBalanceType(balance),
                    creditLimit: customer.credit_limit
                        ? new Prisma.Decimal(
                            customer.credit_limit.toString()
                        ).toFixed(2)
                        : null,
                };
            });

            return {
                totalCreated: createdCredits.length,
                credits: createdCredits,
                customerBalances,
                warnings,
            };
        },
        {
            maxWait: 10000,
            timeout: 30000,
        }
    );
}
export async function validateBulkCreditEntries(input: BulkCreditRequest) {
    const customerIds = [
        ...new Set(input.credits.map((credit) => credit.customerId)),
    ];

    const customers = await prisma.customers.findMany({
        where: { id: { in: customerIds } },
        select: {
            id: true,
            name: true,
            credit_limit: true,
        },
    });

    const customerMap = new Map(
        customers.map((customer) => [customer.id, customer])
    );

    const missingCustomerIds = customerIds.filter(
        (id) => !customerMap.has(id)
    );

    if (missingCustomerIds.length > 0) {
        throw new BulkCreditServiceError(
            `Customer(s) not found: ${missingCustomerIds.join(", ")}`,
            404
        );
    }

    // Check duplicates inside the submitted batch.
    const batchBillNumbers = new Set<string>();

    for (const credit of input.credits) {
        const key = `${credit.customerId}:${credit.billNo.trim().toLowerCase()}`;

        if (batchBillNumbers.has(key)) {
            throw new BulkCreditServiceError(
                `Duplicate bill number "${credit.billNo}" for customer ID ${credit.customerId} in this batch`,
                400
            );
        }

        batchBillNumbers.add(key);
    }

    // Check existing bill numbers.
    const existingCredits = await prisma.credit_entries.findMany({
        where: {
            OR: input.credits.map((credit) => ({
                customer_id: credit.customerId,
                bill_no: credit.billNo.trim(),
            })),
        },
        select: {
            customer_id: true,
            bill_no: true,
        },
    });

    if (existingCredits.length > 0) {
        const duplicate = existingCredits[0];

        throw new BulkCreditServiceError(
            `Bill number "${duplicate.bill_no}" already exists for customer ID ${duplicate.customer_id}`,
            409
        );
    }

    // Read current balances.
    const balanceRecords = await prisma.customer_balance.findMany({
        where: { id: { in: customerIds } },
        select: { id: true, balance: true },
    });

    const currentBalanceMap = new Map(
        balanceRecords.map((record) => [
            record.id,
            new Prisma.Decimal(record.balance.toString()),
        ])
    );

    // Aggregate submitted credits by customer.
    const additionalCreditMap = new Map<number, Prisma.Decimal>();

    for (const credit of input.credits) {
        const current =
            additionalCreditMap.get(credit.customerId) ??
            new Prisma.Decimal(0);

        additionalCreditMap.set(
            credit.customerId,
            current.plus(new Prisma.Decimal(credit.amount))
        );
    }

    const warnings: Array<{
        customerId: number;
        customerName: string;
        creditLimit: string;
        currentBalance: string;
        additionalCredit: string;
        projectedBalance: string;
        message: string;
    }> = [];

    const customerBalances = [];

    for (const [customerId, additionalCredit] of additionalCreditMap) {
        const customer = customerMap.get(customerId)!;

        const currentBalance =
            currentBalanceMap.get(customerId) ?? new Prisma.Decimal(0);

        const projectedBalance = currentBalance.plus(additionalCredit);

        const creditLimit = customer.credit_limit
            ? new Prisma.Decimal(customer.credit_limit.toString())
            : null;

        if (creditLimit && projectedBalance.greaterThan(creditLimit)) {
            const warning = {
                customerId,
                customerName: customer.name,
                creditLimit: creditLimit.toFixed(2),
                currentBalance: currentBalance.toFixed(2),
                additionalCredit: additionalCredit.toFixed(2),
                projectedBalance: projectedBalance.toFixed(2),
                message: `Projected balance exceeds the credit limit for ${customer.name}.`,
            };

            if (!input.allowCreditLimitExceeded) {
                throw new BulkCreditServiceError(
                    `${warning.message} Credit limit: ${warning.creditLimit}, projected balance: ${warning.projectedBalance}.`,
                    400
                );
            }

            warnings.push(warning);
        }

        customerBalances.push({
            customerId,
            customerName: customer.name,
            currentBalance: currentBalance.toFixed(2),
            additionalCredit: additionalCredit.toFixed(2),
            projectedBalance: projectedBalance.toFixed(2),
            creditLimit: creditLimit?.toFixed(2) ?? null,
        });
    }

    return {
        valid: true,
        totalRows: input.credits.length,
        customerBalances,
        warnings,
    };
}