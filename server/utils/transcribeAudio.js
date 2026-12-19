const Groq = require("groq-sdk");
const { toFile } = require("groq-sdk");

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

const transcribeAudio = async (file) => {
    const MAX_AUDIO_SIZE = 25 * 1024 * 1024;

    if (file.size > MAX_AUDIO_SIZE) {
        throw new Error(
            "Audio file exceeds 25 MB. Please upload a smaller audio file."
        );
    }

    const audioFile = await toFile(
        file.buffer,
        file.originalname,
        {
            type: file.mimetype,
        }
    );

    const transcription = await groq.audio.transcriptions.create({
        file: audioFile,
        model: "whisper-large-v3",
        response_format: "json",
        temperature: 0,
    });

    return transcription.text;
};

module.exports = transcribeAudio;