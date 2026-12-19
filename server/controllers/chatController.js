
const mongoose = require("mongoose");
const Chat = require("../models/Chat");
const transcribeAudio = require("../utils/transcribeAudio");


// =====================================
// SEND CHAT MESSAGE USING GROK
// =====================================
const sendMessage = async (req, res) => {
    
    try {
        console.log("REQUEST BODY:", req.body);

        const { userId, message, conversationId } = req.body;

        // Validate input
        if (!userId || !message || !message.trim()) {
            return res.status(400).json({
                message: "User ID and message are required",
            });
        }

        // Validate MongoDB user ID
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                message: "Invalid user ID",
            });
        }

        // Check Grok API key
        const apiKey = process.env.GROQ_API_KEY;

        if (!apiKey) {
            console.error("GROQ_API_KEY is missing!");

            return res.status(500).json({
                message: "GroQ API key is missing. Please configure GROQ_API_KEY in Render.",
            });
        }

       
           
        
const currentConversationId =
    conversationId || `conversation_${Date.now()}`;

let classification;

try {
    classification = await classifyMessage(message, apiKey);

} catch (error) {
    console.error("NLP Classification Failed:", error.message);

    classification = {
        domain: "academic",
        topic: "General student query",
        intent: "other",
    };
}

console.log("NLP Classification:", classification);




// Redirect unrelated questions
if(classification.domain === "unrelated") {
    const reply =
        "I'm your AI Student Assistant. I can help with academic subjects, " +
        "programming, technology, career guidance and placement preparation. " +
        "Please ask me something related to these topics!";

    const chat = new Chat({
        userId,
        conversationId: currentConversationId,
        userMessage: message,
        aiResponse: reply,
    });

    await chat.save();

    return res.status(201).json({
        message: "Chat processed successfully",
        conversationId: currentConversationId,
        reply,
        chat: {
            id: chat._id,
            userMessage: chat.userMessage,
            aiResponse: chat.aiResponse,
            createdAt: chat.createdAt,
        },
    });
}

        // Generate response using Grok
        const response = await fetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    model:  "openai/gpt-oss-120b",
                    messages: [
                        {
                            role: "system",
                           content:
                          "You are Learnify, an intelligent AI Student Assistant. " +

                          "Help students with academic subjects, programming, mathematics, " +
                         "science, technology, career guidance and placement preparation. " +

                           "IMPORTANT RESPONSE FORMATTING RULES: " +

    "1. Always organize answers using clear headings and subheadings. " +
    "2. Use bullet points for explanations and lists. " +
    "3. Use numbered steps when explaining a process. " +
    "4. Highlight important keywords using **bold**. " +
    "5. Keep paragraphs short and easy to read. " +
    "6. For programming questions, use properly formatted code blocks. " +
    "7. For comparisons, use tables whenever appropriate. " +
    "8. For definitions, provide a clear definition followed by an example. " +
    "9. For long topics, organize the answer into Introduction, " +
    "Explanation, Example and Conclusion where appropriate. " +
    "10. Avoid unnecessary repetition and huge paragraphs. " +

    "Use simple language for beginners while supporting advanced topics. " +
    "Be friendly, accurate and educational. " +

    `The NLP system identified the domain as ${classification.domain}, ` +
    `the topic as ${classification.topic}, ` +
    `and the intent as ${classification.intent}.`,
                               
                        },
                        {
                            role: "user",
                            content: message,
                        },
                    ],
                }),
            }
        );

        const data = await response.json();

        if (!response.ok) {
            console.error("Grok API Error:", data);

            throw new Error(
                data.error?.message || "Grok API request failed"
            );
        }

        const aiResponse =
            data.choices?.[0]?.message?.content;

        if (!aiResponse) {
            throw new Error("Grok returned an empty response");
        }

        // Save conversation in MongoDB
        const chat = new Chat({
            userId,
            conversationId: currentConversationId,
            userMessage: message,
            aiResponse,
        });

        await chat.save();

        return res.status(201).json({
            message: "Chat processed successfully",
            conversationId: currentConversationId,
            reply: aiResponse,
            chat: {
                id: chat._id,
                userMessage: chat.userMessage,
                aiResponse: chat.aiResponse,
                createdAt: chat.createdAt,
            },
        });

    } catch (error) {
        console.error("Grok Chat Error:", error);

        return res.status(500).json({
            message: "Failed to process chat",
            error: error.message,
        });
    }
};


// =====================================
// GET CHAT HISTORY
// =====================================
const getChatHistory = async (req, res) => {
    try {
        const { conversationId } = req.params;

        const chats = await Chat.find({
            conversationId,
        }).sort({
            createdAt: 1,
        });

        return res.status(200).json({
            message: "Chat history fetched successfully",
            chats,
        });

    } catch (error) {
        console.error("Chat history error:", error);

        return res.status(500).json({
            message: "Failed to get chat history",
            error: error.message,
        });
    }
};


// =====================================
// DELETE CHAT HISTORY
// =====================================
const deleteChatHistory = async (req, res) => {
    try {
        const { conversationId } = req.params;

        const result = await Chat.deleteMany({
            conversationId,
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({
                message: "Conversation not found",
            });
        }

        return res.status(200).json({
            message: "Conversation deleted successfully",
            deletedCount: result.deletedCount,
        });

    } catch (error) {
        console.error("Delete conversation error:", error);

        return res.status(500).json({
            message: "Failed to delete conversation",
            error: error.message,
        });
    }
};


// =====================================
// GET USER CONVERSATIONS
// =====================================
const getUserConversations = async (req, res) => {
    try {
        const { userId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                message: "Invalid user ID",
            });
        }

        const conversations = await Chat.aggregate([
            {
                $match: {
                    userId: new mongoose.Types.ObjectId(userId),
                },
            },
            {
                $sort: {
                    createdAt: -1,
                },
            },
            {
                $group: {
                    _id: "$conversationId",
                    lastMessage: {
                        $first: "$userMessage",
                    },
                    updatedAt: {
                        $first: "$createdAt",
                    },
                },
            },
            {
                $sort: {
                    updatedAt: -1,
                },
            },
        ]);

        return res.status(200).json({
            conversations,
        });

    } catch (error) {
        console.error("Conversation list error:", error);

        return res.status(500).json({
            message: "Failed to get conversations",
            error: error.message,
        });
    }
};
// =====================================
// PROCESS VOICE INPUT FOR CHAT
// =====================================

// =====================================
// PROCESS VOICE INPUT FOR CHAT
// =====================================

const processVoice = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "No audio file uploaded.",
            });
        }

        const transcript = await transcribeAudio(req.file);

        if (!transcript || !transcript.trim()) {
            return res.status(400).json({
                success: false,
                message: "No speech detected.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Audio transcribed successfully.",
            transcript,
        });

    } catch (error) {
        console.error("CHAT VOICE ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Voice transcription failed.",
            error: error.message,
        });
    }
};


// =====================================
// EXPORT CONTROLLERS
// =====================================
module.exports = {
    sendMessage,
    getChatHistory,
    deleteChatHistory,
    getUserConversations,
    processVoice,
};
