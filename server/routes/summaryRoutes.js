
const express = require("express");

const {
    generateSummary,
    processVoice,
} = require("../controllers/summaryController");

const upload = require("../middleware/uploadMiddleware");

const router = express.Router();

// Generate summary from pasted text or uploaded file
router.post(
    "/generate",
    upload.single("file"),
    generateSummary
);
router.post(
    "/voice",
    upload.single("audio"),
    processVoice
);
module.exports = router;
