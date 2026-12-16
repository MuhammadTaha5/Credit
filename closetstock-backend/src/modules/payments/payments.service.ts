
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

import { prisma } from "../../config/prisma";
import type {
    CreatePaymentsInput,
    BulkPaymentsInput,
} from "./payments.validation";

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
function toSignedCents(
    value: string | number | { toString(): string }
): bigint {
    const text = value.toString();
    const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);

    if (!match) {
        throw new PaymentServiceError(
            `Invalid monetary value: ${text}`
        );
    }

    const sign = match[1] === "-" ? -1n : 1n;
    const whole = BigInt(match[2]);
    const fraction = BigInt((match[3] ?? "").padEnd(2, "0"));

    return sign * (whole * 100n + fraction);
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




type BulkPaymentPreviewInput = {
    data: BulkPaymentsInput;
    proofFiles: Map<string, PaymentProof>;
};

export async function previewBulkPayments(
    input: BulkPaymentPreviewInput
) {
    const { data, proofFiles } = input;

    // Verify that every declared proof was uploaded.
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

    // Reject uploaded files that are not referenced by a payment.
    for (const fieldName of proofFiles.keys()) {
        if (!expectedProofFields.has(fieldName)) {
            throw new PaymentServiceError(
                `Uploaded proof ${fieldName} is not referenced by any payment`
            );
        }
    }

    return prisma.$transaction(
        async (tx) => {
            const customerIds = [
                ...new Set(data.payments.map((payment) => payment.customerId)),
            ];

            const customers = await tx.customers.findMany({
                where: {
                    id: { in: customerIds },
                },
                select: {
                    id: true,
                    name: true,
                    phone: true,
                },
            });

            const customerById = new Map(
                customers.map((customer) => [customer.id, customer])
            );

            // Reject the preview if any customer does not exist.
            for (const customerId of customerIds) {
                if (!customerById.has(customerId)) {
                    throw new PaymentServiceError(
                        `Customer ${customerId} not found`,
                        404
                    );
                }
            }

            // Fetch all credit entries for the selected customers in FIFO order.
            const creditEntries = await tx.credit_entries.findMany({
                where: {
                    customer_id: { in: customerIds },
                },
                orderBy: [
                    { customer_id: "asc" },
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

            // Track outstanding balances independently for each customer.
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

                outstandingByCreditId.set(credit.id, outstanding);
            }

            // Load current balances, including opening balances.
            const customerBalances = await tx.customer_balance.findMany({
                where: {
                    id: { in: customerIds },
                },
                select: {
                    id: true,
                    balance: true,
                },
            });

            const currentBalanceByCustomerId = new Map(
                customerBalances.map((balance) => [
                    balance.id,
                    toSignedCents(balance.balance),
                ])
            );

            const paymentRows = [];
            const customerSummaries = new Map<
                number,
                {
                    customerId: number;
                    customerName: string;
                    phone: string;
                    paymentCount: number;
                    totalPaymentCents: bigint;
                    totalAllocatedCents: bigint;
                    totalAdvanceCents: bigint;
                }
            >();

            let totalPaymentCents = 0n;
            let totalAllocatedCents = 0n;
            let totalAdvanceCents = 0n;

            // Process rows in submitted order.
            for (let index = 0; index < data.payments.length; index++) {
                const paymentInput = data.payments[index];
                const customer = customerById.get(paymentInput.customerId)!;

                const paymentAmount = toCents(paymentInput.amount);
                let remainingPayment = paymentAmount;

                const paymentAllocations = [];

                // Only allocate against this customer's credit entries.
                for (const credit of creditEntries) {
                    if (credit.customer_id !== paymentInput.customerId) {
                        continue;
                    }

                    if (remainingPayment <= 0n) break;

                    const outstanding =
                        outstandingByCreditId.get(credit.id) ?? 0n;

                    if (outstanding <= 0n) continue;

                    const allocationAmount =
                        remainingPayment < outstanding
                            ? remainingPayment
                            : outstanding;

                    remainingPayment -= allocationAmount;

                    outstandingByCreditId.set(
                        credit.id,
                        outstanding - allocationAmount
                    );

                    paymentAllocations.push({
                        creditEntryId: credit.id,
                        billNo: credit.bill_no,
                        entryDate: credit.entry_date,
                        outstandingBeforeAllocation: fromCents(outstanding),
                        allocatedAmount: fromCents(allocationAmount),
                        outstandingAfterAllocation: fromCents(
                            outstanding - allocationAmount
                        ),
                    });
                }

                const allocatedAmount = paymentAmount - remainingPayment;

                totalPaymentCents += paymentAmount;
                totalAllocatedCents += allocatedAmount;
                totalAdvanceCents += remainingPayment;

                let customerSummary = customerSummaries.get(customer.id);

                if (!customerSummary) {
                    customerSummary = {
                        customerId: customer.id,
                        customerName: customer.name,
                        phone: customer.phone,
                        paymentCount: 0,
                        totalPaymentCents: 0n,
                        totalAllocatedCents: 0n,
                        totalAdvanceCents: 0n,
                    };

                    customerSummaries.set(customer.id, customerSummary);
                }

                customerSummary.paymentCount++;
                customerSummary.totalPaymentCents += paymentAmount;
                customerSummary.totalAllocatedCents += allocatedAmount;
                customerSummary.totalAdvanceCents += remainingPayment;

                paymentRows.push({
                    rowIndex: index,
                    customerId: customer.id,
                    customerName: customer.name,
                    phone: customer.phone,
                    payDate: paymentInput.payDate,
                    amount: paymentInput.amount,
                    mode: paymentInput.mode,
                    description: paymentInput.description || null,
                    hasProof: Boolean(paymentInput.proofField),
                    allocations: paymentAllocations,
                    allocatedAmount: fromCents(allocatedAmount),
                    unallocatedAdvance: fromCents(remainingPayment),
                });
            }

            const customerResults = [...customerSummaries.values()].map(
                (summary) => {
                    const currentBalance =
                        currentBalanceByCustomerId.get(summary.customerId) ?? 0n;

                    const projectedBalance =
                        currentBalance - summary.totalPaymentCents;

                    return {
                        customerId: summary.customerId,
                        customerName: summary.customerName,
                        phone: summary.phone,
                        paymentCount: summary.paymentCount,
                        totalPaymentAmount: fromCents(
                            summary.totalPaymentCents
                        ),
                        totalAllocatedAmount: fromCents(
                            summary.totalAllocatedCents
                        ),
                        totalUnallocatedAdvance: fromCents(
                            summary.totalAdvanceCents
                        ),
                        currentBalance: fromCents(currentBalance),
                        projectedBalance: fromCents(projectedBalance),
                    };
                }
            );

            return {
                payments: paymentRows,
                customers: customerResults,
                summary: {
                    customerCount: customerResults.length,
                    paymentCount: paymentRows.length,
                    totalPaymentAmount: fromCents(totalPaymentCents),
                    totalAllocatedAmount: fromCents(totalAllocatedCents),
                    totalUnallocatedAdvance: fromCents(totalAdvanceCents),
                },
            };
        },
        {
            isolationLevel: "Serializable",
        }
    );
}
type ConfirmBulkPaymentsInput = {
    data: BulkPaymentsInput;
    userId: number;
    ipAddress?: string;
    proofFiles: Map<string, PaymentProof>;
};

export async function confirmBulkPayments(
    input: ConfirmBulkPaymentsInput
) {
    const {
        data,
        userId,
        ipAddress,
        proofFiles,
    } = input;

    // Verify that every declared proof was uploaded.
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

    // Reject uploaded files that are not referenced by a payment.
    for (const fieldName of proofFiles.keys()) {
        if (!expectedProofFields.has(fieldName)) {
            throw new PaymentServiceError(
                `Uploaded proof ${fieldName} is not referenced by any payment`
            );
        }
    }

    await fs.promises.mkdir(PROOF_DIR, { recursive: true });

    const preparedProofs: PreparedProof[] = [];

    try {
        // Move proof files to permanent storage before the transaction.
        // If anything fails, the catch block removes these files.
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
                const customerIds = [
                    ...new Set(
                        data.payments.map((payment) => payment.customerId)
                    ),
                ];

                // Revalidate all customers inside the transaction.
                const customers = await tx.customers.findMany({
                    where: {
                        id: { in: customerIds },
                    },
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                    },
                });

                const customerById = new Map(
                    customers.map((customer) => [
                        customer.id,
                        customer,
                    ])
                );

                for (const customerId of customerIds) {
                    if (!customerById.has(customerId)) {
                        throw new PaymentServiceError(
                            `Customer ${customerId} not found`,
                            404
                        );
                    }
                }

                // Fetch all credit entries in FIFO order.
                const creditEntries = await tx.credit_entries.findMany({
                    where: {
                        customer_id: { in: customerIds },
                    },
                    orderBy: [
                        { customer_id: "asc" },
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

                // Calculate each credit entry's remaining outstanding amount.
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

                    outstandingByCreditId.set(
                        credit.id,
                        outstanding
                    );
                }

                // Group credit entries by customer for independent FIFO allocation.
                const creditsByCustomerId = new Map<
                    number,
                    typeof creditEntries
                >();

                for (const credit of creditEntries) {
                    const customerCredits =
                        creditsByCustomerId.get(credit.customer_id) ?? [];

                    customerCredits.push(credit);

                    creditsByCustomerId.set(
                        credit.customer_id,
                        customerCredits
                    );
                }

                const batchId = randomUUID();

                const createdPayments = [];
                const allAllocations = [];

                const customerSummaries = new Map<
                    number,
                    {
                        customerId: number;
                        customerName: string;
                        phone: string;
                        paymentCount: number;
                        totalPaymentCents: bigint;
                        totalAllocatedCents: bigint;
                        totalAdvanceCents: bigint;
                    }
                >();

                let totalPaymentCents = 0n;
                let totalAllocatedCents = 0n;
                let totalAdvanceCents = 0n;

                // Process payments in their submitted order.
                for (let index = 0; index < data.payments.length; index++) {
                    const paymentInput = data.payments[index];
                    const customer = customerById.get(
                        paymentInput.customerId
                    )!;

                    const paymentAmount = toCents(paymentInput.amount);

                    totalPaymentCents += paymentAmount;

                    const proofImage = paymentInput.proofField
                        ? permanentPathByField.get(
                            paymentInput.proofField
                        )
                        : undefined;

                    if (paymentInput.proofField && !proofImage) {
                        throw new PaymentServiceError(
                            `Proof image for ${paymentInput.proofField} is missing`
                        );
                    }

                    // Create the payment using this row's customer and date.
                    const payment = await tx.payments.create({
                        data: {
                            customer_id: paymentInput.customerId,
                            pay_date: dateFromString(paymentInput.payDate),
                            amount: paymentInput.amount,
                            mode: paymentInput.mode,
                            description: paymentInput.description || null,
                            proof_image: proofImage
                                ? path.relative(process.cwd(), proofImage)
                                    .replace(/\\/g, "/")
                                : null,
                            batch_id: batchId,
                        },
                    });

                    let remainingPayment = paymentAmount;

                    const paymentAllocations = [];

                    const customerCredits =
                        creditsByCustomerId.get(
                            paymentInput.customerId
                        ) ?? [];

                    // FIFO allocation, restricted to this customer's credits.
                    for (const credit of customerCredits) {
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
                                allocated_amount: fromCents(
                                    allocationAmount
                                ),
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
                            allocatedAmount: fromCents(
                                allocationAmount
                            ),
                        };

                        paymentAllocations.push(allocation);

                        allAllocations.push({
                            paymentId: payment.id,
                            customerId: paymentInput.customerId,
                            ...allocation,
                        });
                    }

                    // Any remaining amount is an unallocated customer advance.
                    totalAdvanceCents += remainingPayment;

                    const paymentResult = {
                        id: payment.id,
                        rowIndex: index,
                        customerId: paymentInput.customerId,
                        customerName: customer.name,
                        phone: customer.phone,
                        payDate: paymentInput.payDate,
                        amount: payment.amount.toString(),
                        mode: payment.mode,
                        description: payment.description || null,
                        proofImage: payment.proof_image,
                        hasProof: Boolean(payment.proof_image),
                        batchId,
                        allocations: paymentAllocations,
                        allocatedAmount: fromCents(
                            paymentAmount - remainingPayment
                        ),
                        unallocatedAdvance: fromCents(
                            remainingPayment
                        ),
                    };

                    createdPayments.push(paymentResult);

                    // Accumulate totals for each customer.
                    let customerSummary = customerSummaries.get(
                        customer.id
                    );

                    if (!customerSummary) {
                        customerSummary = {
                            customerId: customer.id,
                            customerName: customer.name,
                            phone: customer.phone,
                            paymentCount: 0,
                            totalPaymentCents: 0n,
                            totalAllocatedCents: 0n,
                            totalAdvanceCents: 0n,
                        };

                        customerSummaries.set(
                            customer.id,
                            customerSummary
                        );
                    }

                    customerSummary.paymentCount++;
                    customerSummary.totalPaymentCents += paymentAmount;
                    customerSummary.totalAllocatedCents +=
                        paymentAmount - remainingPayment;
                    customerSummary.totalAdvanceCents += remainingPayment;

                    // Keep audit history inside the same transaction.
                    await tx.audit_logs.create({
                        data: {
                            user_id: userId,
                            customer_id: customer.id,
                            entity_type: "payment",
                            entity_id: payment.id,
                            action: "created",
                            new_values: JSON.stringify({
                                payDate: paymentInput.payDate,
                                amount: payment.amount.toString(),
                                mode: payment.mode,
                                description: payment.description,
                                batchId,
                                allocations: paymentAllocations,
                                unallocatedAmount: fromCents(
                                    remainingPayment
                                ),
                            }),
                            ip_address: ipAddress ?? null,
                        },
                    });
                }

                // Read updated customer balances after all batch payments.
                const customerBalances =
                    await tx.customer_balance.findMany({
                        where: {
                            id: { in: customerIds },
                        },
                        select: {
                            id: true,
                            balance: true,
                        },
                    });

                const balanceByCustomerId = new Map(
                    customerBalances.map((balance) => [
                        balance.id,
                        balance.balance.toString(),
                    ])
                );

                const customerResults = [
                    ...customerSummaries.values(),
                ].map((summary) => ({
                    customerId: summary.customerId,
                    customerName: summary.customerName,
                    phone: summary.phone,
                    paymentCount: summary.paymentCount,
                    totalPaymentAmount: fromCents(
                        summary.totalPaymentCents
                    ),
                    totalAllocatedAmount: fromCents(
                        summary.totalAllocatedCents
                    ),
                    totalUnallocatedAdvance: fromCents(
                        summary.totalAdvanceCents
                    ),
                    customerBalance:
                        balanceByCustomerId.get(summary.customerId) ??
                        "0.00",
                }));

                return {
                    batchId,
                    payments: createdPayments,
                    allocations: allAllocations,
                    customers: customerResults,
                    summary: {
                        customerCount: customerResults.length,
                        paymentCount: createdPayments.length,
                        totalPaymentAmount: fromCents(
                            totalPaymentCents
                        ),
                        totalAllocatedAmount: fromCents(
                            totalAllocatedCents
                        ),
                        totalUnallocatedAdvance: fromCents(
                            totalAdvanceCents
                        ),
                    },
                };
            },
            {
                isolationLevel: "Serializable",
            }
        );

        return result;
    } catch (error) {
        // Remove permanent proof files if the transaction fails.
        await removeFiles(
            preparedProofs.map((proof) => proof.permanentPath)
        );

        throw error;
    }
}