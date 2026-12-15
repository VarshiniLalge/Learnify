
const multer = require("multer");

// Store uploaded files temporarily in memory
const storage = multer.memoryStorage();

// Allow supported document, image and audio formats
const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        // Documents
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",

        // Images
        "image/jpeg",
        "image/png",
        "image/webp",

        // Audio
        "audio/mpeg",
        "audio/mp4",
        "audio/x-m4a",
        "audio/wav",
        "audio/x-wav",
        "audio/webm"
    ];

    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(
            new Error(
                "Unsupported file. Upload PDF, DOCX, TXT, JPG, PNG, WebP, MP3, M4A, WAV or WebM."
            )
        );
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 50 * 1024 * 1024 // Maximum 50 MB
    }
});

module.exports = upload;
