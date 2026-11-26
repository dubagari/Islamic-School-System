import AcademicSession from "../models/AcademicSession.js";
import AdmissionApplication from "../models/AdmissionApplication.js";
import Counter from "../models/Counter.js";
import { badRequest, notFound } from "../utils/AppError.js";
import {
    getPagination,
    paginatedResult,
} from "../utils/pagination.js";
import { buildSearchFilter } from "../utils/search.js";

// ======================================================
// Generate Application Number
// Format: DU/ADM/2026/00001
// ======================================================

const generateApplicationNumber = async () => {
    const year = new Date().getFullYear();

    const counter = await Counter.findOneAndUpdate(
        {
            key: `admission_application_${year}`,
        },
        {
            $inc: {
                sequence: 1,
            },
        },
        {
            returnDocument: "after",
            upsert: true,
        }
    );

    const sequence = String(counter.sequence).padStart(
        5,
        "0"
    );

    return `DU/ADM/${year}/${sequence}`;
};

const ensureActiveAcademicSession = async (academicSession) => {
    let session;

    if (academicSession) {
        session = await AcademicSession.findOne({
            _id: academicSession,
            isActive: true,
        });
    } else {
        session = await AcademicSession.findOne({
            isActive: true,
            isCurrent: true,
        });

        if (!session) {
            session = await AcademicSession.findOne({
                isActive: true,
            }).sort({ startDate: -1 });
        }
    }

    if (!session) {
        throw badRequest(
            "Admissions are not open because no active academic session is available."
        );
    }

    return session;
};

// ======================================================
// Create Admission Application
// ======================================================

export const createAdmissionApplicationService =
    async (data) => {
        const {
            firstName,
            middleName,
            lastName,
            gender,
            dateOfBirth,
            email,
            phone,
            address,
            parentName,
            parentPhone,
            parentEmail,
            relationship,
            academicSession,
            programs,
            currentLevel,
            previousMadrasa,
            photoUrl,
        } = data;

        const session = await ensureActiveAcademicSession(
            academicSession
        );

        // ----------------------------------------------
        // Basic duplicate check
        // ----------------------------------------------

        const existingApplication =
            await AdmissionApplication.findOne({
                phone,
                status: {
                    $in: [
                        "Pending",
                        "Approved",
                    ],
                },
            });

        if (existingApplication) {
            throw new Error(
                "An active admission application already exists for this phone number."
            );
        }

        // ----------------------------------------------
        // Generate application number
        // ----------------------------------------------

        const applicationNumber =
            await generateApplicationNumber();

        // ----------------------------------------------
        // Create application
        // ----------------------------------------------

        const application =
            await AdmissionApplication.create({
                firstName,
                middleName,
                lastName,
                gender,
                dateOfBirth,
                email,
                phone,
                address,
                parentName,
                parentPhone,
                parentEmail,
                relationship,
                academicSession: session._id,
                programs,
                currentLevel,
                previousMadrasa,
                photoUrl,

                applicationNumber,

                status: "Pending",
                statusReason: "",

                paymentStatus: "Pending",
                registrationNumber: null,
            });

        return application;
    };

// ======================================================
// Get All Admission Applications
// ======================================================

export const getAdmissionApplicationsService =
    async (query = {}) => {
        const { page, limit, skip } = getPagination(query);

        const filter = {
            ...buildSearchFilter(query.search, [
                "applicationNumber",
                "firstName",
                "middleName",
                "lastName",
                "phone",
                "email",
                "parentName",
                "parentPhone",
            ]),
        };

        if (query.status) {
            filter.status = query.status;
        }

        if (query.paymentStatus) {
            filter.paymentStatus = query.paymentStatus;
        }

        const [applications, total] = await Promise.all([
            AdmissionApplication.find(filter)
                .populate(
                    "academicSession",
                    "name startDate endDate isCurrent isActive"
                )
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            AdmissionApplication.countDocuments(filter),
        ]);

        return paginatedResult(applications, total, {
            page,
            limit,
        });
    };

// ======================================================
// Get Application By ID
// ======================================================

export const getAdmissionApplicationByIdService =
    async (id) => {
        const application =
            await AdmissionApplication.findById(id).populate(
                "academicSession",
                "name startDate endDate isCurrent isActive"
            );

        if (!application) {
            throw new Error(
                "Admission application not found."
            );
        }

        return application;
    };

// ======================================================
// Get Application By Application Number
// ======================================================

const normalizePhone = (value) =>
    String(value || "").replace(/\D/g, "").slice(-10);

export const phoneMatchesApplication = (application, phone) => {
    const expected = normalizePhone(phone);

    if (!expected) {
        return false;
    }

    return (
        normalizePhone(application.phone) === expected ||
        normalizePhone(application.parentPhone) === expected
    );
};

export const getAdmissionApplicationByNumberService =
    async (applicationNumber, phone) => {
        const application =
            await AdmissionApplication.findOne({
                applicationNumber,
            }).populate(
                "academicSession",
                "name startDate endDate isCurrent isActive"
            );

        if (
            !application ||
            !phoneMatchesApplication(application, phone)
        ) {
            throw notFound(
                "Application not found or phone number does not match."
            );
        }

        return application;
    };

// ======================================================
// Approve Admission Application
// ======================================================

export const approveAdmissionApplicationService =
    async (id) => {
        const application =
            await AdmissionApplication.findById(id);

        if (!application) {
            throw new Error(
                "Admission application not found."
            );
        }

        if (application.status === "Approved") {
            throw new Error(
                "Admission application is already approved."
            );
        }

        if (application.status === "Rejected") {
            throw new Error(
                "A rejected application cannot be approved."
            );
        }

        application.status = "Approved";
        application.approvedAt = new Date();
        application.rejectedAt = null;
        application.statusReason = "";

        await application.save();

        await application.populate(
            "academicSession",
            "name startDate endDate isCurrent isActive"
        );

        return application;
    };

// ======================================================
// Reject Admission Application
// ======================================================

export const rejectAdmissionApplicationService =
    async (id, reason = "") => {
        const application =
            await AdmissionApplication.findById(id);

        if (!application) {
            throw new Error(
                "Admission application not found."
            );
        }

        if (application.status === "Approved") {
            throw new Error(
                "An approved application cannot be rejected."
            );
        }

        if (application.status === "Rejected") {
            throw new Error(
                "Admission application is already rejected."
            );
        }

        application.status = "Rejected";
        application.rejectedAt = new Date();
        application.approvedAt = null;
        application.statusReason = reason;

        await application.save();

        await application.populate(
            "academicSession",
            "name startDate endDate isCurrent isActive"
        );

        return application;
    };

// ======================================================
// Update Admission Application
// ======================================================

export const updateAdmissionApplicationService =
    async (id, data) => {
        const application =
            await AdmissionApplication.findById(id);

        if (!application) {
            throw new Error(
                "Admission application not found."
            );
        }

        if (data.academicSession) {
            await ensureActiveAcademicSession(
                data.academicSession
            );
        }

        // Do not allow these to be changed manually
        delete data.applicationNumber;
        delete data.registrationNumber;
        delete data.paymentStatus;

        // Do not allow applicant to manually change
        // admission status through the general update route
        delete data.status;
        delete data.approvedAt;
        delete data.rejectedAt;

        Object.assign(application, data);

        await application.save();

        return application;
    };