
const mongoose = require("mongoose");

const noteSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            index: true,
        },

        originalName: {
            type: String,
            required: true,
            trim: true,
        },

        fileType: {
            type: String,
            required: true,
            enum: ["pdf", "docx", "txt", "jpg", "jpeg", "png"],
        },

        mimeType: {
            type: String,
            required: true,
        },

        fileSize: {
            type: Number,
            required: true,
        },

        extractedText: {
            type: String,
            default: "",
        },

        status: {
            type: String,
            enum: ["uploaded", "processing", "processed", "failed"],
            default: "uploaded",
        },

        summary: {
            type: String,
            default: "",
        },

        processingError: {
            type: String,
            default: "",
        },
    },
    {
        timestamps: true,
    }
);

noteSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Note", noteSchema);
