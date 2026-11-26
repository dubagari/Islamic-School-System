import express from "express";

import {
    cancelLectureController,
    createLectureController,
    getLectureOptionsController,
    getManagedLecturesController,
    getPublicLectureByIdController,
    getPublicLecturesController,
    getStudentLectureByIdController,
    getStudentLecturesController,
    publishLectureController,
    updateLectureController,
} from "../controllers/lectureController.js";

import {
    authorize,
    protect,
} from "../middleware/authMiddleware.js";
import validate from "../middleware/validate.js";
import { idParam } from "../validators/common.js";
import {
    createLectureSchema,
    lectureQuerySchema,
    publicLectureQuerySchema,
    studentLectureQuerySchema,
    updateLectureSchema,
} from "../validators/lectureValidators.js";

const router = express.Router();

// ======================================================
// Public
// ======================================================

router.get(
    "/public",
    validate(publicLectureQuerySchema, "query"),
    getPublicLecturesController
);

router.get(
    "/public/:id",
    validate(idParam("id"), "params"),
    getPublicLectureByIdController
);

// ======================================================
// Authenticated
// ======================================================

router.use(protect);

router.get(
    "/options",
    authorize("admin", "teacher"),
    getLectureOptionsController
);

router.get(
    "/student",
    authorize("student"),
    validate(studentLectureQuerySchema, "query"),
    getStudentLecturesController
);

router.get(
    "/student/:id",
    authorize("student"),
    validate(idParam("id"), "params"),
    getStudentLectureByIdController
);

router.get(
    "/manage",
    authorize("admin", "teacher"),
    validate(lectureQuerySchema, "query"),
    getManagedLecturesController
);

router.post(
    "/",
    authorize("admin", "teacher"),
    validate(createLectureSchema),
    createLectureController
);

router.patch(
    "/:id",
    authorize("admin", "teacher"),
    validate(idParam("id"), "params"),
    validate(updateLectureSchema),
    updateLectureController
);

router.post(
    "/:id/publish",
    authorize("admin", "teacher"),
    validate(idParam("id"), "params"),
    publishLectureController
);

router.post(
    "/:id/cancel",
    authorize("admin", "teacher"),
    validate(idParam("id"), "params"),
    cancelLectureController
);

export default router;
