
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

import { prisma } from "../../config/prisma";
import type { CreatePaymentsInput } from "./payments.validation";

const PROOF_DIR = path.resolve(process.cwd(), "uploads/payment-proofs");

export class PaymentServiceError extends Error {
    statusCode: number;

    constructor(message: string, statusCode = 400) {
        super(message);
        this.name = "PaymentServiceError";
        this.statusCode = statusCode;
    }
}

type PaymentProof = {
    tempPath: string;
    extension: string;
};

type CreatePaymentsServiceInput = {
    customerId: number;
    userId: number;
    ipAddress?: string;
    data: CreatePaymentsInput;
    proofFiles: Map<string, PaymentProof>;
};

type PreparedProof = {
    fieldName: string;
    permanentPath: string;
    tempPath: string;
};

function dateFromString(value: string): Date {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
}

// Convert decimal money to integer cents to avoid floating-point errors.
function toCents(value: string | number | { toString(): string }): bigint {
    const text = value.toString();
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);

    if (!match) {
        throw new PaymentServiceError(`Invalid monetary value: ${text}`);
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

async function removeFiles(paths: string[]): Promise<void> {
    await Promise.all(
        paths.map((filePath) =>
            fs.promises.unlink(filePath).catch(() => undefined)
        )
    );
}

export async function createPayments(input: CreatePaymentsServiceInput) {
    const {
        customerId,
        userId,
        ipAddress,
        data,
        proofFiles,
    } = input;

    await fs.promises.mkdir(PROOF_DIR, { recursive: true });

    // Make sure every declared proof has an uploaded file.
    const expectedProofFields = new Set(
        data.payments
            .map((payment) => payment.proofField)
            .filter((field): field is string => Boolean(field))
    );

    for (const fieldName of expectedProofFields) {
        if (!proofFiles.has(fieldName)) {
            throw new PaymentServiceError(
                `Proof image is required for ${fieldName}`
            );
        }
    }

    // Reject files that were uploaded but not referenced in the JSON data.
    for (const fieldName of proofFiles.keys()) {
        if (!expectedProofFields.has(fieldName)) {
            throw new PaymentServiceError(
                `Uploaded proof ${fieldName} is not referenced by any payment`
            );
        }
    }

    // Move validated proof images to permanent storage before the DB transaction.
    // If the transaction fails, these files are removed.
    const preparedProofs: PreparedProof[] = [];

    try {
        for (const [fieldName, proof] of proofFiles.entries()) {
            const filename = `${randomUUID()}.${proof.extension}`;
            const permanentPath = path.join(PROOF_DIR, filename);

            await fs.promises.rename(proof.tempPath, permanentPath);

            preparedProofs.push({
                fieldName,
                permanentPath,
                tempPath: proof.tempPath,
            });
        }

        const permanentPathByField = new Map(
            preparedProofs.map((proof) => [
                proof.fieldName,
                proof.permanentPath,
            ])
        );

        const result = await prisma.$transaction(
            async (tx) => {
                const customer = await tx.customers.findUnique({
                    where: { id: customerId },
                    select: { id: true },
                });

                if (!customer) {
                    throw new PaymentServiceError(
                        "Customer not found",
                        404
                    );
                }

                // Fetch all credit entries in FIFO order.
                // Existing allocations are used to calculate each bill's outstanding amount.
                const creditEntries = await tx.credit_entries.findMany({
                    where: { customer_id: customerId },
                    orderBy: [
                        { entry_date: "asc" },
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

                // Maintain outstanding amounts in memory so multiple payments
                // in this same batch cannot allocate the same balance twice.
                const outstandingByCreditId = new Map<number, bigint>();

                for (const credit of creditEntries) {
                    const creditAmount = toCents(credit.amount);

                    const alreadyAllocated =
                        credit.payment_allocations.reduce(
                            (total, allocation) =>
                                total + toCents(allocation.allocated_amount),
                            0n
                        );

                    const outstanding = creditAmount - alreadyAllocated;

                    if (outstanding < 0n) {
                        throw new PaymentServiceError(
                            `Credit entry ${credit.id} has allocations exceeding its amount. Please review its allocation records.`,
                            409
                        );
                    }

                    if (outstanding > 0n) {
                        outstandingByCreditId.set(credit.id, outstanding);
                    }
                }

                const batchId = randomUUID();

                const createdPayments = [];
                const allAllocations = [];

                let totalPaymentCents = 0n;
                let totalAllocatedCents = 0n;
                let totalUnallocatedCents = 0n;

                // Process payments in the exact order submitted.
                for (let index = 0; index < data.payments.length; index++) {
                    const paymentInput = data.payments[index];
                    const paymentAmount = toCents(paymentInput.amount);

                    totalPaymentCents += paymentAmount;

                    const proofImage = paymentInput.proofField
                        ? permanentPathByField.get(paymentInput.proofField)
                        : undefined;

                    if (paymentInput.proofField && !proofImage) {
                        throw new PaymentServiceError(
                            `Proof image for ${paymentInput.proofField} is missing`
                        );
                    }

                    const payment = await tx.payments.create({
                        data: {
                            customer_id: customerId,
                            pay_date: dateFromString(data.payDate),
                            amount: paymentInput.amount,
                            mode: paymentInput.mode,
                            description: paymentInput.description || null,
                            proof_image: proofImage
                                ? path.relative(process.cwd(), proofImage).replace(/\\/g, "/")
                                : null,
                            batch_id: batchId,
                        },
                    });

                    let remainingPayment = paymentAmount;
                    const paymentAllocations = [];

                    // FIFO: oldest outstanding credit first.
                    for (const credit of creditEntries) {
                        if (remainingPayment <= 0n) break;

                        const outstanding =
                            outstandingByCreditId.get(credit.id) ?? 0n;

                        if (outstanding <= 0n) continue;

                        const allocationAmount =
                            remainingPayment < outstanding
                                ? remainingPayment
                                : outstanding;

                        await tx.payment_allocations.create({
                            data: {
                                payment_id: payment.id,
                                credit_entry_id: credit.id,
                                allocated_amount: fromCents(allocationAmount),
                            },
                        });

                        remainingPayment -= allocationAmount;

                        outstandingByCreditId.set(
                            credit.id,
                            outstanding - allocationAmount
                        );

                        totalAllocatedCents += allocationAmount;

                        const allocation = {
                            creditEntryId: credit.id,
                            billNo: credit.bill_no,
                            allocatedAmount: fromCents(allocationAmount),
                        };

                        paymentAllocations.push(allocation);
                        allAllocations.push({
                            paymentId: payment.id,
                            ...allocation,
                        });
                    }

                    // Remaining amount is an advance, not a bill allocation.
                    totalUnallocatedCents += remainingPayment;

                    const paymentResult = {
                        id: payment.id,
                        customerId,
                        payDate: data.payDate,
                        amount: payment.amount.toString(),
                        mode: payment.mode,
                        description: payment.description,
                        proofImage: payment.proof_image,
                        batchId,
                        allocations: paymentAllocations,
                        allocatedAmount: fromCents(
                            paymentAmount - remainingPayment
                        ),
                        unallocatedAmount: fromCents(remainingPayment),
                    };

                    createdPayments.push(paymentResult);

                    // Keep financial audit history in the same transaction.
                    await tx.audit_logs.create({
                        data: {
                            user_id: userId,
                            customer_id: customerId,
                            entity_type: "payment",
                            entity_id: payment.id,
                            action: "created",
                            new_values: JSON.stringify({
                                payDate: data.payDate,
                                amount: payment.amount.toString(),
                                mode: payment.mode,
                                description: payment.description,
                                batchId,
                                allocations: paymentAllocations,
                                unallocatedAmount: fromCents(remainingPayment),
                            }),
                            ip_address: ipAddress ?? null,
                        },
                    });
                }

                const customerBalance =
                    await tx.customer_balance.findFirst({
                        where: { id: customerId },
                        select: { balance: true },
                    });

                return {
                    batchId,
                    payments: createdPayments,
                    allocations: allAllocations,
                    summary: {
                        paymentCount: createdPayments.length,
                        totalPaymentAmount: fromCents(totalPaymentCents),
                        totalAllocatedAmount: fromCents(totalAllocatedCents),
                        totalUnallocatedAdvance: fromCents(
                            totalUnallocatedCents
                        ),
                        customerBalance: customerBalance?.balance.toString() ?? "0.00",
                    },
                };
            },
            {
                isolationLevel: "Serializable",
            }
        );

        return result;
    } catch (error) {
        // Remove every permanent proof file if the transaction fails.
        await removeFiles(
            preparedProofs.map((proof) => proof.permanentPath)
        );

        throw error;
    }
}
export class PaymentProofNotFoundError extends Error {
    constructor() {
        super("Payment proof image not found");
        this.name = "PaymentProofNotFoundError";
    }
}

export async function getPaymentProofFile(
    customerId: number,
    paymentId: number
): Promise<string> {
    const payment = await prisma.payments.findFirst({
        where: {
            id: paymentId,
            customer_id: customerId,
        },
        select: {
            proof_image: true,
        },
    });

    if (!payment?.proof_image) {
        throw new PaymentProofNotFoundError();
    }

    const proofDirectory = path.resolve(
        process.cwd(),
        "uploads/payment-proofs"
    );

    // Only allow filenames stored inside the payment proof directory.
    const filename = path.basename(payment.proof_image);
    const absolutePath = path.resolve(proofDirectory, filename);

    if (path.dirname(absolutePath) !== proofDirectory) {
        throw new PaymentProofNotFoundError();
    }

    try {
        await fs.promises.access(absolutePath);
    } catch {
        throw new PaymentProofNotFoundError();
    }

    return absolutePath;
}

