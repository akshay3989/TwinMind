// ─── State ────────────────────────────────────────────────────────────────────
let suggestionBatches = [];        // all batches ever generated [{timestamp, suggestions}]
let autoRefreshInterval = null;

const AUTO_REFRESH_MS = 30000;

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const suggestionsBox = document.getElementById("suggestions-box");
const refreshBtn     = document.getElementById("btn-refresh");

// ─── Auto-refresh: starts when mic starts, stops when mic stops ───────────────
function startSuggestionRefresh() {
  if (autoRefreshInterval) return;
  // First batch after 30s of transcript
  autoRefreshInterval = setInterval(() => {
    const transcript = getFullTranscript();
    if (transcript.length > 20) fetchSuggestions();
  }, AUTO_REFRESH_MS);
}

function stopSuggestionRefresh() {
  clearInterval(autoRefreshInterval);
  autoRefreshInterval = null;
}

// ─── Manual refresh button ────────────────────────────────────────────────────
refreshBtn.addEventListener("click", async () => {
  const transcript = getFullTranscript();
  if (!transcript) {
    alert("No transcript yet. Start the mic and speak first.");
    return;
  }
  await fetchSuggestions();
});

// ─── Core: fetch 3 suggestions from Groq ─────────────────────────────────────
async function fetchSuggestions() {
  const settings    = loadSettings();
  const recentText  = getRecentTranscript(settings.ctxSuggestions);

  if (!recentText) return;

  refreshBtn.textContent = "⏳ Thinking...";
  refreshBtn.disabled    = true;

  const prompt = buildSuggestionPrompt(settings.promptSuggestions, recentText);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${settings.groqApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        temperature: 0.7,
        max_tokens: 600,
        messages: [
          { role: "system", content: prompt.system },
          { role: "user",   content: prompt.user   }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.json();
      console.error("Suggestions API error:", err);
      return;
    }

    const data        = await response.json();
    const rawText     = data.choices[0].message.content;
    const suggestions = parseSuggestions(rawText);

    if (suggestions.length === 0) {
      console.warn("Could not parse suggestions from:", rawText);
      return;
    }

    // Store batch with timestamp
    const batch = { timestamp: new Date(), suggestions };
    suggestionBatches.unshift(batch);   // newest first

    renderBatch(batch, true);           // prepend to top

  } catch (err) {
    console.error("Network error fetching suggestions:", err);
  } finally {
    refreshBtn.textContent = "🔄 Refresh";
    refreshBtn.disabled    = false;
  }
}

// ─── Prompt engineering ───────────────────────────────────────────────────────
function buildSuggestionPrompt(customSystemPrompt, recentTranscript) {
  const system = customSystemPrompt || `
You are a real-time AI meeting assistant. Your job is to surface the 3 most useful things 
a participant could know or do RIGHT NOW based on what is being said.

Each suggestion must be ONE of these types — pick the mix that fits the moment:
- "question"      → a smart follow-up question the user could ask
- "answer"        → a direct answer to a question just asked in the conversation
- "talking_point" → a relevant fact, stat, or angle worth raising
- "fact_check"    → verify or challenge a claim that was just made
- "clarification" → explain a term, concept, or reference that came up

Rules:
1. Return ONLY a valid JSON array. No explanation, no markdown, no preamble.
2. Exactly 3 items.
3. Each item: { "type": "...", "preview": "...", "detail_hint": "..." }
   - type: one of the 5 types above
   - preview: 1 sentence, immediately useful even without clicking (max 20 words)
   - detail_hint: what the expanded answer should focus on (used internally, not shown)
4. Prioritize recency — what was said in the last 60 seconds matters most.
5. Never repeat a suggestion from the same session.
6. If someone just asked a question, at least one suggestion MUST be type "answer".
7. If a factual claim was made, consider a "fact_check" suggestion.
`.trim();

  const user = `Here is the recent transcript:\n\n"${recentTranscript}"\n\nGenerate 3 suggestions now.`;

  return { system, user };
}

// ─── Parse JSON from model response ──────────────────────────────────────────
function parseSuggestions(rawText) {
  try {
    // Strip markdown code fences if model adds them
    const cleaned = rawText
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(s => s.preview && s.type)
      .slice(0, 3);

  } catch (err) {
    console.warn("JSON parse failed, trying to extract array...", err);

    // Fallback: find [...] in the response
    const match = rawText.match(/\[[\s\S]*\]/);
    if (match) {
      try {
        return JSON.parse(match[0]).slice(0, 3);
      } catch {
        return [];
      }
    }
    return [];
  }
}

// ─── Render a batch of 3 cards ────────────────────────────────────────────────
function renderBatch(batch, prepend = false) {
  const batchEl = document.createElement("div");
  batchEl.className = "suggestion-batch";

  // Timestamp header
  const timeEl = document.createElement("p");
  timeEl.className = "batch-timestamp";
  timeEl.textContent = formatTime(batch.timestamp);
  batchEl.appendChild(timeEl);

  // 3 suggestion cards
  batch.suggestions.forEach(suggestion => {
    const card = createSuggestionCard(suggestion);
    batchEl.appendChild(card);
  });

  if (prepend && suggestionsBox.firstChild) {
    suggestionsBox.insertBefore(batchEl, suggestionsBox.firstChild);
  } else {
    suggestionsBox.appendChild(batchEl);
  }
}

// ─── Build a single card element ─────────────────────────────────────────────
function createSuggestionCard(suggestion) {
  const card = document.createElement("div");
  card.className = `suggestion-card type-${suggestion.type}`;

  const badge = document.createElement("span");
  badge.className = "type-badge";
  badge.textContent = formatType(suggestion.type);

  const text = document.createElement("p");
  text.textContent = suggestion.preview;

  card.appendChild(badge);
  card.appendChild(text);

  // Clicking sends the suggestion to the chat panel (wired in chat.js)
  card.addEventListener("click", () => {
    handleSuggestionClick(suggestion);
  });

  return card;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatType(type) {
  const labels = {
    question:      "❓ Question",
    answer:        "💡 Answer",
    talking_point: "📌 Talking Point",
    fact_check:    "🔍 Fact Check",
    clarification: "📖 Clarification",
  };
  return labels[type] || type;
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// ─── Expose for export (Step 5) ───────────────────────────────────────────────
function getAllSuggestionBatches() {
  return suggestionBatches;
}