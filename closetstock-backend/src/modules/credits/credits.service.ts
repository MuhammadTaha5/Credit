
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

import { prisma } from "../../config/prisma";
import type {
    CreateCreditInput,
    UpdateCreditInput,
} from "./credits.validation";

const BILL_DIR = path.resolve(process.cwd(), "uploads/bills");

fs.mkdirSync(BILL_DIR, { recursive: true });

export class CreditServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "CreditServiceError";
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


function toCents(value: string | number | { toString(): string }): bigint {
    const text = value.toString();
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);

    if (!match) {
        throw new CreditServiceError(
            `Invalid monetary value: ${text}`,
            400
        );
    }

    const whole = BigInt(match[1]);
    const fraction = BigInt((match[2] ?? "").padEnd(2, "0"));

    return whole * 100n + fraction;
}

function fromCents(value: bigint): string {
    const whole = value / 100n;
    const fraction = (value % 100n).toString().padStart(2, "0");

    return `${whole}.${fraction}`;
}


function formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function getStoredImagePath(relativePath: string): string {
    const filename = path.basename(relativePath);

    if (
        relativePath !== `uploads/bills/${filename}` ||
        filename === "." ||
        filename === ".."
    ) {
        throw new CreditServiceError("Invalid bill image path", 400);
    }

    const absolutePath = path.resolve(BILL_DIR, filename);

    if (!absolutePath.startsWith(`${BILL_DIR}${path.sep}`)) {
        throw new CreditServiceError("Invalid bill image path", 400);
    }

    return absolutePath;
}

function formatCredit(credit: {
    id: number;
    customer_id: number;
    entry_date: Date;
    due_date: Date | null;
    bill_no: string;
    invoice_no: string | null;
    amount: { toFixed: (digits: number) => string };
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


export async function createCreditEntry(
    customerId: number,
    input: CreateCreditInput,
    temporaryImagePath?: string,
    imageExtension?: string
) {
    const customer = await prisma.customers.findUnique({
        where: { id: customerId },
        select: { id: true },
    });

    if (!customer) {
        throw new CreditServiceError("Customer not found", 404);
    }

    const entryDate = toDatabaseDate(input.entryDate);
    const dueDate = input.dueDate
        ? toDatabaseDate(input.dueDate)
        : addDays(entryDate, 30);

    let permanentImagePath: string | undefined;
    let relativeImagePath: string | null = null;
    let transactionCompleted = false;

    try {
        // Move the uploaded image to permanent storage.
        if (temporaryImagePath && imageExtension) {
            const filename = `${randomUUID()}.${imageExtension}`;

            permanentImagePath = path.join(BILL_DIR, filename);
            relativeImagePath = `uploads/bills/${filename}`;

            await fs.promises.rename(
                temporaryImagePath,
                permanentImagePath
            );
        }

        const result = await prisma.$transaction(
            async (tx) => {
                // 1. Create the new credit entry.
                const credit = await tx.credit_entries.create({
                    data: {
                        customer_id: customerId,
                        entry_date: entryDate,
                        due_date: dueDate,
                        bill_no: input.billNo,
                        invoice_no: input.invoiceNo || null,
                        amount: input.amount,
                        description: input.description || null,
                        bill_image: relativeImagePath,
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

                // 2. Calculate the new credit's outstanding amount.
                let remainingCredit = toCents(credit.amount);
                let advanceApplied = 0n;

                const advanceAllocations: {
                    paymentId: number;
                    allocatedAmount: string;
                }[] = [];

                // 3. Retrieve previous payments in FIFO order.
                const payments = await tx.payments.findMany({
                    where: {
                        customer_id: customerId,
                    },
                    orderBy: [
                        { pay_date: "asc" },
                        { id: "asc" },
                    ],
                    include: {
                        payment_allocations: {
                            select: {
                                allocated_amount: true,
                            },
                        },
                    },
                });

                // 4. Apply available unallocated payment amounts.
                for (const payment of payments) {
                    if (remainingCredit <= 0n) {
                        break;
                    }

                    const paymentAmount = toCents(payment.amount);

                    const alreadyAllocated =
                        payment.payment_allocations.reduce(
                            (total, allocation) =>
                                total + toCents(allocation.allocated_amount),
                            0n
                        );

                    const availableAdvance =
                        paymentAmount - alreadyAllocated;

                    if (availableAdvance < 0n) {
                        throw new CreditServiceError(
                            `Payment ${payment.id} has allocations exceeding its payment amount.`,
                            409
                        );
                    }

                    if (availableAdvance === 0n) {
                        continue;
                    }

                    const allocationAmount =
                        availableAdvance < remainingCredit
                            ? availableAdvance
                            : remainingCredit;

                    // 5. Create the allocation.
                    await tx.payment_allocations.create({
                        data: {
                            payment_id: payment.id,
                            credit_entry_id: credit.id,
                            allocated_amount: fromCents(allocationAmount),
                        },
                    });

                    remainingCredit -= allocationAmount;
                    advanceApplied += allocationAmount;

                    advanceAllocations.push({
                        paymentId: payment.id,
                        allocatedAmount: fromCents(allocationAmount),
                    });
                }

                // 6. Get the updated customer balance.
                const balanceRecord =
                    await tx.customer_balance.findFirst({
                        where: { id: customerId },
                        select: { balance: true },
                    });

                const balance = Number(
                    (balanceRecord?.balance ?? 0).toString()
                );

                return {
                    credit,
                    balance,
                    advanceApplied,
                    remainingCredit,
                    advanceAllocations,
                };
            },
            {
                isolationLevel: "Serializable",
            }
        );

        transactionCompleted = true;

        return {
            ...formatCredit(result.credit),

            customerBalance: result.balance.toFixed(2),

            balanceType: result.balance > 0
                ? "receivable"
                : result.balance < 0
                    ? "advance"
                    : "settled",

            advanceApplied: fromCents(result.advanceApplied),

            remainingCredit: fromCents(result.remainingCredit),

            advanceAllocations: result.advanceAllocations,
        };
    } catch (error) {
        // If the database transaction fails, remove the uploaded image.
        if (permanentImagePath && !transactionCompleted) {
            await fs.promises
                .unlink(permanentImagePath)
                .catch(() => undefined);
        }

        throw error;
    }
}

export async function getCreditById(
    customerId: number,
    creditId: number
) {
    const credit = await prisma.credit_entries.findFirst({
        where: {
            id: creditId,
            customer_id: customerId,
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

    if (!credit) {
        throw new CreditServiceError("Credit entry not found", 404);
    }

    return formatCredit(credit);
}

export async function updateCreditEntry(
    customerId: number,
    creditId: number,
    input: UpdateCreditInput,
    userId: number,
    ipAddress: string | null,
    temporaryImagePath?: string,
    imageExtension?: string
) {
    const existing = await prisma.credit_entries.findFirst({
        where: {
            id: creditId,
            customer_id: customerId,
        },
    });

    if (!existing) {
        throw new CreditServiceError("Credit entry not found", 404);
    }

    const nextEntryDate = input.entryDate
        ? toDatabaseDate(input.entryDate)
        : existing.entry_date;

    const nextDueDate = input.dueDate !== undefined
        ? input.dueDate === null
            ? null
            : toDatabaseDate(input.dueDate)
        : existing.due_date;

    if (nextDueDate && nextDueDate < nextEntryDate) {
        throw new CreditServiceError(
            "Due date cannot be before entry date",
            400
        );
    }

    if (temporaryImagePath && input.removeBillImage) {
        throw new CreditServiceError(
            "Cannot upload and remove a bill image in the same request",
            400
        );
    }

    const oldImagePath = existing.bill_image
        ? getStoredImagePath(existing.bill_image)
        : null;

    let newAbsoluteImagePath: string | undefined;
    let newRelativeImagePath: string | null = null;

    if (temporaryImagePath && imageExtension) {
        const filename = `${randomUUID()}.${imageExtension}`;
        newAbsoluteImagePath = path.join(BILL_DIR, filename);
        newRelativeImagePath = `uploads/bills/${filename}`;

        await fs.promises.rename(
            temporaryImagePath,
            newAbsoluteImagePath
        );
    }

    const updateData = {
        ...(input.entryDate !== undefined && {
            entry_date: nextEntryDate,
        }),
        ...(input.dueDate !== undefined && {
            due_date: nextDueDate,
        }),
        ...(input.billNo !== undefined && {
            bill_no: input.billNo,
        }),
        ...(input.invoiceNo !== undefined && {
            invoice_no: input.invoiceNo,
        }),
        ...(input.amount !== undefined && {
            amount: input.amount,
        }),
        ...(input.description !== undefined && {
            description: input.description,
        }),
        ...(newRelativeImagePath && {
            bill_image: newRelativeImagePath,
        }),
        ...(input.removeBillImage && {
            bill_image: null,
        }),
    };

    const oldValues = {
        entryDate: formatDate(existing.entry_date),
        dueDate: existing.due_date
            ? formatDate(existing.due_date)
            : null,
        billNo: existing.bill_no,
        invoiceNo: existing.invoice_no,
        amount: existing.amount.toFixed(2),
        description: existing.description,
        billImage: existing.bill_image,
    };

    const newValues = {
        entryDate: formatDate(nextEntryDate),
        dueDate: nextDueDate ? formatDate(nextDueDate) : null,
        billNo: input.billNo ?? existing.bill_no,
        invoiceNo: input.invoiceNo !== undefined
            ? input.invoiceNo
            : existing.invoice_no,
        amount: input.amount ?? existing.amount.toFixed(2),
        description: input.description !== undefined
            ? input.description
            : existing.description,
        billImage: newRelativeImagePath
            ?? (input.removeBillImage ? null : existing.bill_image),
    };

    let updated;

    try {
        updated = await prisma.$transaction(async (tx) => {
            const credit = await tx.credit_entries.update({
                where: { id: creditId },
                data: updateData,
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
                    customer_id: customerId,
                    entity_type: "credit",
                    entity_id: creditId,
                    action: "updated",
                    old_values: JSON.stringify(oldValues),
                    new_values: JSON.stringify(newValues),
                    reason: input.reason,
                    ip_address: ipAddress,
                },
            });

            return credit;
        });
    } catch (error) {
        if (newAbsoluteImagePath) {
            await fs.promises.unlink(newAbsoluteImagePath).catch(() => undefined);
        }

        throw error;
    }

    // Delete the previous image only after the database transaction commits.
    if (
        oldImagePath &&
        (newRelativeImagePath || input.removeBillImage)
    ) {
        await fs.promises.unlink(oldImagePath).catch(() => undefined);
    }

    const balanceRecord = await prisma.customer_balance.findFirst({
        where: { id: customerId },
        select: { balance: true },
    });

    const balance = Number(
        (balanceRecord?.balance ?? 0).toString()
    );

    return {
        ...formatCredit(updated),
        customerBalance: balance.toFixed(2),
        balanceType: balance > 0
            ? "receivable"
            : balance < 0
                ? "advance"
                : "settled",
    };
}

export async function getCreditImagePath(
    customerId: number,
    creditId: number
): Promise<string> {
    const credit = await prisma.credit_entries.findFirst({
        where: {
            id: creditId,
            customer_id: customerId,
        },
        select: {
            bill_image: true,
        },
    });

    if (!credit || !credit.bill_image) {
        throw new CreditServiceError("Bill image not found", 404);
    }

    const imagePath = getStoredImagePath(credit.bill_image);

    try {
        await fs.promises.access(imagePath, fs.constants.R_OK);
    } catch {
        throw new CreditServiceError("Bill image file not found", 404);
    }

    return imagePath;
}
