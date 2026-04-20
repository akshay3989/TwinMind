// ─── State ────────────────────────────────────────────────────────────────────
let chatHistory = [];   // [{role, content, timestamp}] full session chat

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const chatBox   = document.getElementById("chat-box");
const chatInput = document.getElementById("chat-input");
const sendBtn   = document.getElementById("btn-send");

// ─── Send on button click or Enter key ───────────────────────────────────────
sendBtn.addEventListener("click", () => sendUserMessage());
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendUserMessage();
});

// ─── Called when a suggestion card is clicked (from suggestions.js) ───────────
function handleSuggestionClick(suggestion) {
  // Build a natural question from the suggestion
  const question = suggestion.detail_hint
    ? `${suggestion.preview} — ${suggestion.detail_hint}`
    : suggestion.preview;

  sendToChat(question, true);   // true = came from a suggestion card
}

// ─── Handle user typing a message ────────────────────────────────────────────
function sendUserMessage() {
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = "";
  sendToChat(text, false);
}

// ─── Core: send a message and get a streaming response ───────────────────────
async function sendToChat(userMessage, fromSuggestion = false) {
  const settings = loadSettings();

  if (!settings.groqApiKey) {
    alert("Please add your Groq API key in Settings first.");
    return;
  }

  // Add user message to UI and history
  appendChatMessage("user", userMessage, fromSuggestion);
  chatHistory.push({
    role: "user",
    content: userMessage,
    timestamp: new Date()
  });

  // Create assistant bubble immediately (will stream into it)
  const assistantBubble = createAssistantBubble();

  // Build messages array for API
  const transcript = getFullTranscript();
  const recentTranscript = getRecentTranscript(settings.ctxDetail);
  const messages = buildChatMessages(settings, transcript, recentTranscript, userMessage, fromSuggestion);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${settings.groqApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",   // replace with your exact Groq model string
        temperature: 0.5,
        max_tokens: 1000,
        stream: true,             // streaming for fast first token
        messages
      })
    });

    if (!response.ok) {
      const err = await response.json();
      console.error("Chat API error:", err);
      assistantBubble.textContent = "Error getting response. Check console.";
      return;
    }

    // Stream the response token by token
    const fullText = await streamResponse(response, assistantBubble);

    // Save to history once complete
    chatHistory.push({
      role: "assistant",
      content: fullText,
      timestamp: new Date()
    });

  } catch (err) {
    console.error("Network error in chat:", err);
    assistantBubble.textContent = "Network error. Check console.";
  }
}

// ─── Build the messages array for the API call ────────────────────────────────
function buildChatMessages(settings, fullTranscript, recentTranscript, userMessage, fromSuggestion) {
  const systemPrompt = fromSuggestion
    ? buildDetailPrompt(settings.promptDetail, fullTranscript)
    : buildChatPrompt(settings.promptChat, fullTranscript);

  // Include prior chat turns for continuity (last 6 turns)
  const recentHistory = chatHistory
    .slice(-6)
    .map(m => ({ role: m.role, content: m.content }));

  return [
    { role: "system", content: systemPrompt },
    ...recentHistory,
    { role: "user",   content: userMessage  }
  ];
}

// ─── Prompt: detailed answer when suggestion is clicked ───────────────────────
function buildDetailPrompt(customPrompt, fullTranscript) {
  return (customPrompt || `
You are a helpful meeting assistant. A participant clicked a suggestion during a live 
conversation and wants a detailed, useful answer.

Use the full transcript below as context. Your answer should be:
- Specific to what was actually discussed
- Well structured with clear points
- Practical and actionable
- 150–300 words

Full transcript so far:
  `).trim() + `\n\n${fullTranscript || "No transcript yet."}`;
}

// ─── Prompt: free-form chat question ─────────────────────────────────────────
function buildChatPrompt(customPrompt, fullTranscript) {
  return (customPrompt || `
You are a helpful meeting assistant with access to the full conversation transcript.
Answer the user's question clearly and concisely based on what has been discussed.
If the answer isn't in the transcript, say so and provide general helpful information.

Full transcript so far:
  `).trim() + `\n\n${fullTranscript || "No transcript yet."}`;
}

// ─── Stream response token by token into the bubble ──────────────────────────
async function streamResponse(response, bubble) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split("\n").filter(l => l.startsWith("data: "));

    for (const line of lines) {
      const data = line.replace("data: ", "").trim();
      if (data === "[DONE]") break;

      try {
        const parsed = JSON.parse(data);
        const token  = parsed.choices?.[0]?.delta?.content || "";
        fullText += token;
        bubble.textContent = fullText;
        chatBox.scrollTop  = chatBox.scrollHeight;  // auto-scroll
      } catch {
        // incomplete chunk, skip
      }
    }
  }

  return fullText;
}

// ─── UI: append user message bubble ──────────────────────────────────────────
function appendChatMessage(role, text, fromSuggestion = false) {
  const wrapper = document.createElement("div");
  wrapper.className = `chat-message ${role}`;

  if (fromSuggestion) {
    const tag = document.createElement("span");
    tag.className = "suggestion-tag";
    tag.textContent = "💡 From suggestion";
    wrapper.appendChild(tag);
  }

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";
  bubble.textContent = text;

  const time = document.createElement("span");
  time.className = "chat-time";
  time.textContent = formatChatTime(new Date());

  wrapper.appendChild(bubble);
  wrapper.appendChild(time);
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// ─── UI: create empty assistant bubble to stream into ────────────────────────
function createAssistantBubble() {
  const wrapper = document.createElement("div");
  wrapper.className = "chat-message assistant";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";
  bubble.textContent = "...";   // placeholder while loading

  const time = document.createElement("span");
  time.className = "chat-time";
  time.textContent = formatChatTime(new Date());

  wrapper.appendChild(bubble);
  wrapper.appendChild(time);
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;

  return bubble;   // return so streamResponse can write into it
}

// ─── Helper ───────────────────────────────────────────────────────────────────
function formatChatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ─── Expose for export (Step 5) ───────────────────────────────────────────────
function getChatHistory() {
  return chatHistory;
}