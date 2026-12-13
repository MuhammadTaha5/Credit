
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

import { prisma } from "../../config/prisma";
import type { CreateCreditInput } from "./credits.validation";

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

function formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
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
    let creditCreated = false;
    const entryDate = toDatabaseDate(input.entryDate);

    const dueDate = input.dueDate
        ? toDatabaseDate(input.dueDate)
        : addDays(entryDate, 30);

    let permanentImagePath: string | undefined;
    let relativeImagePath: string | null = null;

    try {
        if (temporaryImagePath && imageExtension) {
            const filename = `${randomUUID()}.${imageExtension}`;

            permanentImagePath = path.join(BILL_DIR, filename);

            await fs.promises.rename(
                temporaryImagePath,
                permanentImagePath
            );

            relativeImagePath = path.posix.join(
                "uploads",
                "bills",
                filename
            );
        }

        const credit = await prisma.credit_entries.create({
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
        creditCreated = true;

        const customerBalance = await prisma.customer_balance.findFirst({
            where: { id: customerId },
            select: { balance: true },
        });

        const balance = customerBalance?.balance ?? 0;

        const balanceNumber = Number(balance.toString());

        const balanceType =
            balanceNumber > 0
                ? "receivable"
                : balanceNumber < 0
                    ? "advance"
                    : "settled";

        return {
            id: credit.id,
            customerId: credit.customer_id,
            entryDate: formatDate(credit.entry_date),
            dueDate: credit.due_date
                ? formatDate(credit.due_date)
                : null,
            billNo: credit.bill_no,
            invoiceNo: credit.invoice_no,
            amount: credit.amount.toFixed(2),
            description: credit.description,
            billImage: credit.bill_image,
            createdAt: credit.created_at,
            customerBalance: balanceNumber.toFixed(2),
            balanceType,
        };
    } catch (error) {
        // Remove the image only if the credit entry was not created.
        if (permanentImagePath && !creditCreated) {
            await fs.promises.unlink(permanentImagePath).catch(() => undefined);
        }

        throw error;
    }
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

    const filename = path.basename(credit.bill_image);

    // Only allow files stored in the bills directory.
    if (
        credit.bill_image !== `uploads/bills/${filename}` ||
        filename === "." ||
        filename === ".."
    ) {
        throw new CreditServiceError("Invalid bill image path", 400);
    }

    const imagePath = path.resolve(BILL_DIR, filename);

    if (!imagePath.startsWith(`${BILL_DIR}${path.sep}`)) {
        throw new CreditServiceError("Invalid bill image path", 400);
    }

    try {
        await fs.promises.access(imagePath, fs.constants.R_OK);
    } catch {
        throw new CreditServiceError("Bill image file not found", 404);
    }

    return imagePath;
}
