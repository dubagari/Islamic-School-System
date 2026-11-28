import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";

import { env } from "../config/env.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/AppError.js";
import { getParentForUser } from "./accessControlService.js";
import { createPaymentService } from "./financeService.js";
import { isSuperAdmin } from "../utils/roles.js";

// ======================================================
// Helpers
// ======================================================

const isEmail = (value = "") =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const paystackHeaders = () => ({
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    "Content-Type": "application/json",
});

const paystackError = (response, result, fallback) =>
    badRequest(
        result?.message ||
            (response.ok ? fallback : `${fallback} (${response.status})`)
    );

const feeCallbackUrl = () => {
    if (env.paystackFeeCallbackUrl) {
        return env.paystackFeeCallbackUrl.replace(/\/+$/, "");
    }

    const portalUrl = env.portalPublicUrl.replace(/\/+$/, "");
    if (!portalUrl) {
        return null;
    }

    return `${portalUrl}/fee-payment/callback`;
};

const publicFeeCallbackUrl = () => {
    if (env.paystackPublicFeeCallbackUrl) {
        return env.paystackPublicFeeCallbackUrl.replace(/\/+$/, "");
    }

    const portalUrl = env.portalPublicUrl.replace(/\/+$/, "");
    if (!portalUrl) {
        return null;
    }

    return `${portalUrl}/school-fee-payment/callback`;
};

const assertInvoicePaymentAccess = async (user, invoice) => {
    if (!user) {
        throw forbidden();
    }

    if (isSuperAdmin(user.role)) {
        return;
    }

    if (user.role === "student") {
        if (
            invoice.student._id.toString() ===
            user.student?.toString()
        ) {
            return;
        }

        throw forbidden(
            "You can only pay your own invoices."
        );
    }

    if (user.role === "parent") {
        const parent = await getParentForUser(user._id);

        const isChild = parent.students.some(
            (childId) =>
                childId.toString() ===
                invoice.student._id.toString()
        );

        if (isChild) {
            return;
        }

        throw forbidden(
            "You can only pay invoices for your own children."
        );
    }

    throw forbidden();
};

const ensurePaystackConfigured = (callbackUrlOverride = null) => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
        throw badRequest(
            "PAYSTACK_SECRET_KEY is not configured. Set it in the backend environment."
        );
    }

    const callbackUrl = callbackUrlOverride || feeCallbackUrl();
    if (!callbackUrl) {
        throw badRequest(
            "A Paystack callback URL is not configured. Set PORTAL_PUBLIC_URL or PAYSTACK_FEE_CALLBACK_URL."
        );
    }

    return { secret, callbackUrl };
};

const getPayableInvoice = async ({ invoiceId, user }) => {
    const invoice = await Invoice.findById(invoiceId).populate(
        "student",
        "firstName lastName registrationNumber email parentEmail"
    );

    if (!invoice) {
        throw notFound("Invoice not found.");
    }

    await assertInvoicePaymentAccess(user, invoice);

    return invoice;
};

const getPayableInvoicesForStudent = async (studentId) =>
    Invoice.find({
        student: studentId,
        status: { $ne: "Cancelled" },
        balance: { $gt: 0 },
    })
        .populate(
            "student",
            "firstName lastName registrationNumber email parentEmail user"
        )
        .sort({ dueDate: 1, createdAt: 1 });

const loadInvoicesByIds = async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) {
        return [];
    }

    const invoices = await Invoice.find({
        _id: { $in: ids },
    })
        .populate(
            "student",
            "firstName lastName registrationNumber email parentEmail user"
        )
        .populate("academicSession", "name")
        .populate("academicSemester", "name")
        .populate("academicClass", "name");

    const byId = new Map(
        invoices.map((invoice) => [
            invoice._id.toString(),
            invoice,
        ])
    );

    return ids
        .map((id) => byId.get(String(id)))
        .filter(Boolean);
};

const resolvePaymentStudentId = async ({ user, studentId }) => {
    if (!user) {
        throw forbidden();
    }

    if (isSuperAdmin(user.role)) {
        if (!studentId) {
            throw badRequest("A student is required.");
        }

        return studentId;
    }

    if (user.role === "student") {
        if (!user.student) {
            throw forbidden();
        }

        return user.student;
    }

    if (user.role === "parent") {
        if (!studentId) {
            throw badRequest("A child is required.");
        }

        const parent = await getParentForUser(user._id);
        const ownsChild = parent.students.some(
            (childId) =>
                childId.toString() === String(studentId)
        );

        if (!ownsChild) {
            throw forbidden(
                "You can only pay invoices for your own children."
            );
        }

        return studentId;
    }

    throw forbidden();
};

const normalizeAmount = (value) => Number(Number(value).toFixed(2));

export const publicFeeCallbackUrlForPayment = () =>
    publicFeeCallbackUrl();

// ======================================================
// Paystack initialization for one or more invoices
// Used by authenticated portal payments and public
// application-number payments.
// ======================================================

export const initializeInvoicesPaystackPayment = async ({
    invoices,
    email,
    fallbackEmail,
    callbackUrlOverride,
}) => {
    const payableInvoices = Array.isArray(invoices)
        ? invoices.filter(Boolean)
        : [];

    if (payableInvoices.length === 0) {
        throw notFound("Invoice not found.");
    }

    if (
        payableInvoices.some(
            (invoice) => invoice.status === "Cancelled"
        )
    ) {
        throw badRequest(
            "Payments cannot be made against a cancelled invoice."
        );
    }

    const { callbackUrl } = ensurePaystackConfigured(callbackUrlOverride);

    const primaryInvoice = payableInvoices[0];
    const student = primaryInvoice.student;

    const customerEmail =
        email?.trim() ||
        fallbackEmail?.trim() ||
        student?.email?.trim() ||
        student?.parentEmail?.trim();

    if (!isEmail(customerEmail ?? "")) {
        throw badRequest(
            "A valid Paystack email is required. Provide one on the payment page or add an email to the student profile."
        );
    }

    const amount = normalizeAmount(
        payableInvoices.reduce(
            (sum, invoice) => sum + Number(invoice.balance || 0),
            0
        )
    );

    if (!Number.isFinite(amount) || amount <= 0) {
        throw badRequest(
            "The outstanding school fee balance is not a payable amount."
        );
    }

    const amountKobo = Math.round(amount * 100);
    const invoiceIds = payableInvoices.map((invoice) =>
        invoice._id.toString()
    );
    const invoiceNumbers = payableInvoices.map(
        (invoice) => invoice.invoiceNumber
    );
    const studentId =
        student?._id?.toString() ||
        primaryInvoice.student.toString();

    const response = await fetch(
        "https://api.paystack.co/transaction/initialize",
        {
            method: "POST",
            headers: paystackHeaders(),
            body: JSON.stringify({
                email: customerEmail,
                amount: amountKobo,
                currency: "NGN",
                callback_url: callbackUrl,
                metadata: {
                    purpose: "school_fee",
                    invoiceId: invoiceIds[0],
                    invoiceIds,
                    invoiceNumbers,
                    studentId,
                    amountKobo,
                },
            }),
        }
    );

    const result = await response.json();

    if (!response.ok || !result.status) {
        throw paystackError(
            response,
            result,
            "Unable to initialize Paystack payment."
        );
    }

    return {
        invoiceId: primaryInvoice._id,
        invoiceNumber:
            invoiceNumbers.length === 1
                ? invoiceNumbers[0]
                : `${invoiceNumbers.length} invoices`,
        invoiceIds,
        invoiceNumbers,
        amount,
        reference: result.data.reference,
        accessCode: result.data.access_code,
        authorizationUrl: result.data.authorization_url,
    };
};

export const initializeInvoicePaystackPayment = async ({
    invoice,
    ...rest
}) =>
    initializeInvoicesPaystackPayment({
        invoices: [invoice],
        ...rest,
    });

// ======================================================
// Record a successful transaction against the invoice
// ======================================================

const resolveRecordedBy = (invoice) =>
    invoice.issuedBy
        ? { _id: invoice.issuedBy }
        : invoice.student?.user
          ? { _id: invoice.student.user }
          : { _id: invoice.student._id };

export const recordVerifiedFeePayments = async ({
    invoices,
    transaction,
}) => {
    const payableInvoices = Array.isArray(invoices)
        ? invoices.filter(Boolean)
        : [];

    if (payableInvoices.length === 0) {
        throw notFound("Invoice not found.");
    }

    const paidKobo = Math.round(
        Number(transaction.requested_amount || transaction.amount)
    );

    let recordedKobo = 0;
    let outstandingKobo = 0;

    const pendingInvoices = [];
    const existingPayments = [];

    for (const invoice of payableInvoices) {
        const existingPayment = await Payment.findOne({
            invoice: invoice._id,
            reference: transaction.reference,
            status: "Completed",
        });

        if (existingPayment) {
            recordedKobo += Math.round(
                Number(existingPayment.amount) * 100
            );
            existingPayments.push(existingPayment);
            continue;
        }

        const balanceKobo = Math.round(
            Number(invoice.balance || 0) * 100
        );

        if (balanceKobo <= 0) {
            continue;
        }

        outstandingKobo += balanceKobo;
        pendingInvoices.push(invoice);
    }

    if (recordedKobo + outstandingKobo !== paidKobo) {
        throw badRequest(
            "The Paystack transaction amount does not match the outstanding invoice balances."
        );
    }

    if (outstandingKobo <= 0) {
        if (existingPayments.length === 0) {
            throw conflict("These invoices have already been fully paid.");
        }

        const paidInvoices = await loadInvoicesByIds(
            payableInvoices.map((invoice) => invoice._id.toString())
        );

        return {
            invoice: paidInvoices[0] ?? null,
            payment: existingPayments[0] ?? null,
            invoices: paidInvoices,
            payments: existingPayments,
        };
    }

    const createdPayments = [];

    for (const invoice of pendingInvoices) {
        const result = await createPaymentService(
            {
                invoice: invoice._id,
                amount: normalizeAmount(invoice.balance),
                method: "Paystack",
                reference: transaction.reference,
                notes: "Paid online via Paystack",
                paidAt: transaction.paid_at || transaction.createdAt,
            },
            resolveRecordedBy(invoice)
        );

        createdPayments.push(result.payment);
    }

    const paidInvoices = await loadInvoicesByIds(
        payableInvoices.map((invoice) => invoice._id.toString())
    );

    return {
        invoice: paidInvoices[0] ?? null,
        payment:
            createdPayments[0] ?? existingPayments[0] ?? null,
        invoices: paidInvoices,
        payments: [...createdPayments, ...existingPayments],
    };
};

export const recordVerifiedFeePayment = async ({
    invoice,
    transaction,
}) =>
    recordVerifiedFeePayments({
        invoices: [invoice],
        transaction,
    });

export const fetchPaystackSuccessfulTransaction = async (reference) => {
    if (!reference) {
        throw badRequest("Payment reference is required.");
    }

    if (!process.env.PAYSTACK_SECRET_KEY) {
        throw badRequest("PAYSTACK_SECRET_KEY is not configured.");
    }

    const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(
            reference
        )}`,
        {
            method: "GET",
            headers: paystackHeaders(),
        }
    );

    const result = await response.json();

    if (!response.ok || !result.status) {
        throw paystackError(
            response,
            result,
            "Unable to verify the Paystack payment."
        );
    }

    const transaction = result.data;
    if (transaction.status !== "success") {
        throw badRequest(
            `Payment was not successful. Current status: ${transaction.status}`
        );
    }

    return transaction;
};

const getTransactionInvoiceIds = (transaction) => {
    const metadata = transaction.metadata || {};

    const ids = Array.isArray(metadata.invoiceIds)
        ? metadata.invoiceIds
        : metadata.invoiceIds
          ? [metadata.invoiceIds]
          : [];

    if (ids.length > 0) {
        return ids.map((id) => String(id));
    }

    const singleId =
        metadata.invoiceId ||
        metadata.custom_fields?.find?.(
            (field) => field.variable_name === "invoice_id"
        )?.value;

    return singleId ? [String(singleId)] : [];
};

export const getInvoicesFromSchoolFeeTransaction = async (
    transaction
) => {
    const ids = getTransactionInvoiceIds(transaction);

    if (ids.length === 0) {
        throw notFound(
            "Could not match a Paystack payment to an invoice."
        );
    }

    const invoices = await loadInvoicesByIds(ids);

    if (invoices.length !== ids.length) {
        throw notFound(
            "Could not match a Paystack payment to an invoice."
        );
    }

    return invoices;
};

export const getInvoiceFromSchoolFeeTransaction = async (
    transaction
) => {
    const invoices = await getInvoicesFromSchoolFeeTransaction(
        transaction
    );

    return invoices[0];
};

// ======================================================
// Initialize Paystack School Fee Payment (authenticated)
// ======================================================

export const initializeSchoolFeePaymentService = async ({
    invoiceId,
    user,
    email,
}) => {
    const invoice = await getPayableInvoice({ invoiceId, user });

    return initializeInvoicesPaystackPayment({
        invoices: [invoice],
        email,
        fallbackEmail: user.email,
    });
};

export const initializeAllSchoolFeePaymentService = async ({
    studentId,
    user,
    email,
}) => {
    const targetStudentId = await resolvePaymentStudentId({
        user,
        studentId,
    });

    const invoices = await getPayableInvoicesForStudent(
        targetStudentId
    );

    if (invoices.length === 0) {
        throw badRequest("There is no outstanding school fee invoice.");
    }

    return initializeInvoicesPaystackPayment({
        invoices,
        email,
        fallbackEmail: user.email,
    });
};

// ======================================================
// Verify Paystack School Fee Payment (authenticated)
// ======================================================

export const verifySchoolFeePaymentService = async ({
    reference,
    user,
}) => {
    const transaction = await fetchPaystackSuccessfulTransaction(reference);

    const invoices = await getInvoicesFromSchoolFeeTransaction(
        transaction
    );

    for (const invoice of invoices) {
        await assertInvoicePaymentAccess(user, invoice);
    }

    return recordVerifiedFeePayments({ invoices, transaction });
};

// ======================================================
// Paystack webhook for school fee payments
// ======================================================

export const handleSchoolFeePaystackWebhookService = async (event) => {
    if (event?.event !== "charge.success") {
        return null;
    }

    const transaction = event.data;
    if (!transaction || transaction.status !== "success") {
        return null;
    }

    const invoices = await getInvoicesFromSchoolFeeTransaction(
        transaction
    );

    if (
        invoices.length === 0 ||
        invoices.some(
            (invoice) => invoice.status === "Cancelled"
        )
    ) {
        return null;
    }

    return recordVerifiedFeePayments({ invoices, transaction });
};
