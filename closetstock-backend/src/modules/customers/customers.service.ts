
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import type {
    CreateCustomerInput,
    CreateDiscountInput,
    GetCustomersQuery,
    UpdateOpeningBalanceInput,
} from "./customers.validation";

export class CustomerServiceError extends Error {
    constructor(
        public code: string,
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "CustomerServiceError";
    }
}

function getBalanceType(balance: Prisma.Decimal) {
    if (balance.greaterThan(0)) return "receivable";
    if (balance.lessThan(0)) return "advance";
    return "settled";
}

function formatMoney(value: Prisma.Decimal | number | string) {
    return new Prisma.Decimal(value).toFixed(2);
}

function mapCustomer(customer: any) {
    const balance = new Prisma.Decimal(customer.balance);

    return {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        openingBalance: formatMoney(customer.opening_balance),
        openingDate: customer.opening_date,
        creditLimit:
            customer.credit_limit === null
                ? null
                : formatMoney(customer.credit_limit),
        defaultDueDays: customer.default_due_days,
        createdAt: customer.created_at,
        balance: balance.toFixed(2),
        balanceType: getBalanceType(balance),
    };
}

// GET /customers/summary
export async function getCustomerSummary() {
    const rows = await prisma.$queryRaw<
        {
            totalCustomers: bigint;
            totalReceivable: Prisma.Decimal;
            totalAdvance: Prisma.Decimal;
        }[]
    >`
    SELECT
      COUNT(*) AS totalCustomers,
      COALESCE(
        SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),
        0
      ) AS totalReceivable,
      COALESCE(
        SUM(CASE WHEN balance < 0 THEN ABS(balance) ELSE 0 END),
        0
      ) AS totalAdvance
    FROM customer_balance
  `;

    const row = rows[0];

    const receivable = new Prisma.Decimal(row.totalReceivable);
    const advance = new Prisma.Decimal(row.totalAdvance);

    return {
        totalCustomers: Number(row.totalCustomers),
        totalReceivable: receivable.toFixed(2),
        totalAdvance: advance.toFixed(2),
        netBalance: receivable.minus(advance).toFixed(2),
    };
}

// GET /customers
export async function getCustomers(query: GetCustomersQuery) {
    const {
        page,
        limit,
        search,
        balanceType,
        sortBy,
        sortOrder,
    } = query;

    const where: Prisma.customer_balanceWhereInput = {};

    if (search) {
        where.OR = [
            { name: { contains: search } },
            { phone: { contains: search } },
        ];
    }

    if (balanceType === "receivable") {
        where.balance = { gt: new Prisma.Decimal(0) };
    } else if (balanceType === "advance") {
        where.balance = { lt: new Prisma.Decimal(0) };
    } else if (balanceType === "settled") {
        where.balance = { equals: new Prisma.Decimal(0) };
    }

    const orderBy: Prisma.customer_balanceOrderByWithRelationInput =
        sortBy === "name"
            ? { name: sortOrder }
            : sortBy === "balance"
                ? { balance: sortOrder }
                : { created_at: sortOrder };

    const skip = (page - 1) * limit;

    const [customers, total] = await prisma.$transaction([
        prisma.customer_balance.findMany({
            where,
            orderBy,
            skip,
            take: limit,
        }),
        prisma.customer_balance.count({ where }),
    ]);

    return {
        customers: customers.map((customer) => ({
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            balance: formatMoney(customer.balance),
            balanceType: getBalanceType(customer.balance),
            createdAt: customer.created_at,
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

// GET /customers/:id
export async function getCustomerById(id: number) {
    const customer = await prisma.customer_balance.findFirst({
        where: { id },
    });

    if (!customer) {
        throw new CustomerServiceError(
            "CUSTOMER_NOT_FOUND",
            "Customer not found",
            404
        );
    }

    return mapCustomer(customer);
}

// POST /customers
export async function createCustomer(input: CreateCustomerInput) {
    const phone = input.phone.trim();

    const existingCustomer = await prisma.customers.findUnique({
        where: { phone },
        select: { id: true },
    });

    if (existingCustomer) {
        throw new CustomerServiceError(
            "PHONE_ALREADY_EXISTS",
            "A customer with this phone number already exists",
            409
        );
    }

    try {
        const customer = await prisma.customers.create({
            data: {
                name: input.name.trim(),
                phone,
                address: input.address?.trim() || null,
                opening_balance: new Prisma.Decimal(input.openingBalance),
                opening_date: input.openingDate
                    ? new Date(`${input.openingDate}T00:00:00.000Z`)
                    : null,
                credit_limit:
                    input.creditLimit == null
                        ? null
                        : new Prisma.Decimal(input.creditLimit),
                default_due_days: input.defaultDueDays ?? null,
            },
            select: {
                id: true,
            },
        });

        // Read the newly calculated balance from the existing SQL view.
        const createdCustomer = await prisma.customer_balance.findFirst({
            where: { id: customer.id },
        });

        if (!createdCustomer) {
            throw new Error(
                "Customer was created, but its balance view record could not be read"
            );
        }

        return {
            id: createdCustomer.id,
            name: createdCustomer.name,
            phone: createdCustomer.phone,
            balance: formatMoney(createdCustomer.balance),
            balanceType: getBalanceType(createdCustomer.balance),
        };
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            throw new CustomerServiceError(
                "PHONE_ALREADY_EXISTS",
                "A customer with this phone number already exists",
                409
            );
        }

        throw error;
    }
}
// PATCH /customers/:id/opening-balance
export async function updateCustomerOpeningBalance(
    customerId: number,
    input: UpdateOpeningBalanceInput,
    userId: number,
    ipAddress: string | null
) {
    try {
        return await prisma.$transaction(async (tx) => {
            // 1. Retrieve the existing customer.
            const existing = await tx.customers.findUnique({
                where: { id: customerId },
                select: {
                    id: true,
                    opening_balance: true,
                    opening_date: true,
                },
            });

            if (!existing) {
                throw new CustomerServiceError(
                    "CUSTOMER_NOT_FOUND",
                    "Customer not found",
                    404
                );
            }

            const nextOpeningDate =
                input.openingDate !== undefined
                    ? input.openingDate === null
                        ? null
                        : new Date(
                            `${input.openingDate}T00:00:00.000Z`
                        )
                    : existing.opening_date;

            const oldValues = {
                openingBalance: existing.opening_balance.toFixed(2),
                openingDate: existing.opening_date
                    ? existing.opening_date.toISOString().slice(0, 10)
                    : null,
            };

            const newValues = {
                openingBalance: new Prisma.Decimal(
                    input.openingBalance
                ).toFixed(2),
                openingDate: nextOpeningDate
                    ? nextOpeningDate.toISOString().slice(0, 10)
                    : null,
            };

            // 2. Update the opening balance and date.
            await tx.customers.update({
                where: { id: customerId },
                data: {
                    opening_balance: new Prisma.Decimal(
                        input.openingBalance
                    ),
                    opening_date: nextOpeningDate,
                },
            });

            // 3. Record the change in audit logs.
            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    customer_id: customerId,
                    entity_type: "customer",
                    entity_id: customerId,
                    action: "opening_balance_changed",
                    old_values: JSON.stringify(oldValues),
                    new_values: JSON.stringify(newValues),
                    reason: input.reason,
                    ip_address: ipAddress,
                },
            });

            // 4. Read the recalculated balance from the SQL view.
            const balanceRecord =
                await tx.customer_balance.findFirst({
                    where: { id: customerId },
                    select: {
                        balance: true,
                    },
                });

            if (!balanceRecord) {
                throw new Error(
                    "Updated customer balance could not be retrieved"
                );
            }

            const balance = new Prisma.Decimal(
                balanceRecord.balance
            );

            return {
                customerId,
                openingBalance: newValues.openingBalance,
                openingDate: newValues.openingDate,
                balance: balance.toFixed(2),
                balanceType: getBalanceType(balance),
            };
        });
    } catch (error) {
        throw error;
    }
}
// POST /customers/:id/discount
export async function createCustomerDiscount(
    customerId: number,
    input: CreateDiscountInput,
    userId: number,
    ipAddress: string | null,
) {
    return prisma.$transaction(async (tx) => {
        // 1. Lock the customer row to prevent concurrent over-discounting.
        const lockedCustomers = await tx.$queryRaw<{ id: number }[]>`
            SELECT id
            FROM customers
            WHERE id = ${customerId}
            FOR UPDATE
        `;

        if (lockedCustomers.length === 0) {
            throw new CustomerServiceError(
                "CUSTOMER_NOT_FOUND",
                "Customer not found",
                404,
            );
        }

        // 2. Read the current balance after acquiring the lock.
        const customerBalance = await tx.customer_balance.findFirst({
            where: { id: customerId },
            select: {
                id: true,
                name: true,
                balance: true,
            },
        });

        if (!customerBalance) {
            throw new Error(
                "Customer balance could not be retrieved",
            );
        }

        const currentBalance = new Prisma.Decimal(
            customerBalance.balance,
        );

        const discountAmount = new Prisma.Decimal(input.amount);

        if (currentBalance.lessThanOrEqualTo(0)) {
            throw new CustomerServiceError(
                "NO_OUTSTANDING_BALANCE",
                "This customer has no outstanding balance to discount",
                400,
            );
        }

        if (discountAmount.greaterThan(currentBalance)) {
            throw new CustomerServiceError(
                "DISCOUNT_EXCEEDS_BALANCE",
                "Discount cannot exceed the customer's outstanding balance",
                400,
            );
        }

        // 3. Create the discount transaction.
        const adjustment = await tx.balance_adjustments.create({
            data: {
                customer_id: customerId,
                amount: discountAmount,
                adjustment_date: new Date(
                    `${input.adjustmentDate}T00:00:00.000Z`,
                ),
                reason: input.reason,
                created_by: userId,
            },
        });

        // 4. Record the operation in audit logs.
        await tx.audit_logs.create({
            data: {
                user_id: userId,
                customer_id: customerId,
                entity_type: "balance_adjustment",
                entity_id: adjustment.id,
                action: "created",
                old_values: JSON.stringify({
                    balance: currentBalance.toFixed(2),
                }),
                new_values: JSON.stringify({
                    amount: discountAmount.toFixed(2),
                    adjustmentDate: input.adjustmentDate,
                    reason: input.reason,
                    balance: currentBalance
                        .minus(discountAmount)
                        .toFixed(2),
                }),
                reason: input.reason,
                ip_address: ipAddress,
            },
        });

        // 5. Read the updated balance from the SQL view.
        const updatedCustomer = await tx.customer_balance.findFirst({
            where: { id: customerId },
            select: {
                id: true,
                name: true,
                balance: true,
            },
        });

        if (!updatedCustomer) {
            throw new Error(
                "Updated customer balance could not be retrieved",
            );
        }

        const updatedBalance = new Prisma.Decimal(
            updatedCustomer.balance,
        );

        return {
            adjustment: {
                id: adjustment.id,
                customerId: adjustment.customer_id,
                amount: formatMoney(adjustment.amount),
                adjustmentDate: input.adjustmentDate,
                reason: adjustment.reason,
                createdAt: adjustment.created_at,
            },
            customer: {
                id: updatedCustomer.id,
                name: updatedCustomer.name,
                balance: updatedBalance.toFixed(2),
                balanceType: getBalanceType(updatedBalance),
            },
        };
    });
}