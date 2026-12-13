
import type { Request, Response } from "express";
import {
    createCustomerSchema,
    customerIdParamSchema,
    getCustomersQuerySchema,
} from "./customers.validation";

import {
    createCustomer,
    CustomerServiceError,
    getCustomerById,
    getCustomerSummary,
    getCustomers,
} from "./customers.service";

function handleError(
    res: Response,
    error: unknown,
    operation: string
) {
    if (error instanceof CustomerServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            code: error.code,
            message: error.message,
        });
    }

    console.error(`${operation} error:`, error);

    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
    });
}

export async function getCustomerSummaryController(
    _req: Request,
    res: Response
) {
    try {
        const summary = await getCustomerSummary();

        return res.status(200).json({
            success: true,
            data: summary,
        });
    } catch (error) {
        return handleError(res, error, "Get customer summary");
    }
}

export async function getCustomersController(
    req: Request,
    res: Response
) {
    const validation = getCustomersQuerySchema.safeParse(req.query);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid customer query parameters",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const result = await getCustomers(validation.data);

        return res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        return handleError(res, error, "Get customers");
    }
}

export async function getCustomerDetailsController(
    req: Request,
    res: Response
) {
    const validation = customerIdParamSchema.safeParse(req.params);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid customer ID",
        });
    }

    try {
        const customer = await getCustomerById(validation.data.id);

        return res.status(200).json({
            success: true,
            data: { customer },
        });
    } catch (error) {
        return handleError(res, error, "Get customer details");
    }
}

export async function createCustomerController(
    req: Request,
    res: Response
) {
    const validation = createCustomerSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid customer information",
            errors: validation.error.flatten().fieldErrors,
        });
    }

    try {
        const customer = await createCustomer(validation.data);

        return res.status(201).json({
            success: true,
            message: "Customer created successfully",
            data: { customer },
        });
    } catch (error) {
        return handleError(res, error, "Create customer");
    }
}
