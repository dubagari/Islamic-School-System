import AcademicClass from "../models/AcademicClass.js";
import ClassSubject from "../models/ClassSubject.js";
import Lecture from "../models/Lecture.js";
import Student from "../models/Student.js";
import TeacherAssignment from "../models/TeacherAssignment.js";
import User from "../models/User.js";
import {
    assertTeacherClassSupervisorAccess,
    assertTeacherClassSubjectWriteAccess,
    getStudentForUser,
} from "./accessControlService.js";
import { createNotificationsForUsers } from "./communicationService.js";
import {
    getPagination,
    paginatedResult,
} from "../utils/pagination.js";
import { buildSearchFilter } from "../utils/search.js";
import {
    buildYouTubeEmbedUrl,
    buildYouTubeWatchUrl,
    extractYouTubeVideoId,
} from "../utils/youtube.js";
import {
    badRequest,
    forbidden,
    notFound,
} from "../utils/AppError.js";
import { isAdminRole } from "../utils/roles.js";

// ======================================================
// Helpers
// ======================================================

const toId = (value) =>
    value && typeof value === "object" && "_id" in value
        ? value._id
        : value;

const getLectureStatus = (lecture, now = new Date()) => {
    if (lecture.isCancelled) {
        return "Cancelled";
    }

    if ((lecture.lectureType ?? "Live") === "Recorded") {
        return "Available";
    }

    const startAt = new Date(lecture.startAt).getTime();
    const endAt = new Date(lecture.endAt).getTime();
    const nowTime = now.getTime();

    if (nowTime < startAt) {
        return "Scheduled";
    }

    if (nowTime <= endAt) {
        return "Live";
    }

    return "Ended";
};

const assertValidTimeRange = (startAt, endAt) => {
    if (
        !startAt ||
        !endAt ||
        Date.parse(endAt) <= Date.parse(startAt)
    ) {
        throw badRequest(
            "The end time must be after the start time."
        );
    }
};

const normalizeScope = async ({
    academicClass,
    classSubject,
}) => {
    if (classSubject) {
        const classSubjectRecord =
            await ClassSubject.findById(classSubject).populate(
                "academicClass",
                "name"
            );

        if (!classSubjectRecord) {
            throw notFound("Class subject not found.");
        }

        const subjectClassId = toId(
            classSubjectRecord.academicClass
        );

        if (
            academicClass &&
            String(academicClass) !== String(subjectClassId)
        ) {
            throw badRequest(
                "The selected subject does not belong to the selected class."
            );
        }

        return {
            academicClass: subjectClassId,
            classSubject: classSubjectRecord._id,
        };
    }

    if (academicClass) {
        const classRecord = await AcademicClass.findById(
            academicClass
        );

        if (!classRecord) {
            throw notFound("Academic class not found.");
        }

        return {
            academicClass: classRecord._id,
            classSubject: null,
        };
    }

    return {
        academicClass: null,
        classSubject: null,
    };
};

const assertCanManageLectureScope = async (
    user,
    { academicClass, classSubject },
    visibility
) => {
    if (isAdminRole(user.role)) {
        return;
    }

    if (user.role !== "teacher") {
        throw forbidden();
    }

    if (visibility !== "Private") {
        throw forbidden(
            "Teachers can only create private lectures."
        );
    }

    if (classSubject) {
        await assertTeacherClassSubjectWriteAccess(
            user._id,
            classSubject
        );
        return;
    }

    if (academicClass) {
        await assertTeacherClassSupervisorAccess(
            user._id,
            academicClass
        );
        return;
    }

    throw badRequest(
        "Select one of your classes or class subjects."
    );
};

const assertCanManageLecture = async (lecture, user) => {
    if (isAdminRole(user.role)) {
        return;
    }

    if (user.role !== "teacher") {
        throw forbidden();
    }

    if (lecture.visibility !== "Private") {
        throw forbidden(
            "Teachers can only manage private lectures."
        );
    }

    await assertCanManageLectureScope(
        user,
        {
            academicClass: toId(lecture.academicClass),
            classSubject: toId(lecture.classSubject),
        },
        lecture.visibility
    );
};

const populateLecture = (query) =>
    query
        .populate("academicClass", "name capacity")
        .populate({
            path: "classSubject",
            select:
                "courseCode academicClass subject academicSemester",
            populate: [
                {
                    path: "subject",
                    select: "name prefix",
                },
                {
                    path: "academicSemester",
                    select: "name",
                },
            ],
        })
        .populate(
            "presenter",
            "fullName username role"
        )
        .populate(
            "createdBy",
            "fullName username role"
        );

const serializeLecture = (
    lecture,
    { management = false, now = new Date() } = {}
) => {
    const data =
        typeof lecture.toObject === "function"
            ? lecture.toObject()
            : lecture;

    const status = getLectureStatus(data, now);
    const recordingVisible =
        management ||
        status === "Ended";

    return {
        ...data,
        lectureType: data.lectureType ?? "Live",
        status,
        isLive: status === "Live",
        youtubeWatchUrl: buildYouTubeWatchUrl(
            data.youtubeVideoId
        ),
        youtubeEmbedUrl: buildYouTubeEmbedUrl(
            data.youtubeVideoId
        ),
        recordingUrl:
            data.recordingVideoId && recordingVisible
                ? buildYouTubeWatchUrl(data.recordingVideoId)
                : null,
        recordingEmbedUrl:
            data.recordingVideoId && recordingVisible
                ? buildYouTubeEmbedUrl(data.recordingVideoId)
                : null,
    };
};

const buildStatusFilter = (status, now) => {
    if (!status) {
        return null;
    }

    if (status === "Cancelled") {
        return { isCancelled: true };
    }

    if (status === "Available") {
        return {
            isCancelled: false,
            lectureType: "Recorded",
        };
    }

    if (status === "Scheduled") {
        return {
            isCancelled: false,
            lectureType: { $ne: "Recorded" },
            startAt: { $gt: now },
        };
    }

    if (status === "Live") {
        return {
            isCancelled: false,
            lectureType: { $ne: "Recorded" },
            startAt: { $lte: now },
            endAt: { $gte: now },
        };
    }

    return {
        isCancelled: false,
        lectureType: { $ne: "Recorded" },
        endAt: { $lt: now },
    };
};

const buildLectureFilter = ({
    base = {},
    query = {},
    now = new Date(),
}) => {
    const filters = [base];

    const searchFilter = buildSearchFilter(
        query.search,
        ["title", "description"]
    );

    if (Object.keys(searchFilter).length > 0) {
        filters.push(searchFilter);
    }

    if (query.visibility) {
        filters.push({
            visibility: query.visibility,
        });
    }

    if (query.lectureType === "Recorded") {
        filters.push({
            lectureType: "Recorded",
        });
    } else if (query.lectureType === "Live") {
        filters.push({
            lectureType: { $ne: "Recorded" },
        });
    }

    if (query.academicClass) {
        filters.push({
            academicClass: query.academicClass,
        });
    }

    if (query.classSubject) {
        filters.push({
            classSubject: query.classSubject,
        });
    }

    const statusFilter = buildStatusFilter(
        query.status,
        now
    );

    if (statusFilter) {
        filters.push(statusFilter);
    }

    return filters.length === 1
        ? filters[0]
        : { $and: filters };
};

const getListSort = ({ status, lectureType }, fallback) => {
    if (status === "Ended") {
        return { endAt: -1 };
    }

    if (status === "Available" || lectureType === "Recorded") {
        return { publishedAt: -1, createdAt: -1 };
    }

    return fallback;
};

const getTeacherAllowedClassIds = async (
    teacherUserId
) => {
    const [
        supervisedClassIds,
        assignedClassSubjectIds,
    ] = await Promise.all([
        AcademicClass.find({
            classTeacher: teacherUserId,
            isActive: true,
        }).distinct("_id"),
        TeacherAssignment.find({
            teacher: teacherUserId,
            isActive: true,
        }).distinct("classSubject"),
    ]);

    const assignedClassIds =
        assignedClassSubjectIds.length > 0
            ? await ClassSubject.find({
                  _id: {
                      $in: assignedClassSubjectIds,
                  },
                  isActive: true,
              }).distinct("academicClass")
            : [];

    return [
        ...new Set(
            [
                ...supervisedClassIds,
                ...assignedClassIds,
            ].map((id) => id.toString())
        ),
    ];
};

const notifyStudentsOfLecture = async (lecture) => {
    const studentFilter = {
        isActive: true,
        status: "Active",
    };

    if (lecture.academicClass) {
        studentFilter.academicClass =
            lecture.academicClass;
    }

    const students = await Student.find(
        studentFilter
    ).select("user");

    const userIds = students
        .map((student) => student.user)
        .filter(Boolean);

    if (userIds.length === 0) {
        return 0;
    }

    const isRecorded =
        (lecture.lectureType ?? "Live") === "Recorded";
    const startAt = new Date(lecture.startAt);

    const when = Number.isNaN(startAt.getTime())
        ? ""
        : startAt.toLocaleString("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
          });

    if (isRecorded) {
        return await createNotificationsForUsers({
            userIds,
            title: `New recorded lecture: ${lecture.title}`,
            message:
                "Your lecturer has published a recorded lecture. Open Online Lectures in your portal to watch.",
            type: "lecture",
            referenceId: lecture._id,
            createdBy: lecture.createdBy,
        });
    }

    return await createNotificationsForUsers({
        userIds,
        title: `New online lecture: ${lecture.title}`,
        message: when
            ? `Your lecturer has scheduled an online class for ${when}. Open Online Lectures in your portal to join.`
            : "Your lecturer has scheduled a new online class. Open Online Lectures in your portal to join.",
        type: "lecture",
        referenceId: lecture._id,
        createdBy: lecture.createdBy,
    });
};

const sendLectureNotifications = async (
    lecture
) => {
    if (lecture.visibility !== "Private") {
        return;
    }

    try {
        await notifyStudentsOfLecture(lecture);
        lecture.notifiedAt = new Date();
        await lecture.save();
    } catch {
        // Notification delivery must not block the lecture.
    }
};

const resolvePresenter = async (data, user) => {
    if (!isAdminRole(user.role)) {
        return user._id;
    }

    if (!data.presenter) {
        return user._id;
    }

    const presenter = await User.findById(
        data.presenter
    ).select("role isActive");

    if (
        !presenter ||
        !presenter.isActive ||
        !["admin", "super_admin", "teacher"].includes(
            presenter.role
        )
    ) {
        throw badRequest(
            "Select an active teacher or administrator as the presenter."
        );
    }

    return presenter._id;
};

// ======================================================
// Public Lectures
// ======================================================

export const getPublicLecturesService = async (
    query = {}
) => {
    const pagination = getPagination(query);
    const now = new Date();

    const filter = buildLectureFilter({
        base: {
            visibility: "Public",
            isPublished: true,
            isCancelled: false,
        },
        query,
        now,
    });

    const [lectures, total] = await Promise.all([
        populateLecture(
            Lecture.find(filter)
                .sort(
                    getListSort(query, {
                        startAt: 1,
                    })
                )
                .skip(pagination.skip)
                .limit(pagination.limit)
        ),
        Lecture.countDocuments(filter),
    ]);

    return paginatedResult(
        lectures.map((lecture) =>
            serializeLecture(lecture, { now })
        ),
        total,
        pagination
    );
};

export const getPublicLectureByIdService = async (
    id
) => {
    const lecture = await populateLecture(
        Lecture.findOne({
            _id: id,
            visibility: "Public",
            isPublished: true,
            isCancelled: false,
        })
    );

    if (!lecture) {
        throw notFound("Lecture not found.");
    }

    return serializeLecture(lecture);
};

// ======================================================
// Student Lectures
// ======================================================

const assertStudentCanViewLecture = (
    lecture,
    student
) => {
    if (lecture.visibility === "Public") {
        return;
    }

    if (
        !student.isActive ||
        student.status !== "Active"
    ) {
        throw forbidden(
            "Only active enrolled students can access this lecture."
        );
    }

    const lectureClassId = toId(lecture.academicClass);

    if (
        lectureClassId &&
        String(lectureClassId) !==
            String(toId(student.academicClass))
    ) {
        throw forbidden(
            "This lecture is not available to your class."
        );
    }
};

export const getStudentLecturesService = async (
    user,
    query = {}
) => {
    const student = await getStudentForUser(user._id);
    const pagination = getPagination(query);
    const now = new Date();

    const privateAccess =
        student.isActive &&
        student.status === "Active";

    const visibilityClauses = [
        { visibility: "Public" },
    ];

    if (privateAccess) {
        visibilityClauses.push({
            visibility: "Private",
            academicClass: null,
        });

        if (student.academicClass) {
            visibilityClauses.push({
                visibility: "Private",
                academicClass: student.academicClass,
            });
        }
    }

    const filter = buildLectureFilter({
        base: {
            isPublished: true,
            isCancelled: false,
            $or: visibilityClauses,
        },
        query,
        now,
    });

    const [lectures, total] = await Promise.all([
        populateLecture(
            Lecture.find(filter)
                .sort(
                    getListSort(query, {
                        startAt: 1,
                    })
                )
                .skip(pagination.skip)
                .limit(pagination.limit)
        ),
        Lecture.countDocuments(filter),
    ]);

    return paginatedResult(
        lectures.map((lecture) =>
            serializeLecture(lecture, { now })
        ),
        total,
        pagination
    );
};

export const getStudentLectureByIdService = async (
    id,
    user
) => {
    const [lecture, student] = await Promise.all([
        populateLecture(Lecture.findById(id)),
        getStudentForUser(user._id),
    ]);

    if (!lecture || !lecture.isPublished || lecture.isCancelled) {
        throw notFound("Lecture not found.");
    }

    assertStudentCanViewLecture(lecture, student);

    return serializeLecture(lecture);
};

// ======================================================
// Management
// ======================================================

export const getManagedLecturesService = async (
    user,
    query = {}
) => {
    const pagination = getPagination(query);
    const now = new Date();

    const base = {};

    if (!isAdminRole(user.role)) {
        if (user.role !== "teacher") {
            throw forbidden();
        }

        const allowedClassIds =
            await getTeacherAllowedClassIds(user._id);

        if (allowedClassIds.length === 0) {
            return paginatedResult(
                [],
                0,
                pagination
            );
        }

        base.visibility = "Private";
        base.academicClass = {
            $in: allowedClassIds,
        };
    }

    const filter = buildLectureFilter({
        base,
        query,
        now,
    });

    const [lectures, total] = await Promise.all([
        populateLecture(
            Lecture.find(filter)
                .sort(
                    getListSort(query, {
                        startAt: -1,
                    })
                )
                .skip(pagination.skip)
                .limit(pagination.limit)
        ),
        Lecture.countDocuments(filter),
    ]);

    return paginatedResult(
        lectures.map((lecture) =>
            serializeLecture(lecture, {
                management: true,
                now,
            })
        ),
        total,
        pagination
    );
};

export const getLectureOptionsService = async (
    user
) => {
    const [classes, classSubjects] = await Promise.all([
        AcademicClass.find({ isActive: true })
            .select("name")
            .sort({ name: 1 }),
        ClassSubject.find({ isActive: true })
            .populate("academicClass", "name")
            .populate("subject", "name prefix")
            .populate("academicSemester", "name")
            .sort({ courseCode: 1 }),
    ]);

    if (isAdminRole(user.role)) {
        return {
            classes,
            classSubjects,
        };
    }

    if (user.role !== "teacher") {
        throw forbidden();
    }

    const [
        supervisedClasses,
        assignments,
    ] = await Promise.all([
        AcademicClass.find({
            classTeacher: user._id,
            isActive: true,
        })
            .select("name")
            .sort({ name: 1 }),
        TeacherAssignment.find({
            teacher: user._id,
            isActive: true,
        }).populate({
            path: "classSubject",
            match: { isActive: true },
            populate: [
                {
                    path: "academicClass",
                    select: "name",
                },
                {
                    path: "subject",
                    select: "name prefix",
                },
                {
                    path: "academicSemester",
                    select: "name",
                },
            ],
        }),
    ]);

    const assignedSubjects = assignments
        .map((assignment) => assignment.classSubject)
        .filter(Boolean);

    const classMap = new Map();

    supervisedClasses.forEach((record) => {
        classMap.set(record._id.toString(), {
            _id: record._id,
            name: record.name,
            isClassTeacher: true,
        });
    });

    assignedSubjects.forEach((classSubject) => {
        const record = classSubject.academicClass;

        if (record?._id) {
            const classId = record._id.toString();

            if (!classMap.has(classId)) {
                classMap.set(classId, {
                    _id: record._id,
                    name: record.name,
                    isClassTeacher: false,
                });
            }
        }
    });

    return {
        classes: Array.from(classMap.values()),
        classSubjects: assignedSubjects,
    };
};

// ======================================================
// Create / Update / Publish / Cancel
// ======================================================

export const createLectureService = async (
    data,
    user
) => {
    const visibility =
        data.visibility ?? "Private";
    const lectureType =
        data.lectureType ?? "Live";
    const isRecorded = lectureType === "Recorded";

    if (
        !isAdminRole(user.role) &&
        visibility !== "Private"
    ) {
        throw forbidden(
            "Only administrators can publish public lectures."
        );
    }

    const youtubeVideoId =
        extractYouTubeVideoId(data.youtubeUrl);

    if (!youtubeVideoId) {
        throw badRequest(
            "Enter a valid YouTube video URL."
        );
    }

    const recordingVideoId =
        !isRecorded && data.recordingUrl
            ? extractYouTubeVideoId(data.recordingUrl)
            : null;

    if (
        !isRecorded &&
        data.recordingUrl &&
        !recordingVideoId
    ) {
        throw badRequest(
            "Enter a valid YouTube recording URL."
        );
    }

    if (!isRecorded) {
        assertValidTimeRange(data.startAt, data.endAt);
    }

    const scope = await normalizeScope({
        academicClass: data.academicClass,
        classSubject: data.classSubject,
    });

    await assertCanManageLectureScope(
        user,
        scope,
        visibility
    );

    const presenter = await resolvePresenter(data, user);

    const lecture = await Lecture.create({
        title: data.title,
        description: data.description ?? "",
        visibility,
        lectureType,
        academicClass: scope.academicClass,
        classSubject: scope.classSubject,
        presenter,
        startAt: isRecorded ? null : data.startAt,
        endAt: isRecorded ? null : data.endAt,
        youtubeVideoId,
        recordingVideoId:
            recordingVideoId ?? "",
        isPublished: Boolean(data.isPublished),
        publishedAt: data.isPublished
            ? new Date()
            : null,
        createdBy: user._id,
        updatedBy: user._id,
    });

    if (lecture.isPublished) {
        await sendLectureNotifications(lecture);
    }

    const populated = await populateLecture(
        Lecture.findById(lecture._id)
    );

    return serializeLecture(populated, {
        management: true,
    });
};

export const updateLectureService = async (
    id,
    data,
    user
) => {
    const lecture = await populateLecture(
        Lecture.findById(id)
    );

    if (!lecture) {
        throw notFound("Lecture not found.");
    }

    await assertCanManageLecture(lecture, user);

    if (
        data.visibility &&
        !isAdminRole(user.role) &&
        data.visibility !== "Private"
    ) {
        throw forbidden(
            "Only administrators can publish public lectures."
        );
    }

    if (data.title !== undefined) {
        lecture.title = data.title;
    }

    if (data.description !== undefined) {
        lecture.description = data.description;
    }

    if (data.visibility !== undefined) {
        lecture.visibility = data.visibility;
    }

    const lectureType =
        data.lectureType ?? lecture.lectureType ?? "Live";
    const isRecorded = lectureType === "Recorded";

    lecture.lectureType = lectureType;

    if (data.youtubeUrl !== undefined) {
        const videoId = extractYouTubeVideoId(
            data.youtubeUrl
        );

        if (!videoId) {
            throw badRequest(
                "Enter a valid YouTube video URL."
            );
        }

        lecture.youtubeVideoId = videoId;
    }

    if (isRecorded) {
        lecture.recordingVideoId = "";
    } else if (data.recordingUrl !== undefined) {
        if (
            data.recordingUrl === null ||
            data.recordingUrl === ""
        ) {
            lecture.recordingVideoId = "";
        } else {
            const videoId = extractYouTubeVideoId(
                data.recordingUrl
            );

            if (!videoId) {
                throw badRequest(
                    "Enter a valid YouTube recording URL."
                );
            }

            lecture.recordingVideoId = videoId;
        }
    }

    if (data.presenter !== undefined) {
        if (!isAdminRole(user.role)) {
            throw forbidden(
                "Only administrators can change the presenter."
            );
        }

        lecture.presenter = await resolvePresenter(
            data,
            user
        );
    }

    if (
        data.academicClass !== undefined ||
        data.classSubject !== undefined
    ) {
        const scope = await normalizeScope({
            academicClass:
                data.academicClass !== undefined
                    ? data.academicClass
                    : toId(lecture.academicClass),
            classSubject:
                data.classSubject !== undefined
                    ? data.classSubject
                    : toId(lecture.classSubject),
        });

        await assertCanManageLectureScope(
            user,
            scope,
            lecture.visibility
        );

        lecture.academicClass = scope.academicClass;
        lecture.classSubject = scope.classSubject;
    }

    if (isRecorded) {
        lecture.startAt = null;
        lecture.endAt = null;
    } else {
        const startAt =
            data.startAt ?? lecture.startAt;
        const endAt = data.endAt ?? lecture.endAt;

        assertValidTimeRange(startAt, endAt);

        lecture.startAt = startAt;
        lecture.endAt = endAt;
    }

    const wasPublished = lecture.isPublished;

    if (data.isPublished !== undefined) {
        lecture.isPublished = data.isPublished;
    }

    if (lecture.isPublished && !wasPublished) {
        lecture.publishedAt = new Date();
    }

    lecture.updatedBy = user._id;

    await lecture.save();

    if (lecture.isPublished && !wasPublished) {
        await sendLectureNotifications(lecture);
    }

    const populated = await populateLecture(
        Lecture.findById(lecture._id)
    );

    return serializeLecture(populated, {
        management: true,
    });
};

export const publishLectureService = async (
    id,
    user
) => {
    const lecture = await populateLecture(
        Lecture.findById(id)
    );

    if (!lecture) {
        throw notFound("Lecture not found.");
    }

    await assertCanManageLecture(lecture, user);

    const wasPublished = lecture.isPublished;

    if (!lecture.isPublished) {
        lecture.isPublished = true;
        lecture.publishedAt = new Date();
        lecture.updatedBy = user._id;
        await lecture.save();
    }

    if (
        lecture.isPublished &&
        (!wasPublished || !lecture.notifiedAt)
    ) {
        await sendLectureNotifications(lecture);
    }

    const populated = await populateLecture(
        Lecture.findById(lecture._id)
    );

    return serializeLecture(populated, {
        management: true,
    });
};

export const cancelLectureService = async (
    id,
    user
) => {
    const lecture = await populateLecture(
        Lecture.findById(id)
    );

    if (!lecture) {
        throw notFound("Lecture not found.");
    }

    await assertCanManageLecture(lecture, user);

    lecture.isCancelled = true;
    lecture.cancelledAt = new Date();
    lecture.updatedBy = user._id;

    await lecture.save();

    const populated = await populateLecture(
        Lecture.findById(lecture._id)
    );

    return serializeLecture(populated, {
        management: true,
    });
};
