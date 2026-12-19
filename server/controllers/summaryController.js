
const Groq = require("groq-sdk");
const { toFile } = require("groq-sdk");
const mammoth = require("mammoth");
const { PDFParse } = require("pdf-parse");

// ============================================
// 1. INITIALIZE GROQ
// ============================================

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const TEXT_MODEL =
  process.env.GROQ_TEXT_MODEL || "llama-3.3-70b-versatile";

const VISION_MODEL =
  process.env.GROQ_VISION_MODEL ||
  "meta-llama/llama-4-scout-17b-16e-instruct";

const AUDIO_MODEL = "whisper-large-v3-turbo";

// ============================================
// 2. CREATE SUMMARY PROMPT
// ============================================

const createPrompt = (content, length = "medium") => {
  const instructions = {
    short: "Create a short summary in 5-7 bullet points.",
    medium:
      "Create a clear summary with headings, subheadings and bullet points.",
    detailed:
      "Create detailed study notes with headings, definitions, examples and important concepts.",
  };

  return `
You are an intelligent AI academic study assistant.

Analyze the following study material.

SUMMARY STYLE:
${instructions[length] || instructions.medium}

Your response must include:

1. Main topic
2. Introduction
3. Important concepts
4. Key definitions
5. Important points
6. Examples wherever available
7. Important keywords

Use simple English suitable for college students.

Do not invent information.
Do not remove important concepts.

STUDY MATERIAL:

${content}
`;
};

// ============================================
// 3. GENERATE TEXT SUMMARY
// ============================================

const generateTextSummary = async (content, length) => {
  const response = await groq.chat.completions.create({
    model: TEXT_MODEL,

    messages: [
      {
        role: "system",
        content:
          "You are an expert AI academic study assistant.",
      },
      {
        role: "user",
        content: createPrompt(content, length),
      },
    ],

    temperature: 0.3,
  });

  return response.choices[0].message.content;
};

// ============================================
// 4. HANDLE LONG DOCUMENTS
// ============================================

const summarizeLongText = async (content, length) => {
  const chunkSize = 10000;

  if (content.length <= chunkSize) {
    return await generateTextSummary(content, length);
  }

  const chunks = [];

  for (let i = 0; i < content.length; i += chunkSize) {
    chunks.push(content.substring(i, i + chunkSize));
  }

  const partialSummaries = [];

  for (const chunk of chunks) {
    const summary = await generateTextSummary(
      chunk,
      "medium"
    );

    partialSummaries.push(summary);
  }

  const combinedContent = partialSummaries.join("\n\n");

  return await generateTextSummary(
    combinedContent,
    length
  );
};

// ============================================
// 5. EXTRACT PDF TEXT
// ============================================

const extractPDFText = async (buffer) => {
    const parser = new PDFParse({
        data: buffer
    });

    try {
        const result = await parser.getText();
        return result.text;
    } finally {
        await parser.destroy();
    }
};

// ============================================
// 6. EXTRACT DOCX TEXT
// ============================================

const extractDOCXText = async (buffer) => {
  const result = await mammoth.extractRawText({
    buffer,
  });

  return result.value;
};

// ============================================
// 7. SUMMARIZE IMAGE
// ============================================

const summarizeImage = async (file, length) => {
  const base64Image = file.buffer.toString("base64");

  const imageUrl = `data:${file.mimetype};base64,${base64Image}`;

  const prompt = `
You are an AI academic study assistant.

Read and understand this uploaded image.

The image may contain:
- Handwritten student notes
- Printed textbook pages
- Classroom notes
- Educational diagrams

Extract the educational content carefully.

${createPrompt(
  "Read the uploaded image and understand its educational content.",
  length
)}

Important:
- Preserve important definitions.
- Explain difficult concepts simply.
- Do not guess unclear handwriting.
- Mention if some text is unreadable.
`;

  const response = await groq.chat.completions.create({
    model: VISION_MODEL,

    messages: [
      {
        role: "user",

        content: [
          {
            type: "text",
            text: prompt,
          },
          {
            type: "image_url",
            image_url: {
              url: imageUrl,
            },
          },
        ],
      },
    ],

    temperature: 0.3,
  });

  return response.choices[0].message.content;
};

// ============================================
// 8. TRANSCRIBE AUDIO INTO TEXT
// ============================================

const transcribeAudio = async (file) => {
  // Maximum audio size: 25 MB
  const MAX_AUDIO_SIZE = 25 * 1024 * 1024;

  if (file.size > MAX_AUDIO_SIZE) {
    throw new Error(
      "Audio file exceeds 25 MB. Please upload a smaller audio file."
    );
  }

  // Convert uploaded audio buffer into a file
  const audioFile = await toFile(
    file.buffer,
    file.originalname,
    {
      type: file.mimetype,
    }
  );

  // Convert speech into text using Groq Whisper
  const transcription = await groq.audio.transcriptions.create({
    file: audioFile,
    model: "whisper-large-v3",
    language: "kn",
    prompt: "ಈ ಆಡಿಯೋ ಕನ್ನಡ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಲಾಗಿದೆ. ಮಾತುಗಳನ್ನು ಕನ್ನಡ ಲಿಪಿಯಲ್ಲಿ ನಿಖರವಾಗಿ ಬರೆಯಿರಿ. ಇಂಗ್ಲಿಷ್‌ಗೆ ಅನುವಾದಿಸಬೇಡಿ.",
    response_format: "json",
    temperature: 0,
});

return transcription.text;

};

// ============================================
// 9. MAIN SUMMARY CONTROLLER
// ============================================

const generateSummary = async (req, res) => {
  try {
    // Check API key
    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({
        success: false,
        message: "Groq API key is missing.",
      });
    }

    const {
      text,
      summaryLength = "medium",
    } = req.body || {};

    // Validate summary length
    const allowedLengths = ["short", "medium", "detailed"];

    const selectedLength = allowedLengths.includes(summaryLength)
      ? summaryLength
      : "medium";

    let summary = "";
    let transcript = null;
    let sourceName = "Pasted text";
    let contentType = "text";

    // ========================================
    // FILE UPLOAD PROCESSING
    // ========================================

    if (req.file) {
      const file = req.file;

      const mimeType = file.mimetype
        .split(";")[0]
        .toLowerCase();

      sourceName = file.originalname;
      contentType = mimeType;

      // --------------------------------------
      // IMAGE PROCESSING
      // --------------------------------------

      if (mimeType.startsWith("image/")) {
        const allowedImages = [
          "image/jpeg",
          "image/png",
          "image/webp",
        ];

        if (!allowedImages.includes(mimeType)) {
          return res.status(400).json({
            success: false,
            message: "Unsupported image format.",
          });
        }

        summary = await summarizeImage(
          file,
          selectedLength
        );
      }

      // --------------------------------------
      // PDF PROCESSING
      // --------------------------------------

      else if (
        mimeType === "application/pdf" ||
        file.originalname.toLowerCase().endsWith(".pdf")
      ) {
        const extractedText = await extractPDFText(
          file.buffer
        );

        if (!extractedText || !extractedText.trim()) {
          return res.status(400).json({
            success: false,
            message:
              "No readable text found. This PDF may contain scanned pages.",
          });
        }

        summary = await summarizeLongText(
          extractedText,
          selectedLength
        );
      }

      // --------------------------------------
      // DOCX PROCESSING
      // --------------------------------------

      else if (
        mimeType ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        file.originalname.toLowerCase().endsWith(".docx")
      ) {
        const extractedText = await extractDOCXText(
          file.buffer
        );

        if (!extractedText || !extractedText.trim()) {
          return res.status(400).json({
            success: false,
            message: "No readable text found in this DOCX file.",
          });
        }

        summary = await summarizeLongText(
          extractedText,
          selectedLength
        );
      }

      // --------------------------------------
      // TXT PROCESSING
      // --------------------------------------

      else if (
        mimeType === "text/plain" ||
        file.originalname.toLowerCase().endsWith(".txt")
      ) {
        const extractedText = file.buffer.toString("utf-8");

        if (!extractedText.trim()) {
          return res.status(400).json({
            success: false,
            message: "The uploaded TXT file is empty.",
          });
        }

        summary = await summarizeLongText(
          extractedText,
          selectedLength
        );
      }

      // --------------------------------------
      // AUDIO PROCESSING
      // --------------------------------------

      else if (
        mimeType.startsWith("audio/") ||
        /\.(mp3|wav|m4a|mp4|webm)$/i.test(file.originalname)
      ) {
        // Convert speech into text
        transcript = await transcribeAudio(file);

        if (!transcript || !transcript.trim()) {
          return res.status(400).json({
            success: false,
            message: "No speech detected in the uploaded audio.",
          });
        }

        // Generate summary from transcript
        summary = await summarizeLongText(
          transcript,
          selectedLength
        );
      }

      // --------------------------------------
      // UNSUPPORTED FILE
      // --------------------------------------

      else {
        return res.status(400).json({
          success: false,
          message:
            "Unsupported file. Upload PDF, DOCX, TXT, JPG, PNG, WebP or audio.",
        });
      }
    }

    // ========================================
    // PASTED TEXT PROCESSING
    // ========================================

    else if (text && text.trim()) {
      summary = await summarizeLongText(
        text.trim(),
        selectedLength
      );
    }

    // ========================================
    // NO INPUT
    // ========================================

    else {
      return res.status(400).json({
        success: false,
        message: "Please paste text or upload a file.",
      });
    }

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Summary generated successfully.",
      summary,
      transcript,
      sourceName,
      contentType,
    });

  } catch (error) {
    console.error(
      "GENERATE SUMMARY ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to generate summary.",
      error: error.message,
    });
  }
};
// Process voice recording
const processVoice = async (req, res) => {
    try {
        // Check whether audio was uploaded
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload an audio file."
            });
        }

        // Convert audio into text using Whisper
        const transcript = await transcribeAudio(req.file);

        // Check whether transcription is empty
        if (!transcript || !transcript.trim()) {
            return res.status(400).json({
                success: false,
                message: "No speech detected."
            });
        }

        // If the request is for chat, return transcript
        if (req.body.mode === "chat") {
            return res.status(200).json({
                success: true,
                message: "Audio transcribed successfully.",
                transcript
            });
        }

        // If the request is for summary, generate summary
        const summaryLength = req.body.summaryLength || "medium";

        const summary = await summarizeLongText(
            transcript,
            summaryLength
        );

        return res.status(200).json({
            success: true,
            message: "Audio summarized successfully.",
            transcript,
            summary
        });

    } catch (error) {
        console.error("VOICE PROCESSING ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process audio.",
            error: error.message
        });
    }
};
// ============================================
// 10. EXPORT CONTROLLER
// ============================================

module.exports = {
  generateSummary,
  processVoice
};
