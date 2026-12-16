
import ExcelJS from "exceljs";
import { prisma } from "../../config/prisma";

const MAX_PAYMENTS = 20;

const PAYMENT_MODES = [
    "Cash",
    "UPI",
    "Bank Transfer",
    "Cheque",
    "Card",
    "Other",
] as const;

type ExcelPaymentRow = {
    customerId: number;
    customerName: string;
    phone: string;
    payDate: string;
    amount: string;
    mode: typeof PAYMENT_MODES[number];
    description?: string;
    proofField?: string;
};

export async function generateBulkPaymentTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Bulk Payments");

    sheet.columns = [
        { header: "Customer Phone", key: "phone", width: 22 },
        { header: "Payment Date", key: "payDate", width: 18 },
        { header: "Amount", key: "amount", width: 16 },
        { header: "Payment Mode", key: "mode", width: 20 },
        { header: "Description", key: "description", width: 35 },
    ];

    sheet.getRow(1).font = { bold: true };

    sheet.getColumn("phone").numFmt = "@";
    sheet.getColumn("payDate").numFmt = "yyyy-mm-dd";
    sheet.getColumn("amount").numFmt = "0.00";

    // Add an example row.
    sheet.addRow({
        phone: "03001234567",
        payDate: "2026-12-17",
        amount: 5000,
        mode: "Cash",
        description: "Example payment",
    });

    // Explain the expected values in a separate worksheet.
    const instructions = workbook.addWorksheet("Instructions");

    instructions.addRows([
        ["Bulk Payment Import Instructions"],
        ["Customer Phone", "Enter the customer's registered phone number."],
        ["Payment Date", "Use YYYY-MM-DD format."],
        ["Amount", "Enter a positive amount with up to 2 decimal places."],
        ["Payment Mode", PAYMENT_MODES.join(", ")],
        ["Description", "Optional; maximum 255 characters."],
        ["Maximum Rows", `You can import up to ${MAX_PAYMENTS} payments at a time.`],
        ["Proof Images", "Upload proof images separately for non-Cash payments."],
    ]);

    instructions.getRow(1).font = { bold: true, size: 14 };
    instructions.getColumn(1).width = 24;
    instructions.getColumn(2).width = 75;

    const result = await workbook.xlsx.writeBuffer();
    return Buffer.from(result);
}

function cellText(value: ExcelJS.CellValue): string {
    if (value === null || value === undefined) return "";

    if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
    }

    if (typeof value === "object") {
        if ("text" in value && typeof value.text === "string") {
            return value.text.trim();
        }

        if ("result" in value) {
            return String(value.result ?? "").trim();
        }

        return "";
    }

    return String(value).trim();
}

function parseExcelDate(value: ExcelJS.CellValue): string | null {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return value.toISOString().slice(0, 10);
    }

    const text = cellText(value);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return null;
    }

    const date = new Date(`${text}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== text
    ) {
        return null;
    }

    return text;
}

function parseAmount(value: ExcelJS.CellValue): string | null {
    const text = cellText(value).replace(/,/g, "");

    if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) {
        return null;
    }

    if (Number(text) <= 0) {
        return null;
    }

    return text;
}

export async function parseBulkPaymentExcel(filePath: string) {
    const workbook = new ExcelJS.Workbook();

    await workbook.xlsx.readFile(filePath);

    const sheet = workbook.getWorksheet("Bulk Payments")
        ?? workbook.worksheets[0];

    if (!sheet) {
        throw new Error("The uploaded workbook does not contain a worksheet.");
    }

    const expectedHeaders = [
        "Customer Phone",
        "Payment Date",
        "Amount",
        "Payment Mode",
        "Description",
    ];

    const actualHeaders = expectedHeaders.map((_, index) =>
        cellText(sheet.getRow(1).getCell(index + 1).value).toLowerCase()
    );

    const headersValid = expectedHeaders.every(
        (header, index) => actualHeaders[index] === header.toLowerCase()
    );

    if (!headersValid) {
        throw new Error(
            `Invalid Excel headers. Expected: ${expectedHeaders.join(", ")}`
        );
    }

    const parsedRows: {
        rowNumber: number;
        phone: string;
        payDate: string;
        amount: string;
        mode: string;
        description: string;
    }[] = [];

    const errors: {
        rowNumber: number;
        errors: string[];
    }[] = [];

    let nonEmptyRowCount = 0;

    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
        const row = sheet.getRow(rowNumber);

        const phone = cellText(row.getCell(1).value);
        const rawDate = row.getCell(2).value;
        const rawAmount = row.getCell(3).value;
        const mode = cellText(row.getCell(4).value);
        const description = cellText(row.getCell(5).value);

        if (!phone && !rawDate && !rawAmount && !mode && !description) {
            continue;
        }

        nonEmptyRowCount++;

        const rowErrors: string[] = [];

        if (!phone) {
            rowErrors.push("Customer phone is required.");
        }

        const payDate = parseExcelDate(rawDate);

        if (!payDate) {
            rowErrors.push("Payment date must be a valid YYYY-MM-DD date.");
        }

        const amount = parseAmount(rawAmount);

        if (!amount) {
            rowErrors.push("Amount must be positive with up to 2 decimal places.");
        }

        if (!PAYMENT_MODES.includes(mode as typeof PAYMENT_MODES[number])) {
            rowErrors.push(`Invalid payment mode. Allowed: ${PAYMENT_MODES.join(", ")}.`);
        }

        if (description.length > 255) {
            rowErrors.push("Description cannot exceed 255 characters.");
        }

        if (rowErrors.length) {
            errors.push({ rowNumber, errors: rowErrors });
            continue;
        }

        parsedRows.push({
            rowNumber,
            phone,
            payDate: payDate!,
            amount: amount!,
            mode,
            description,
        });
    }

    if (nonEmptyRowCount === 0) {
        throw new Error("The Excel file does not contain any payment rows.");
    }

    if (nonEmptyRowCount > MAX_PAYMENTS) {
        throw new Error(`A maximum of ${MAX_PAYMENTS} payment rows is allowed.`);
    }

    // Look up all customers in one query.
    const phones = [...new Set(parsedRows.map(row => row.phone))];

    const customers = await prisma.customers.findMany({
        where: {
            phone: { in: phones },
        },
        select: {
            id: true,
            name: true,
            phone: true,
        },
    });

    const customerByPhone = new Map(
        customers.map(customer => [customer.phone, customer])
    );

    const payments: ExcelPaymentRow[] = [];

    for (const row of parsedRows) {
        const customer = customerByPhone.get(row.phone);

        if (!customer) {
            errors.push({
                rowNumber: row.rowNumber,
                errors: [`No customer found with phone ${row.phone}.`],
            });
            continue;
        }

        const payment: ExcelPaymentRow = {
            customerId: customer.id,
            customerName: customer.name,
            phone: customer.phone,
            payDate: row.payDate,
            amount: row.amount,
            mode: row.mode as typeof PAYMENT_MODES[number],
            description: row.description || undefined,
        };

        payments.push(payment);
    }

    // Assign proof field names for non-Cash rows.
    // The frontend must upload the matching proof files separately.
    let proofIndex = 0;

    for (const payment of payments) {
        if (payment.mode !== "Cash") {
            payment.proofField = `proof_${proofIndex++}`;
        }
    }

    return {
        payments,
        errors,
        summary: {
            totalRows: nonEmptyRowCount,
            validRows: payments.length,
            invalidRows: errors.length,
        },
    };
}
