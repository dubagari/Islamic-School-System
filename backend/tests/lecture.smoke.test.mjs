import "dotenv/config";

import assert from "node:assert/strict";
import dns from "node:dns";
import { once } from "node:events";
import { test } from "node:test";

import bcrypt from "bcryptjs";
import mongoose from "mongoose";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const databaseName = (uri) => {
    const withoutQuery = uri.split("?")[0];
    return withoutQuery.slice(withoutQuery.lastIndexOf("/") + 1);
};

const deriveSmokeUri = (uri) => {
    const parsed = new URL(uri);
    const sourceName = parsed.pathname.replace(/^\//, "") || "lecture";
    parsed.pathname = `/${sourceName}_lecture_smoke`;
    return parsed.toString();
};

const TEST_DB_URI =
    process.env.LECTURE_SMOKE_MONGO_URI ||
    (process.env.MONGO_URI
        ? deriveSmokeUri(process.env.MONGO_URI)
        : "mongodb://127.0.0.1:27017/darul_ulum_lecture_smoke");
const TEST_PASSWORD = "LectureSmoke!234";
const VIDEO_ID = "dQw4w9WgXcQ";

const createFixture = async (models) => {
    const {
        AcademicClass,
        AcademicLevel,
        AcademicSection,
        AcademicSemester,
        AcademicSession,
        AdmissionApplication,
        ClassSubject,
        Student,
        StudentEnrollment,
        Subject,
        Teacher,
        TeacherAssignment,
        User,
    } = models;

    const suffix = `${Date.now()}${process.pid}`.slice(-12);
    const password = await bcrypt.hash(TEST_PASSWORD, 4);

    const section = await AcademicSection.create({
        name: `Lecture Smoke Section ${suffix}`,
        code: `LEC${suffix}`.toUpperCase(),
    });

    const level = await AcademicLevel.create({
        name: `Lecture Smoke Level ${suffix}`,
        levelNumber: 1,
        section: section._id,
    });

    const classA = await AcademicClass.create({
        name: `Lecture Smoke Class A ${suffix}`,
        academicLevel: level._id,
        capacity: 30,
    });

    const classB = await AcademicClass.create({
        name: `Lecture Smoke Class B ${suffix}`,
        academicLevel: level._id,
        capacity: 30,
    });

    const academicSession = await AcademicSession.create({
        name: `Lecture Smoke Session ${suffix}`,
        startDate: new Date(Date.now() - 30 * 86400000),
        endDate: new Date(Date.now() + 30 * 86400000),
        isCurrent: true,
    });

    const academicSemester = await AcademicSemester.create({
        name: "First Semester",
        academicSession: academicSession._id,
        startDate: new Date(Date.now() - 30 * 86400000),
        endDate: new Date(Date.now() + 30 * 86400000),
        isCurrent: true,
    });

    const subjectA = await Subject.create({
        name: `Lecture Smoke Subject A ${suffix}`,
        prefix: `LA${suffix}`.toUpperCase(),
        section: section._id,
    });

    const subjectB = await Subject.create({
        name: `Lecture Smoke Subject B ${suffix}`,
        prefix: `LB${suffix}`.toUpperCase(),
        section: section._id,
    });

    const subjectC = await Subject.create({
        name: `Lecture Smoke Subject C ${suffix}`,
        prefix: `LC${suffix}`.toUpperCase(),
        section: section._id,
    });

    const classSubjectA = await ClassSubject.create({
        academicClass: classA._id,
        subject: subjectA._id,
        academicSemester: academicSemester._id,
        courseCode: `LCA${suffix}`.toUpperCase(),
    });

    const classSubjectB = await ClassSubject.create({
        academicClass: classB._id,
        subject: subjectB._id,
        academicSemester: academicSemester._id,
        courseCode: `LCB${suffix}`.toUpperCase(),
    });

    const classSubjectC = await ClassSubject.create({
        academicClass: classA._id,
        subject: subjectC._id,
        academicSemester: academicSemester._id,
        courseCode: `LCC${suffix}`.toUpperCase(),
    });

    const userPayload = (role, label = role) => ({
        fullName: `Lecture Smoke ${label}`,
        username: `lecture_${label}_${suffix}`,
        email: `lecture_${label}_${suffix}@example.test`,
        password,
        role,
        mustChangePassword: false,
        isActive: true,
    });

    const admin = await User.create(userPayload("admin"));
    const teacherUser = await User.create(userPayload("teacher"));
    const otherTeacherUser = await User.create(
        userPayload("teacher", "other_teacher")
    );
    const studentAUser = await User.create(userPayload("student", "student_a"));
    const studentBUser = await User.create(userPayload("student", "student_b"));
    const suspendedStudentUser = await User.create(
        userPayload("student", "suspended_student")
    );

    const teacher = await Teacher.create({
        teacherNumber: `TL-${suffix}`.toUpperCase(),
        firstName: "Lecture",
        lastName: "Teacher",
        gender: "Male",
        status: "Active",
        employmentType: "Full Time",
        user: teacherUser._id,
        isActive: true,
    });

    const otherTeacher = await Teacher.create({
        teacherNumber: `TO-${suffix}`.toUpperCase(),
        firstName: "Other",
        lastName: "Teacher",
        gender: "Female",
        status: "Active",
        employmentType: "Full Time",
        user: otherTeacherUser._id,
        isActive: true,
    });

    teacherUser.teacher = teacher._id;
    await teacherUser.save();

    otherTeacherUser.teacher = otherTeacher._id;
    await otherTeacherUser.save();

    classA.classTeacher = teacherUser._id;
    await classA.save();

    const createStudent = async ({
        label,
        academicClass,
        user,
        isActive = true,
        status = "Active",
    }) => {
        const applicationNumber = `LAPP-${label}-${suffix}`;
        const registrationNumber = `LREG-${label}-${suffix}`;

        const admission = await AdmissionApplication.create({
            firstName: "Lecture",
            lastName: label,
            gender: "Male",
            dateOfBirth: new Date("2010-01-01"),
            phone: "08000000000",
            address: "Lecture smoke test address",
            parentName: "Lecture Parent",
            parentPhone: "08000000001",
            relationship: "Father",
            currentLevel: "JSS1",
            applicationNumber,
            registrationNumber,
            status: "Approved",
            paymentStatus: "Paid",
            paymentAmount: 1000,
            paidAt: new Date(),
        });

        const student = await Student.create({
            user: user._id,
            admissionApplication: admission._id,
            applicationNumber,
            registrationNumber,
            firstName: "Lecture",
            lastName: label,
            gender: "Male",
            dateOfBirth: new Date("2010-01-01"),
            phone: "08000000000",
            address: "Lecture smoke test address",
            parentName: "Lecture Parent",
            parentPhone: "08000000001",
            relationship: "Father",
            currentLevel: "JSS1",
            academicClass: academicClass._id,
            status,
            paymentStatus: "Paid",
            isActive,
        });

        user.student = student._id;
        await user.save();

        await StudentEnrollment.create({
            student: student._id,
            academicSession: academicSession._id,
            academicClass: academicClass._id,
            status: "Active",
            isActive: true,
        });

        return student;
    };

    const studentA = await createStudent({
        label: "student_a",
        academicClass: classA,
        user: studentAUser,
    });
    const studentB = await createStudent({
        label: "student_b",
        academicClass: classB,
        user: studentBUser,
    });
    const suspendedStudent = await createStudent({
        label: "suspended_student",
        academicClass: classA,
        user: suspendedStudentUser,
        status: "Suspended",
    });

    await TeacherAssignment.create({
        teacher: teacherUser._id,
        classSubject: classSubjectA._id,
        assignedBy: admin._id,
        isActive: true,
    });

    await TeacherAssignment.create({
        teacher: otherTeacherUser._id,
        classSubject: classSubjectB._id,
        assignedBy: admin._id,
        isActive: true,
    });

    await TeacherAssignment.create({
        teacher: otherTeacherUser._id,
        classSubject: classSubjectC._id,
        assignedBy: admin._id,
        isActive: true,
    });

    return {
        admin,
        academicSemester,
        academicSession,
        classA,
        classB,
        classSubjectA,
        classSubjectB,
        classSubjectC,
        suspendedStudent,
        suspendedStudentUser,
        otherTeacherUser,
        studentA,
        studentAUser,
        studentB,
        studentBUser,
        suffix,
        teacherUser,
    };
};

test("lecture end-to-end access and publication smoke test", async (t) => {
    const dbName = databaseName(TEST_DB_URI);

    assert.match(
        dbName,
        /smoke/i,
        `Refusing to run against database "${dbName}". The test database name must contain "smoke".`
    );

    process.env.NODE_ENV = "test";
    process.env.MONGO_URI = TEST_DB_URI;
    process.env.JWT_EXPIRES_IN = "1h";

    if (
        !process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32
    ) {
        process.env.JWT_SECRET =
            "lecture-smoke-test-secret-at-least-32-chars";
    }

    const { default: app } = await import("../src/app.js");

    const models = {
        AcademicClass: (
            await import("../src/models/AcademicClass.js")
        ).default,
        AcademicLevel: (
            await import("../src/models/AcademicLevel.js")
        ).default,
        AcademicSection: (
            await import("../src/models/AcademicSection.js")
        ).default,
        AcademicSemester: (
            await import("../src/models/AcademicSemester.js")
        ).default,
        AcademicSession: (
            await import("../src/models/AcademicSession.js")
        ).default,
        AdmissionApplication: (
            await import("../src/models/AdmissionApplication.js")
        ).default,
        ClassSubject: (
            await import("../src/models/ClassSubject.js")
        ).default,
        Notification: (
            await import("../src/models/Notification.js")
        ).default,
        Student: (await import("../src/models/Student.js")).default,
        StudentEnrollment: (
            await import("../src/models/StudentEnrollment.js")
        ).default,
        Subject: (await import("../src/models/Subject.js")).default,
        Teacher: (await import("../src/models/Teacher.js")).default,
        TeacherAssignment: (
            await import("../src/models/TeacherAssignment.js")
        ).default,
        User: (await import("../src/models/User.js")).default,
    };

    await mongoose.connect(TEST_DB_URI, {
        serverSelectionTimeoutMS: 5000,
    });
    await mongoose.connection.dropDatabase();

    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/api/v2`;

    t.after(async () => {
        await new Promise((resolve, reject) => {
            server.close((error) =>
                error ? reject(error) : resolve()
            );
        });

        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });

    const request = async (
        method,
        path,
        { token, body } = {}
    ) => {
        const response = await fetch(`${baseUrl}${path}`, {
            method,
            headers: {
                Accept: "application/json",
                ...(body === undefined
                    ? {}
                    : { "Content-Type": "application/json" }),
                ...(token
                    ? { Authorization: `Bearer ${token}` }
                    : {}),
            },
            body:
                body === undefined
                    ? undefined
                    : JSON.stringify(body),
        });

        const text = await response.text();
        let payload = null;

        try {
            payload = text ? JSON.parse(text) : null;
        } catch {
            payload = text;
        }

        return {
            status: response.status,
            body: payload,
            text,
        };
    };

    const expectStatus = (response, expected, label) => {
        assert.equal(
            response.status,
            expected,
            `${label}: expected HTTP ${expected}, got ${response.status} (${response.text})`
        );
    };

    const login = async (identifier, role) => {
        const response = await request("POST", "/auth/login", {
            body: {
                identifier,
                password: TEST_PASSWORD,
            },
        });

        expectStatus(response, 200, `login ${role}`);
        assert.equal(response.body.success, true);
        assert.equal(response.body.data.user.role, role);
        assert.ok(response.body.data.token);

        return {
            token: response.body.data.token,
            user: response.body.data.user,
        };
    };

    const schedule = (startHours, durationHours = 1) => {
        const startAt = new Date(
            Date.now() + startHours * 3600000
        );
        const endAt = new Date(
            startAt.getTime() + durationHours * 3600000
        );

        return {
            startAt: startAt.toISOString(),
            endAt: endAt.toISOString(),
        };
    };

    const createLecture = (token, body) =>
        request("POST", "/lectures", { token, body });

    const fixture = await createFixture(models);
    const sessions = {};

    t.diagnostic(`Using isolated database: ${dbName}`);

    await t.test("roles log in for lecture checks", async () => {
        sessions.admin = await login(
            fixture.admin.username,
            "admin"
        );
        sessions.teacher = await login(
            fixture.teacherUser.username,
            "teacher"
        );
        sessions.otherTeacher = await login(
            fixture.otherTeacherUser.username,
            "teacher"
        );
        sessions.studentA = await login(
            fixture.studentAUser.username,
            "student"
        );
        sessions.studentB = await login(
            fixture.studentBUser.username,
            "student"
        );
        sessions.suspendedStudent = await login(
            fixture.suspendedStudentUser.username,
            "student"
        );
    });

    await t.test(
        "admin publishes a public lecture without notifications",
        async () => {
            const response = await createLecture(
                sessions.admin.token,
                {
                    title: "Public Tajweed Lecture",
                    description: "A public lecture.",
                    visibility: "Public",
                    youtubeUrl: `https://youtu.be/${VIDEO_ID}`,
                    ...schedule(24),
                    isPublished: true,
                }
            );

            expectStatus(response, 201, "admin creates public lecture");
            assert.equal(response.body.data.visibility, "Public");
            assert.equal(response.body.data.status, "Scheduled");
            assert.equal(
                response.body.data.youtubeEmbedUrl,
                `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`
            );

            const publicList = await request(
                "GET",
                "/lectures/public?limit=50"
            );
            expectStatus(publicList, 200, "public lecture list");
            assert.ok(
                publicList.body.data.some(
                    (lecture) =>
                        lecture._id === response.body.data._id
                )
            );

            const notifications =
                await models.Notification.countDocuments({
                    referenceId: response.body.data._id,
                });
            assert.equal(notifications, 0);

            sessions.publicLectureId = response.body.data._id;
        }
    );

    await t.test(
        "recorded lectures are immediately available when published",
        async () => {
            const privateResponse = await createLecture(
                sessions.admin.token,
                {
                    title: "Recorded Fiqh Lesson",
                    description: "A recorded lesson.",
                    visibility: "Private",
                    lectureType: "Recorded",
                    classSubject: fixture.classSubjectA._id,
                    youtubeUrl: VIDEO_ID,
                    recordingUrl: VIDEO_ID,
                    isPublished: true,
                }
            );

            expectStatus(
                privateResponse,
                201,
                "admin creates private recorded lecture"
            );
            assert.equal(
                privateResponse.body.data.lectureType,
                "Recorded"
            );
            assert.equal(
                privateResponse.body.data.status,
                "Available"
            );
            assert.equal(privateResponse.body.data.isLive, false);
            assert.equal(privateResponse.body.data.startAt, null);
            assert.equal(privateResponse.body.data.endAt, null);
            assert.equal(
                privateResponse.body.data.recordingVideoId,
                ""
            );

            const notifications =
                await models.Notification.countDocuments({
                    referenceId: privateResponse.body.data._id,
                });
            assert.equal(notifications, 1);

            const listA = await request(
                "GET",
                "/lectures/student?limit=50",
                { token: sessions.studentA.token }
            );
            expectStatus(listA, 200, "student A recorded lecture list");
            assert.ok(
                listA.body.data.some(
                    (lecture) =>
                        lecture._id === privateResponse.body.data._id &&
                        lecture.status === "Available"
                )
            );

            const listB = await request(
                "GET",
                "/lectures/student?limit=50",
                { token: sessions.studentB.token }
            );
            expectStatus(listB, 200, "student B recorded lecture list");
            assert.ok(
                !listB.body.data.some(
                    (lecture) =>
                        lecture._id === privateResponse.body.data._id
                )
            );

            const publicResponse = await createLecture(
                sessions.admin.token,
                {
                    title: "Public Recorded Lesson",
                    visibility: "Public",
                    lectureType: "Recorded",
                    youtubeUrl: `https://youtu.be/${VIDEO_ID}`,
                    isPublished: true,
                }
            );
            expectStatus(
                publicResponse,
                201,
                "admin creates public recorded lecture"
            );

            const available = await request(
                "GET",
                "/lectures/public?status=Available&lectureType=Recorded&limit=50"
            );
            expectStatus(
                available,
                200,
                "available recorded public lectures"
            );
            assert.ok(
                available.body.data.some(
                    (lecture) =>
                        lecture._id === publicResponse.body.data._id
                )
            );
            assert.ok(
                available.body.data.every(
                    (lecture) =>
                        lecture.lectureType === "Recorded" &&
                        lecture.status === "Available"
                )
            );

            const liveOnly = await request(
                "GET",
                "/lectures/public?lectureType=Live&limit=50"
            );
            expectStatus(liveOnly, 200, "live public lectures");
            assert.ok(
                !liveOnly.body.data.some(
                    (lecture) =>
                        lecture._id === publicResponse.body.data._id
                )
            );

            sessions.recordedPrivateLectureId =
                privateResponse.body.data._id;
        }
    );

    await t.test(
        "lecture type validation and switching",
        async () => {
            const missingVideo = await createLecture(
                sessions.admin.token,
                {
                    title: "Recorded Without Video",
                    visibility: "Public",
                    lectureType: "Recorded",
                    isPublished: true,
                }
            );
            expectStatus(
                missingVideo,
                400,
                "recorded lecture requires YouTube URL"
            );

            const missingTimes = await createLecture(
                sessions.admin.token,
                {
                    title: "Live Without Schedule",
                    visibility: "Public",
                    lectureType: "Live",
                    youtubeUrl: VIDEO_ID,
                    isPublished: true,
                }
            );
            expectStatus(
                missingTimes,
                400,
                "live lecture requires schedule"
            );

            const created = await createLecture(
                sessions.admin.token,
                {
                    title: "Switchable Lecture",
                    visibility: "Public",
                    lectureType: "Recorded",
                    youtubeUrl: VIDEO_ID,
                    isPublished: true,
                }
            );
            expectStatus(
                created,
                201,
                "admin creates switchable recorded lecture"
            );
            assert.equal(created.body.data.status, "Available");

            const withoutTimes = await request(
                "PATCH",
                `/lectures/${created.body.data._id}`,
                {
                    token: sessions.admin.token,
                    body: { lectureType: "Live" },
                }
            );
            expectStatus(
                withoutTimes,
                400,
                "switching recorded lecture to live requires times"
            );

            const toLive = await request(
                "PATCH",
                `/lectures/${created.body.data._id}`,
                {
                    token: sessions.admin.token,
                    body: {
                        lectureType: "Live",
                        ...schedule(38),
                    },
                }
            );
            expectStatus(
                toLive,
                200,
                "recorded lecture switches to live"
            );
            assert.equal(toLive.body.data.lectureType, "Live");
            assert.equal(toLive.body.data.status, "Scheduled");
            assert.ok(toLive.body.data.startAt);

            const toRecorded = await request(
                "PATCH",
                `/lectures/${created.body.data._id}`,
                {
                    token: sessions.admin.token,
                    body: { lectureType: "Recorded" },
                }
            );
            expectStatus(
                toRecorded,
                200,
                "live lecture switches to recorded"
            );
            assert.equal(
                toRecorded.body.data.lectureType,
                "Recorded"
            );
            assert.equal(toRecorded.body.data.status, "Available");
            assert.equal(toRecorded.body.data.startAt, null);
            assert.equal(toRecorded.body.data.endAt, null);
        }
    );

    await t.test(
        "private publication notifies only the eligible class",
        async () => {
            const response = await createLecture(
                sessions.admin.token,
                {
                    title: "Class A Private Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectA._id,
                    youtubeUrl: `https://www.youtube.com/live/${VIDEO_ID}`,
                    ...schedule(26),
                    isPublished: true,
                }
            );

            expectStatus(response, 201, "admin creates class private lecture");
            assert.equal(response.body.data.status, "Scheduled");

            const notifications =
                await models.Notification.find({
                    referenceId: response.body.data._id,
                    type: "lecture",
                });
            assert.equal(notifications.length, 1);
            assert.equal(
                notifications[0].recipient.toString(),
                fixture.studentAUser._id.toString()
            );

            const listA = await request(
                "GET",
                "/lectures/student?limit=50",
                { token: sessions.studentA.token }
            );
            expectStatus(listA, 200, "class A student lecture list");
            assert.ok(
                listA.body.data.some(
                    (lecture) =>
                        lecture._id === response.body.data._id
                )
            );

            const listB = await request(
                "GET",
                "/lectures/student?limit=50",
                { token: sessions.studentB.token }
            );
            expectStatus(listB, 200, "class B student lecture list");
            assert.ok(
                !listB.body.data.some(
                    (lecture) =>
                        lecture._id === response.body.data._id
                )
            );

            const detailA = await request(
                "GET",
                `/lectures/student/${response.body.data._id}`,
                { token: sessions.studentA.token }
            );
            expectStatus(detailA, 200, "class A can view private lecture");

            const detailB = await request(
                "GET",
                `/lectures/student/${response.body.data._id}`,
                { token: sessions.studentB.token }
            );
            expectStatus(detailB, 403, "class B cannot view class A lecture");

            sessions.privateLectureId = response.body.data._id;
        }
    );

    await t.test(
        "suspended students receive public lectures only",
        async () => {
            const list = await request(
                "GET",
                "/lectures/student?limit=50",
                { token: sessions.suspendedStudent.token }
            );
            expectStatus(list, 200, "suspended student lecture list");
            assert.ok(
                list.body.data.some(
                    (lecture) =>
                        lecture._id === sessions.publicLectureId
                )
            );
            assert.ok(
                !list.body.data.some(
                    (lecture) =>
                        lecture._id === sessions.privateLectureId
                )
            );

            const detail = await request(
                "GET",
                `/lectures/student/${sessions.privateLectureId}`,
                { token: sessions.suspendedStudent.token }
            );
            expectStatus(detail, 403, "suspended student denied private lecture");
        }
    );

    await t.test(
        "teacher management is limited to assigned scopes",
        async () => {
            const allowed = await createLecture(
                sessions.teacher.token,
                {
                    title: "Teacher Class Subject Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectA._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(28),
                    isPublished: true,
                }
            );
            expectStatus(allowed, 201, "teacher creates assigned lecture");

            const publicDenied = await createLecture(
                sessions.teacher.token,
                {
                    title: "Teacher Public Lecture",
                    visibility: "Public",
                    youtubeUrl: VIDEO_ID,
                    ...schedule(30),
                }
            );
            expectStatus(publicDenied, 403, "teacher cannot create public lecture");

            const unassignedDenied = await createLecture(
                sessions.teacher.token,
                {
                    title: "Unassigned Class B Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectB._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(30),
                }
            );
            expectStatus(
                unassignedDenied,
                403,
                "teacher cannot create unassigned class lecture"
            );

            const classWide = await createLecture(
                sessions.teacher.token,
                {
                    title: "Class Teacher Class Wide Lecture",
                    visibility: "Private",
                    academicClass: fixture.classA._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(31),
                    isPublished: true,
                }
            );
            expectStatus(
                classWide,
                201,
                "class teacher creates class-wide lecture"
            );

            const nonSupervisorClassWide = await createLecture(
                sessions.otherTeacher.token,
                {
                    title: "Non Supervisor Class Wide Lecture",
                    visibility: "Private",
                    academicClass: fixture.classA._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(31),
                }
            );
            expectStatus(
                nonSupervisorClassWide,
                403,
                "non class teacher cannot create class-wide lecture"
            );

            const otherAssignedSubject = await createLecture(
                sessions.otherTeacher.token,
                {
                    title: "Other Teacher Subject Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectC._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(33),
                }
            );
            expectStatus(
                otherAssignedSubject,
                201,
                "assigned teacher creates subject lecture"
            );

            const classSubjectWriteDenied = await createLecture(
                sessions.teacher.token,
                {
                    title: "Class Teacher Unassigned Subject Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectC._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(33),
                }
            );
            expectStatus(
                classSubjectWriteDenied,
                403,
                "class teacher cannot write unassigned class subject"
            );

            const adminUnassigned = await createLecture(
                sessions.admin.token,
                {
                    title: "Admin Unassigned Subject Lecture",
                    visibility: "Private",
                    classSubject: fixture.classSubjectC._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(34),
                    isPublished: true,
                }
            );
            expectStatus(
                adminUnassigned,
                201,
                "admin creates unassigned subject lecture"
            );

            const manage = await request(
                "GET",
                "/lectures/manage?limit=50",
                { token: sessions.teacher.token }
            );
            expectStatus(manage, 200, "teacher management list");
            assert.ok(
                manage.body.data.every(
                    (lecture) => lecture.visibility === "Private"
                )
            );
            assert.ok(
                manage.body.data.some(
                    (lecture) => lecture._id === allowed.body.data._id
                )
            );
            assert.ok(
                manage.body.data.some(
                    (lecture) =>
                        lecture._id === adminUnassigned.body.data._id
                ),
                "class teacher can read unassigned subject lecture"
            );

            const updateOtherSubject = await request(
                "PATCH",
                `/lectures/${adminUnassigned.body.data._id}`,
                {
                    token: sessions.teacher.token,
                    body: {
                        title: "Class Teacher Should Not Edit",
                    },
                }
            );
            expectStatus(
                updateOtherSubject,
                403,
                "class teacher cannot update unassigned subject lecture"
            );

            const cancelOtherSubject = await request(
                "POST",
                `/lectures/${adminUnassigned.body.data._id}/cancel`,
                { token: sessions.teacher.token }
            );
            expectStatus(
                cancelOtherSubject,
                403,
                "class teacher cannot cancel unassigned subject lecture"
            );

            const options = await request(
                "GET",
                "/lectures/options",
                { token: sessions.teacher.token }
            );
            expectStatus(options, 200, "teacher lecture options");
            assert.equal(options.body.data.classSubjects.length, 1);
            assert.equal(
                options.body.data.classSubjects[0]._id,
                fixture.classSubjectA._id.toString()
            );
            assert.equal(options.body.data.classes.length, 1);
            assert.equal(
                options.body.data.classes[0]._id,
                fixture.classA._id.toString()
            );
            assert.equal(
                options.body.data.classes[0].isClassTeacher,
                true
            );

            const otherOptions = await request(
                "GET",
                "/lectures/options",
                { token: sessions.otherTeacher.token }
            );
            expectStatus(
                otherOptions,
                200,
                "other teacher lecture options"
            );
            assert.ok(
                otherOptions.body.data.classes.every(
                    (item) => item.isClassTeacher === false
                )
            );

            const cancel = await request(
                "POST",
                `/lectures/${allowed.body.data._id}/cancel`,
                { token: sessions.teacher.token }
            );
            expectStatus(cancel, 200, "teacher cancels own lecture");

            const afterCancel = await request(
                "GET",
                `/lectures/student/${allowed.body.data._id}`,
                { token: sessions.studentA.token }
            );
            expectStatus(
                afterCancel,
                404,
                "cancelled lecture hidden from students"
            );
        }
    );

    await t.test(
        "cancelled public lectures disappear from the public site",
        async () => {
            const cancel = await request(
                "POST",
                `/lectures/${sessions.publicLectureId}/cancel`,
                { token: sessions.admin.token }
            );
            expectStatus(cancel, 200, "admin cancels public lecture");

            const list = await request(
                "GET",
                "/lectures/public?limit=50"
            );
            expectStatus(list, 200, "public list after cancellation");
            assert.ok(
                !list.body.data.some(
                    (lecture) =>
                        lecture._id === sessions.publicLectureId
                )
            );

            const detail = await request(
                "GET",
                `/lectures/public/${sessions.publicLectureId}`
            );
            expectStatus(detail, 404, "cancelled public detail");
        }
    );

    await t.test(
        "ended lectures expose recordings and status filters",
        async () => {
            const response = await createLecture(
                sessions.admin.token,
                {
                    title: "Recorded Public Lecture",
                    visibility: "Public",
                    youtubeUrl: VIDEO_ID,
                    recordingUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
                    startAt: new Date(
                        Date.now() - 3 * 3600000
                    ).toISOString(),
                    endAt: new Date(
                        Date.now() - 2 * 3600000
                    ).toISOString(),
                    isPublished: true,
                }
            );

            expectStatus(response, 201, "admin creates ended lecture");
            assert.equal(response.body.data.status, "Ended");
            assert.ok(response.body.data.recordingEmbedUrl);

            const detail = await request(
                "GET",
                `/lectures/public/${response.body.data._id}`
            );
            expectStatus(detail, 200, "ended public detail");
            assert.equal(detail.body.data.status, "Ended");
            assert.ok(detail.body.data.recordingEmbedUrl);

            const ended = await request(
                "GET",
                "/lectures/public?status=Ended&limit=50"
            );
            expectStatus(ended, 200, "ended public list");
            assert.ok(
                ended.body.data.every(
                    (lecture) => lecture.status === "Ended"
                )
            );
            assert.ok(
                ended.body.data.some(
                    (lecture) =>
                        lecture._id === response.body.data._id
                )
            );
        }
    );

    await t.test(
        "unpublished private lectures stay hidden until published",
        async () => {
            const response = await createLecture(
                sessions.admin.token,
                {
                    title: "Draft Private Lecture",
                    visibility: "Private",
                    academicClass: fixture.classA._id,
                    youtubeUrl: VIDEO_ID,
                    ...schedule(32),
                    isPublished: false,
                }
            );

            expectStatus(response, 201, "admin creates draft");

            const hiddenDetail = await request(
                "GET",
                `/lectures/student/${response.body.data._id}`,
                { token: sessions.studentA.token }
            );
            expectStatus(hiddenDetail, 404, "draft hidden from student");

            const publish = await request(
                "POST",
                `/lectures/${response.body.data._id}/publish`,
                { token: sessions.admin.token }
            );
            expectStatus(publish, 200, "admin publishes draft");
            assert.equal(publish.body.data.isPublished, true);

            const notifications =
                await models.Notification.countDocuments({
                    referenceId: response.body.data._id,
                    type: "lecture",
                });
            assert.equal(notifications, 1);

            const visible = await request(
                "GET",
                `/lectures/student/${response.body.data._id}`,
                { token: sessions.studentA.token }
            );
            expectStatus(visible, 200, "published draft visible to student");
        }
    );

    await t.test(
        "invalid video URLs and unauthorized roles are rejected",
        async () => {
            const invalid = await createLecture(
                sessions.admin.token,
                {
                    title: "Invalid TikTok Lecture",
                    visibility: "Public",
                    youtubeUrl: "https://www.tiktok.com/@school/live",
                    ...schedule(40),
                }
            );
            expectStatus(invalid, 400, "non-YouTube URL rejected");

            const studentCreate = await createLecture(
                sessions.studentA.token,
                {
                    title: "Student Lecture",
                    visibility: "Private",
                    youtubeUrl: VIDEO_ID,
                    ...schedule(40),
                }
            );
            expectStatus(studentCreate, 403, "student cannot create lectures");

            const studentManage = await request(
                "GET",
                "/lectures/manage",
                { token: sessions.studentA.token }
            );
            expectStatus(studentManage, 403, "student cannot manage lectures");
        }
    );
});
