// Default prompts and settings — tune these as you build
const DEFAULTS = {
  groqApiKey: "",
  promptSuggestions: `You are a real-time meeting assistant. Based on the transcript below, generate exactly 3 short, useful suggestions. Each suggestion should be one of: a question to ask, a talking point, an answer to a question just asked, a fact-check, or clarifying info. Pick the mix that fits the moment. Format as JSON array: [{"preview": "short useful text", "type": "question|talking_point|answer|fact_check|clarification"}]`,
  promptDetail: `You are a helpful meeting assistant. A user clicked this suggestion during a live conversation. Using the full transcript as context, give a detailed, useful, well-structured answer. Be specific and practical.`,
  promptChat: `You are a helpful meeting assistant. You have access to the full transcript of an ongoing conversation. Answer the user's question clearly and concisely based on what has been discussed.`,
  ctxSuggestions: 300,   // last N words fed to suggestion prompt
  ctxDetail: 1000,       // last N words fed to detail prompt
};

function loadSettings() {
  return {
    groqApiKey:        localStorage.getItem("groqApiKey")        || DEFAULTS.groqApiKey,
    promptSuggestions: localStorage.getItem("promptSuggestions") || DEFAULTS.promptSuggestions,
    promptDetail:      localStorage.getItem("promptDetail")      || DEFAULTS.promptDetail,
    promptChat:        localStorage.getItem("promptChat")        || DEFAULTS.promptChat,
    ctxSuggestions:    parseInt(localStorage.getItem("ctxSuggestions")) || DEFAULTS.ctxSuggestions,
    ctxDetail:         parseInt(localStorage.getItem("ctxDetail"))      || DEFAULTS.ctxDetail,
  };
}

function saveSettings(data) {
  Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
}

// If we're on the settings page, wire up the form
document.addEventListener("DOMContentLoaded", () => {
  const saveBtn = document.getElementById("btn-save");
  if (!saveBtn) return; // not on settings page

  const s = loadSettings();

  document.getElementById("groq-api-key").value      = s.groqApiKey;
  document.getElementById("prompt-suggestions").value = s.promptSuggestions;
  document.getElementById("prompt-detail").value      = s.promptDetail;
  document.getElementById("prompt-chat").value        = s.promptChat;
  document.getElementById("ctx-suggestions").value    = s.ctxSuggestions;
  document.getElementById("ctx-detail").value         = s.ctxDetail;

  saveBtn.addEventListener("click", () => {
    saveSettings({
      groqApiKey:        document.getElementById("groq-api-key").value.trim(),
      promptSuggestions: document.getElementById("prompt-suggestions").value,
      promptDetail:      document.getElementById("prompt-detail").value,
      promptChat:        document.getElementById("prompt-chat").value,
      ctxSuggestions:    document.getElementById("ctx-suggestions").value,
      ctxDetail:         document.getElementById("ctx-detail").value,
    });
    document.getElementById("save-msg").style.display = "block";
    setTimeout(() => document.getElementById("save-msg").style.display = "none", 2000);
  });
});