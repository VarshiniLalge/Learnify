import axios from "axios";
const  API_URL = "https://learnify-backend-x592.onrender.com/api/chat";
export const sendChatMessage = async(
    userId,
    message,
    conversationId
)=>{
    const token = localStorage.getItem("token");
    const response = await axios.post(
        API_URL,
        {
            userId,
            message,
            conversationId,
        },
        {
            headers:{
                Authorization:`Bearer ${token}`,
            },
        }
    );
    return response.data;
};

export const getChatHistory=async(conversationId)=>{
    const token=localStorage.getItem("token");
    const response=await axios.get(
        `${API_URL}/history/${conversationId}`,
        {
            headers:{
                Authorization:`Bearer ${token}`,
            },
        }
    );
    return response.data;
};

export const getUserConversations = async (userId) => {
    const token = localStorage.getItem("token");

    const response = await axios.get(
        `${API_URL}/conversations/${userId}`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );

    return response.data;
};

export const deleteChatHistory=async(conversationId)=>{
    const token=localStorage.getItem("token");
    const response=await axios.delete(
        `${API_URL}/history/${conversationId}`,
        {
            headers:{
                Authorization:`Bearer ${token}`,
            },
        }
    );
    return response.data;
};


export const transcribeChatAudio = async (audioBlob) => {
    const token = localStorage.getItem("token");

    const formData = new FormData();

    const audioFile = new File(
        [audioBlob],
        "recording.webm",
        { type: audioBlob.type || "audio/webm" }
    );

    formData.append("audio", audioFile);
    formData.append("mode", "chat");

    const response = await axios.post(
        "https://learnify-backend-x592.onrender.com/api/summary/voice",
        formData,
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );

    return response.data;
};
