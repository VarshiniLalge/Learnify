
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const ALLOWED_DOMAINS = [
    "academic",
    "technical",
    "career",
    "general",
    "unrelated",
];

const classifyMessage = async (message, apiKey) => {
    const response = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: "openai/gpt-oss-120b",
            temperature: 0,
            messages: [
                {
                    role: "system",
                    content: `
You are the message understanding system for Learnify,
an AI Student Assistant.

Analyze the meaning and purpose of the student's message.

SUPPORTED DOMAINS:

1. academic:
College subjects, mathematics, physics, chemistry,
biology, economics, research and general education.

2. technical:
Programming, Java, JavaScript, Python, C, C++,
data structures, algorithms, AI, ML, NLP, deep learning,
neural networks, transformers, RAG, databases, DBMS,
operating systems, computer networks, cybersecurity,
software engineering and computer science.

3. career:
Career guidance, resumes, jobs, internships,
placements, aptitude, technical interviews and HR interviews.

4. general:
Greetings, thanks, simple social interaction.

5. unrelated:
Requests that have no meaningful connection to education,
technology, academics or career development.

IMPORTANT RULES:

- Understand the meaning, not just keywords.
- Recognize advanced and unfamiliar technical terminology.
- A difficult academic or technical question is still supported.
- Do not classify a question as unrelated merely because
  it contains unfamiliar terminology.
- Short greetings such as Hi and Hello are general.
- If the message is ambiguous, choose the closest supported domain.
- Do not classify a follow-up question without considering
  its likely academic or technical context.

Return ONLY valid JSON:

{
  "domain": "technical",
  "topic": "Machine Learning",
  "intent": "explain"
}
`
                },
                {
                    role: "user",
                    content: message,
                },
            ],
        }),
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error?.message || "NLP classification failed"
        );
    }

    const result = data.choices?.[0]?.message?.content;

    if (!result) {
        throw new Error("Empty NLP response");
    }

    try {
        const cleaned = result
            .replace(/```json/gi, "")
            .replace(/```/g, "")
            .trim();

        // Extract JSON if extra text is returned
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");

        if (start === -1 || end === -1) {
            throw new Error("JSON not found in NLP response");
        }

        const classification = JSON.parse(
            cleaned.substring(start, end + 1)
        );

        if (!ALLOWED_DOMAINS.includes(classification.domain)) {
            throw new Error("Invalid classification domain");
        }

        return {
            domain: classification.domain,
            topic: String(classification.topic || "General"),
            intent: String(classification.intent || "other"),
        };

    } catch (error) {
        console.error("NLP Parsing Error:", error.message);
        throw new Error("Unable to understand NLP classification response");
    }
};

module.exports = { classifyMessage };
