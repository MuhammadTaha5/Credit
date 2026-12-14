import ExcelJS from "exceljs";

const TEMPLATE_COLUMNS = [
    { header: "customer_phone", key: "customer_phone", width: 20 },
    { header: "bill_no", key: "bill_no", width: 20 },
    { header: "invoice_no", key: "invoice_no", width: 20 },
    { header: "date", key: "date", width: 16 },
    { header: "amount", key: "amount", width: 16 },
    { header: "description", key: "description", width: 32 },
    { header: "due_date", key: "due_date", width: 16 },
];

const EXPECTED_HEADERS = TEMPLATE_COLUMNS.map((column) => column.header);

export async function generateBulkCreditTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Bulk Credits");

    worksheet.columns = TEMPLATE_COLUMNS;

    worksheet.getRow(1).font = {
        bold: true,
    };

    worksheet.getRow(1).alignment = {
        vertical: "middle",
    };

    worksheet.getRow(1).height = 24;

    // Keep phone numbers as text so leading zeroes are preserved.
    worksheet.getColumn("customer_phone").numFmt = "@";

    // Provide an example row.
    const example = worksheet.addRow({
        customer_phone: "03001234567",
        bill_no: "BILL-001",
        invoice_no: "INV-001",
        date: "15/12/2026",
        amount: "5000.00",
        description: "Example only - replace or delete this row",
        due_date: "14/01/2027",
    });

    example.font = {
        italic: true,
        color: { argb: "FF666666" },
    };

    worksheet.views = [
        {
            state: "frozen",
            ySplit: 1,
        },
    ];

    worksheet.autoFilter = {
        from: "A1",
        to: "G1",
    };

    const instructions = workbook.addWorksheet("Instructions");

    instructions.addRows([
        ["Bulk Credit Import Instructions"],
        ["1. Enter one credit entry per row in the Bulk Credits sheet."],
        ["2. customer_phone must match an existing customer phone number."],
        ["3. Enter phone numbers as text to preserve leading zeroes."],
        ["4. Use DD/MM/YYYY for date and due_date."],
        ["5. amount must be greater than zero and have at most 2 decimal places."],
        ["6. bill_no is required and must be unique for that customer."],
        ["7. invoice_no, description and due_date are optional."],
        ["8. Delete the example row before importing."],
        ["9. Do not rename or reorder the column headers."],
    ]);

    instructions.getColumn(1).width = 100;
    instructions.getRow(1).font = { bold: true, size: 14 };

    const buffer = await workbook.xlsx.writeBuffer();

    return Buffer.from(buffer);
}

export interface ParsedExcelCreditRow {
    rowNumber: number;
    customerPhone: string;
    billNo: string;
    invoiceNo: string | null;
    date: string;
    amount: string;
    description: string | null;
    dueDate: string | null;
}

export class BulkCreditExcelError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "BulkCreditExcelError";
    }
}

function cellToText(value: ExcelJS.CellValue): string {
    if (value === null || value === undefined) return "";

    if (value instanceof Date) {
        return value.toISOString();
    }

    if (typeof value === "object") {
        if ("text" in value && typeof value.text === "string") {
            return value.text.trim();
        }

        if ("result" in value) {
            return cellToText(value.result as ExcelJS.CellValue);
        }

        return "";
    }

    return String(value).trim();
}

function parseExcelDate(value: ExcelJS.CellValue): string {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return "";

        const day = String(value.getUTCDate()).padStart(2, "0");
        const month = String(value.getUTCMonth() + 1).padStart(2, "0");
        const year = value.getUTCFullYear();

        return `${year}-${month}-${day}`;
    }

    const text = cellToText(value);

    if (!text) return "";

    // Accept DD/MM/YYYY text.
    const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

    if (!match) return "";

    const [, dayText, monthText, yearText] = match;

    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return "";
    }

    return `${yearText}-${monthText}-${dayText}`;
}

export async function parseBulkCreditExcel(
    fileBuffer: Buffer
): Promise<ParsedExcelCreditRow[]> {
    const workbook = new ExcelJS.Workbook();

    try {
        await workbook.xlsx.load(fileBuffer as never);
    } catch {
        throw new BulkCreditExcelError(
            "Unable to read Excel file. Please upload a valid .xlsx workbook."
        );
    }

    const worksheet = workbook.getWorksheet("Bulk Credits");

    if (!worksheet) {
        throw new BulkCreditExcelError(
            'The workbook must contain a sheet named "Bulk Credits".'
        );
    }

    const actualHeaders = EXPECTED_HEADERS.map((_, index) =>
        cellToText(worksheet.getRow(1).getCell(index + 1).value).toLowerCase()
    );

    const headersMatch = EXPECTED_HEADERS.every(
        (header, index) => actualHeaders[index] === header
    );

    if (!headersMatch) {
        throw new BulkCreditExcelError(
            `Invalid Excel headers. Expected columns in this order: ${EXPECTED_HEADERS.join(", ")}.`
        );
    }

    const rows: ParsedExcelCreditRow[] = [];

    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        const values = EXPECTED_HEADERS.map((_, index) =>
            row.getCell(index + 1).value
        );

        // Ignore completely empty rows.
        if (values.every((value) => cellToText(value) === "")) {
            return;
        }

        const phoneValue = values[0];

        // Numeric phone cells may have lost leading zeroes.
        if (typeof phoneValue === "number") {
            throw new BulkCreditExcelError(
                `Row ${rowNumber}: customer_phone must be stored as text. Please enter the phone number as text so leading zeroes are preserved.`
            );
        }

        rows.push({
            rowNumber,
            customerPhone: cellToText(values[0]),
            billNo: cellToText(values[1]),
            invoiceNo: cellToText(values[2]) || null,
            date: parseExcelDate(values[3]),
            amount: cellToText(values[4]),
            description: cellToText(values[5]) || null,
            dueDate: values[6] === null || values[6] === undefined ||
                cellToText(values[6]) === ""
                ? null
                : parseExcelDate(values[6]),
        });
    });

    if (rows.length === 0) {
        throw new BulkCreditExcelError(
            "The Excel file does not contain any credit rows."
        );
    }

    if (rows.length > 100) {
        throw new BulkCreditExcelError(
            "A maximum of 100 credit rows is allowed per import."
        );
    }

    return rows;
}