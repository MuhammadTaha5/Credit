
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

                const batchId = randomUUID();

                const createdPayments = [];

                let totalPaymentCents = 0n;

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

                    // Create the payment against the customer.
                    // No bill-level payment allocation is performed.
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

                    const paymentResult = {
                        id: payment.id,
                        customerId,
                        payDate: data.payDate,
                        amount: payment.amount.toString(),
                        mode: payment.mode,
                        description: payment.description,
                        proofImage: payment.proof_image,
                        batchId,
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
                            }),
                            ip_address: ipAddress ?? null,
                        },
                    });
                }

                // Retrieve the updated customer-level balance.
                const customerBalance =
                    await tx.customer_balance.findFirst({
                        where: { id: customerId },
                        select: { balance: true },
                    });

                return {
                    batchId,
                    payments: createdPayments,
                    summary: {
                        paymentCount: createdPayments.length,
                        totalPaymentAmount: fromCents(totalPaymentCents),
                        customerBalance:
                            customerBalance?.balance.toString() ?? "0.00",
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
                }
            >();

            let totalPaymentCents = 0n;

            // Process rows in submitted order.
            for (let index = 0; index < data.payments.length; index++) {
                const paymentInput = data.payments[index];
                const customer = customerById.get(paymentInput.customerId)!;

                const paymentAmount = toCents(paymentInput.amount);

                totalPaymentCents += paymentAmount;

                let customerSummary = customerSummaries.get(customer.id);

                if (!customerSummary) {
                    customerSummary = {
                        customerId: customer.id,
                        customerName: customer.name,
                        phone: customer.phone,
                        paymentCount: 0,
                        totalPaymentCents: 0n,
                    };

                    customerSummaries.set(customer.id, customerSummary);
                }

                customerSummary.paymentCount++;
                customerSummary.totalPaymentCents += paymentAmount;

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

                const batchId = randomUUID();

                const createdPayments = [];

                const customerSummaries = new Map<
                    number,
                    {
                        customerId: number;
                        customerName: string;
                        phone: string;
                        paymentCount: number;
                        totalPaymentCents: bigint;
                    }
                >();

                let totalPaymentCents = 0n;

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

                    // Create the payment against this row's customer.
                    // No bill-level payment allocation is performed.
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

                    const paymentResult = {
                        id: payment.id,
                        rowIndex: index,
                        customerId: paymentInput.customerId,
                        customerName: customer.name,
                        phone: customer.phone,
                        payDate: paymentInput.payDate,
                        amount: payment.amount.toString(),
                        mode: payment.mode,
                        description: paymentInput.description || null,
                        proofImage: payment.proof_image,
                        hasProof: Boolean(payment.proof_image),
                        batchId,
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
                        };

                        customerSummaries.set(
                            customer.id,
                            customerSummary
                        );
                    }

                    customerSummary.paymentCount++;
                    customerSummary.totalPaymentCents += paymentAmount;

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
                                description: paymentInput.description,
                                batchId,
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
                    customerBalance:
                        balanceByCustomerId.get(summary.customerId) ??
                        "0.00",
                }));

                return {
                    batchId,
                    payments: createdPayments,
                    customers: customerResults,
                    summary: {
                        customerCount: customerResults.length,
                        paymentCount: createdPayments.length,
                        totalPaymentAmount: fromCents(
                            totalPaymentCents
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
