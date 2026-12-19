import React, { useState, useEffect, useRef } from "react";
import {
    sendChatMessage,
    getUserConversations,
    getChatHistory,
    deleteChatHistory,
    transcribeChatAudio
} from "../services/chatService";
import "../styles/Chat.css";


function Chat(){
    const[message,setMessage] = useState("");
    const[messages,setMessages] = useState([]);
    const[loading,setLoading] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [voiceLoading, setVoiceLoading] = useState(false);

    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);

    const [conversationId,setConversationId] = useState(
    `conversation_${Date.now()}`
    
);

const storedUser= localStorage.getItem("userId");
const userId = storedUser
    ? JSON.parse(storedUser).id
    : null;

console.log("USER ID:", userId);
console.log("Token:", localStorage.getItem("token"));

const [conversations, setConversations] = useState([]);

useEffect(() => {
    const loadConversations = async () => {
        try {
            const data = await getUserConversations(userId);

            console.log("CONVERSATIONS:", data);

            setConversations(data.conversations || []);
        } catch (error) {
            console.error("Failed to load conversations:", error);
        }
    };

    if (userId) {
        loadConversations();
    }
}, [userId]);




    const handleSendMessage=async ()=>{
        if(!message.trim()) return;

        const userMessage=message;
        setMessages((prev)=>[
            ...prev,
            {
                sender:"user",
                text:userMessage,
            },
    ]);
    
    setMessage("");
    setLoading(true);
    try{
        const data=await sendChatMessage(
            userId,
            userMessage,
            conversationId
        );
        console.log("CHAT API RESPONSE:", data);
console.log("AI REPLY:", data.reply);

        setMessages((prev)=>[
            ...prev,
            {
                sender:"ai",
                text:data.reply,
            },

        ]);
        // Refresh Recent Chats after saving the message
const conversationData = await getUserConversations(userId);

setConversations(
    conversationData.conversations || []
);
    }
    catch(error){
        console.error("Chat error:",error);
            console.error("Backend response:", error.response?.data);

        setMessages((prev)=>[
            ...prev,
            {
                sender:"ai",
                text:"Sorry...something went wrong Please try again",

            },

        ]);
    }finally{
        setLoading(false);
    }
    
};

const startVoiceRecording = async () => {
    try {
        if (!navigator.mediaDevices?.getUserMedia) {
            alert("Microphone recording is not supported in this browser.");
            return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        audioChunksRef.current = [];

        const options = MediaRecorder.isTypeSupported("audio/webm")
            ? { mimeType: "audio/webm" }
            : {};

        const recorder = new MediaRecorder(stream, options);

        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                audioChunksRef.current.push(event.data);
            }
        };

        recorder.onstop = async () => {
            const audioBlob = new Blob(audioChunksRef.current, {
                type: recorder.mimeType || "audio/webm"
            });

            stream.getTracks().forEach(track => track.stop());

            if (audioBlob.size === 0) {
                alert("No audio was recorded. Please try again.");
                return;
            }

            try {
                setVoiceLoading(true);
                setLoading(true);

                // Send audio to backend for transcription
                const voiceData = await transcribeChatAudio(audioBlob);

                const transcript = voiceData.transcript?.trim();

                if (!transcript) {
                    throw new Error("No speech detected. Please try again.");
                }

                console.log("VOICE TRANSCRIPT:", transcript);

                // Display the recognized speech as a user message
                setMessages(prev => [
                    ...prev,
                    {
                        sender: "user",
                        text: transcript
                    }
                ]);

                // Send transcript to existing Chat API
                const chatData = await sendChatMessage(
                    userId,
                    transcript,
                    conversationId
                );

                setMessages(prev => [
                    ...prev,
                    {
                        sender: "ai",
                        text: chatData.reply
                    }
                ]);

                // Refresh recent conversations
                const conversationData = await getUserConversations(userId);

                setConversations(
                    conversationData.conversations || []
                );

            } catch (error) {
                console.error("Voice chat error:", error);
                console.error("Backend response:", error.response?.data);

                setMessages(prev => [
                    ...prev,
                    {
                        sender: "ai",
                        text: error.response?.data?.message ||
                            error.message ||
                            "Sorry, voice processing failed. Please try again."
                    }
                ]);
            } finally {
                setVoiceLoading(false);
                setLoading(false);
            }
        };

        recorder.start();
        setIsRecording(true);

    } catch (error) {
        console.error("Microphone error:", error);
        alert("Please allow microphone access to record your voice.");
    }
};


const stopVoiceRecording = () => {
    if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state === "recording"
    ) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
    }
};
const handleConversationClick = async (selectedConversationId) => {
    try {
        setLoading(true);

        console.log("1. CLICKED CHAT:", selectedConversationId);

        setConversationId(selectedConversationId);

        const data = await getChatHistory(selectedConversationId);

        console.log("2. HISTORY DATA:", data);
        console.log("3. CHATS:", data.chats);

        const formattedMessages = [];

        data.chats.forEach((chat) => {
            formattedMessages.push({
                sender: "user",
                text: chat.userMessage,
            });

            formattedMessages.push({
                sender: "ai",
                text: chat.aiResponse,
            });
        });

        console.log("4. FORMATTED MESSAGES:", formattedMessages);

        setMessages(formattedMessages);

    } catch (error) {
        console.error("5. HISTORY ERROR:", error);
        console.error("6. STATUS:", error.response?.status);
        console.error("7. BACKEND:", error.response?.data);
    } finally {
        setLoading(false);
    }
};
const handleDeleteConversation = async (conversationIdToDelete) => {
    try {
        const confirmed = window.confirm(
            "Delete this conversation?"
        );

        if (!confirmed) {
            return;
        }

        await deleteChatHistory(
            conversationIdToDelete
        );

        console.log(
            "Conversation deleted:",
            conversationIdToDelete
        );

        // Remove deleted conversation from sidebar
        setConversations((prev) =>
            prev.filter(
                (conversation) =>
                    conversation._id !==
                    conversationIdToDelete
            )
        );

        // If currently opened conversation was deleted
        if (conversationId === conversationIdToDelete) {
            setMessages([]);

            setConversationId(
                `conversation_${Date.now()}`
            );
        }

    } catch (error) {
        console.error(
            "Failed to delete conversation:",
            error
        );

        console.error(
            "Backend response:",
            error.response?.data
        );
    }
};
const handleKeyDown =(e)=>{
    if(e.key==="Enter" && !e.shiftKey){
        e.preventDefault();
        handleSendMessage();
    }
};
return (
    <div className="chat-page">

        {/* SIDEBAR */}
        <aside className="chat-sidebar">

            <div className="sidebar-header">
                <h2>AI Assistant</h2>

                <button
    className="new-chat-btn"
    onClick={() => {
        setConversationId(`conversation_${Date.now()}`);
        setMessages([]);
        setMessage("");
        setLoading(false);
    }}
>
    + New Chat
</button>
            </div>

            <div className="conversation-list">

                <h3>Recent Chats</h3>

                {conversations.length === 0 ? (
                    <p className="no-conversations">
                        No previous conversations
                    </p>
                ) : (
                    conversations.map((conversation) => (
                        <div
    key={conversation._id}
    className="conversation-item"
>
    <span
        className="conversation-text"
        onClick={() =>
            handleConversationClick(conversation._id)
        }
    >
        {conversation.lastMessage}
    </span>

    <button
        className="delete-chat-btn"
        onClick={(e) => {
            e.stopPropagation();
            handleDeleteConversation(
                conversation._id
            );
        }}
    >
        🗑
    </button>
</div>
        ))           
     )}

    </div>

        </aside>


        {/* MAIN CHAT */}
        <section className="chat-main">

            <header className="chat-header">
                <h2>AI Student Assistant</h2>
                <p>Your intelligent study companion</p>
            </header>

            <main className="chat-container">

                {messages.length === 0 && (
                    <div className="empty-chat">
                        <h1>👋 Hello!</h1>

                        <p>
                            Ask me anything about programming,
                            mathematics, college subjects or technology.
                        </p>
                    </div>
                )}

                {messages.map((msg, index) => (
                    <div
                        key={index}
                        className={`message ${
                            msg.sender === "user"
                                ? "user-message"
                                : "ai-message"
                        }`}
                    >
                        <div className="message-label">
                            {msg.sender === "user"
                                ? "You"
                                : "AI Assistant"}
                        </div>

                        <div className="message-text">
                            {msg.text}
                        </div>
                    </div>
                ))}

                {loading && (
                    <div className="message ai-message">
                        <div className="message-label">
                            AI Assistant
                        </div>

                        <div className="typing">
                            Thinking....
                        </div>
                    </div>
                )}

            </main>


        <div className="chat-input-area">

    <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask your question..."
        rows="1"
        disabled={loading}
    />

    <button
        className={`voice-btn ${isRecording ? "recording" : ""}`}
        onClick={
            isRecording
                ? stopVoiceRecording
                : startVoiceRecording
        }
        disabled={loading && !isRecording}
        title={isRecording ? "Stop recording" : "Start voice recording"}
    >
        {isRecording ? "⏹ Stop" : "🎤"}
    </button>

    <button
        onClick={handleSendMessage}
        disabled={loading || !message.trim()}
    >
        Send
    </button>

</div>

        </section>

    </div>
);
}

export default Chat;
 
