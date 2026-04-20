// ─── Export button ────────────────────────────────────────────────────────────
const exportBtn = document.getElementById("btn-export");

exportBtn.addEventListener("click", () => {
  const transcript  = getFullTranscript();
  const suggestions = getAllSuggestionBatches();
  const chat        = getChatHistory();

  if (!transcript && suggestions.length === 0 && chat.length === 0) {
    alert("Nothing to export yet. Start a session first.");
    return;
  }

  const session = buildSessionExport(transcript, suggestions, chat);

  // Download JSON first, then TXT after a short delay
  downloadJSON(session);
  setTimeout(() => downloadText(session), 800);
});

// ─── Build the export object ──────────────────────────────────────────────────
function buildSessionExport(transcript, suggestionBatches, chatHistory) {
  return {
    exportedAt: new Date().toISOString(),
    transcript: {
      full: transcript,
      wordCount: transcript.trim().split(/\s+/).length
    },
    suggestions: suggestionBatches.map(batch => ({
      timestamp: batch.timestamp.toISOString(),
      items: batch.suggestions.map(s => ({
        type:       s.type,
        preview:    s.preview,
        detailHint: s.detail_hint || ""
      }))
    })),
    chat: chatHistory.map(m => ({
      role:      m.role,
      content:   m.content,
      timestamp: m.timestamp.toISOString()
    }))
  };
}

// ─── Download as JSON ─────────────────────────────────────────────────────────
function downloadJSON(session) {
  const json = JSON.stringify(session, null, 2);
  triggerDownload(json, "twinmind-session.json", "application/json");
}

// ─── Download as plain text ───────────────────────────────────────────────────
function downloadText(session) {
  let text = "";

  text += "═══════════════════════════════════\n";
  text += "        TWINMIND SESSION EXPORT\n";
  text += `        ${new Date().toLocaleString()}\n`;
  text += "═══════════════════════════════════\n\n";

  // Transcript
  text += "── TRANSCRIPT ──────────────────────\n\n";
  text += session.transcript.full || "(no transcript)";
  text += `\n\n(${session.transcript.wordCount} words)\n\n`;

  // Suggestions
  text += "── SUGGESTIONS ─────────────────────\n\n";
  if (session.suggestions.length === 0) {
    text += "(no suggestions generated)\n";
  } else {
    session.suggestions.forEach((batch, i) => {
      const time = new Date(batch.timestamp).toLocaleTimeString();
      text += `Batch ${i + 1} — ${time}\n`;
      batch.items.forEach((item, j) => {
        text += `  ${j + 1}. [${item.type.toUpperCase()}] ${item.preview}\n`;
      });
      text += "\n";
    });
  }

  // Chat
  text += "── CHAT HISTORY ────────────────────\n\n";
  if (session.chat.length === 0) {
    text += "(no chat messages)\n";
  } else {
    session.chat.forEach(m => {
      const time = new Date(m.timestamp).toLocaleTimeString();
      const role = m.role === "user" ? "YOU" : "ASSISTANT";
      text += `[${time}] ${role}:\n${m.content}\n\n`;
    });
  }

  triggerDownload(text, "twinmind-session.txt", "text/plain");
}

// ─── Trigger a file download ──────────────────────────────────────────────────
function triggerDownload(content, filename, mimeType) {
  const blob = URL.createObjectURL(
    new Blob([content], { type: mimeType })
  );
  const a = document.createElement("a");
  a.href     = blob;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(blob);
}