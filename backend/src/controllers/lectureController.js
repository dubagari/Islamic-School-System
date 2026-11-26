import {
    cancelLectureService,
    createLectureService,
    getLectureOptionsService,
    getManagedLecturesService,
    getPublicLectureByIdService,
    getPublicLecturesService,
    getStudentLectureByIdService,
    getStudentLecturesService,
    publishLectureService,
    updateLectureService,
} from "../services/lectureService.js";

// ======================================================
// Public Lectures
// ======================================================

export const getPublicLecturesController = async (
    req,
    res,
    next
) => {
    try {
        const result = await getPublicLecturesService(
            req.validatedQuery || req.query
        );

        res.status(200).json({
            success: true,
            message:
                "Public lectures retrieved successfully.",
            data: result.data,
            pagination: result.pagination,
        });
    } catch (error) {
        next(error);
    }
};

export const getPublicLectureByIdController = async (
    req,
    res,
    next
) => {
    try {
        const lecture =
            await getPublicLectureByIdService(
                req.params.id
            );

        res.status(200).json({
            success: true,
            message:
                "Public lecture retrieved successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};

// ======================================================
// Student Lectures
// ======================================================

export const getStudentLecturesController = async (
    req,
    res,
    next
) => {
    try {
        const result = await getStudentLecturesService(
            req.user,
            req.validatedQuery || req.query
        );

        res.status(200).json({
            success: true,
            message:
                "Lectures retrieved successfully.",
            data: result.data,
            pagination: result.pagination,
        });
    } catch (error) {
        next(error);
    }
};

export const getStudentLectureByIdController = async (
    req,
    res,
    next
) => {
    try {
        const lecture =
            await getStudentLectureByIdService(
                req.params.id,
                req.user
            );

        res.status(200).json({
            success: true,
            message:
                "Lecture retrieved successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};

// ======================================================
// Management
// ======================================================

export const getLectureOptionsController = async (
    req,
    res,
    next
) => {
    try {
        const options =
            await getLectureOptionsService(req.user);

        res.status(200).json({
            success: true,
            message:
                "Lecture options retrieved successfully.",
            data: options,
        });
    } catch (error) {
        next(error);
    }
};

export const getManagedLecturesController = async (
    req,
    res,
    next
) => {
    try {
        const result = await getManagedLecturesService(
            req.user,
            req.validatedQuery || req.query
        );

        res.status(200).json({
            success: true,
            message:
                "Lectures retrieved successfully.",
            data: result.data,
            pagination: result.pagination,
        });
    } catch (error) {
        next(error);
    }
};

export const createLectureController = async (
    req,
    res,
    next
) => {
    try {
        const lecture = await createLectureService(
            req.body,
            req.user
        );

        res.status(201).json({
            success: true,
            message: lecture.isPublished
                ? "Lecture created and published successfully."
                : "Lecture created successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};

export const updateLectureController = async (
    req,
    res,
    next
) => {
    try {
        const lecture = await updateLectureService(
            req.params.id,
            req.body,
            req.user
        );

        res.status(200).json({
            success: true,
            message: "Lecture updated successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};

export const publishLectureController = async (
    req,
    res,
    next
) => {
    try {
        const lecture = await publishLectureService(
            req.params.id,
            req.user
        );

        res.status(200).json({
            success: true,
            message: "Lecture published successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};

export const cancelLectureController = async (
    req,
    res,
    next
) => {
    try {
        const lecture = await cancelLectureService(
            req.params.id,
            req.user
        );

        res.status(200).json({
            success: true,
            message: "Lecture cancelled successfully.",
            data: lecture,
        });
    } catch (error) {
        next(error);
    }
};
