import mongoose from "mongoose";

const lectureSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },

        description: {
            type: String,
            trim: true,
            default: "",
        },

        visibility: {
            type: String,
            enum: ["Public", "Private"],
            default: "Private",
            required: true,
            index: true,
        },

        lectureType: {
            type: String,
            enum: ["Live", "Recorded"],
            default: "Live",
            required: true,
            index: true,
        },

        academicClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AcademicClass",
            default: null,
            index: true,
        },

        classSubject: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ClassSubject",
            default: null,
            index: true,
        },

        presenter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        startAt: {
            type: Date,
            default: null,
            index: true,
        },

        endAt: {
            type: Date,
            default: null,
            index: true,
        },

        youtubeVideoId: {
            type: String,
            required: true,
            trim: true,
        },

        recordingVideoId: {
            type: String,
            trim: true,
            default: "",
        },

        isPublished: {
            type: Boolean,
            default: false,
            index: true,
        },

        publishedAt: {
            type: Date,
            default: null,
        },

        notifiedAt: {
            type: Date,
            default: null,
        },

        isCancelled: {
            type: Boolean,
            default: false,
            index: true,
        },

        cancelledAt: {
            type: Date,
            default: null,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

lectureSchema.index({
    visibility: 1,
    isPublished: 1,
    startAt: 1,
});

lectureSchema.index({
    academicClass: 1,
    startAt: 1,
});

lectureSchema.index({
    presenter: 1,
    startAt: -1,
});

const Lecture = mongoose.model("Lecture", lectureSchema);

export default Lecture;
