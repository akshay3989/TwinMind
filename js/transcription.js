// ─── State ───────────────────────────────────────────────────────────────────
let mediaRecorder = null;
let isRecording = false;
let fullTranscript = "";          // entire session transcript
let chunkInterval = null;         // timer that stops/restarts recorder every 30s

const CHUNK_INTERVAL_MS = 30000;  // 30 seconds

// ─── DOM refs ────────────────────────────────────────────────────────────────
const micBtn        = document.getElementById("btn-mic");
const transcriptBox = document.getElementById("transcript-box");

// ─── Start / Stop toggle ─────────────────────────────────────────────────────
micBtn.addEventListener("click", () => {
  if (!isRecording) {
    startRecording();
  } else {
    stopRecording();
  }
});

async function startRecording() {
  const settings = loadSettings();

  if (!settings.groqApiKey) {
    alert("Please add your Groq API key in Settings first.");
    return;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    alert("Microphone access denied. Please allow mic access and try again.");
    return;
  }

  isRecording = true;
  micBtn.textContent = "⏹️ Stop";
  micBtn.style.background = "#dc2626";

  // Record first chunk immediately, then repeat every 30s
  recordChunk(stream);
  chunkInterval = setInterval(() => recordChunk(stream), CHUNK_INTERVAL_MS);
}

function stopRecording() {
  isRecording = false;
  micBtn.textContent = "🎙️ Start";
  micBtn.style.background = "";

  clearInterval(chunkInterval);
  chunkInterval = null;

  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
}

// ─── Record a single 30s chunk ───────────────────────────────────────────────
function recordChunk(stream) {
  const chunks = [];

  mediaRecorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  mediaRecorder.onstop = async () => {
    if (chunks.length === 0) return;
    const audioBlob = new Blob(chunks, { type: mediaRecorder.mimeType });
    await transcribeChunk(audioBlob);
  };

  mediaRecorder.start();

  // Stop this chunk after 30s (onstop fires → transcribes)
  setTimeout(() => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
    }
  }, CHUNK_INTERVAL_MS);
}

// ─── Send chunk to Groq Whisper ───────────────────────────────────────────────
async function transcribeChunk(audioBlob) {
  const settings = loadSettings();

  const formData = new FormData();
  formData.append("file", audioBlob, "audio.webm");
  formData.append("model", "whisper-large-v3");
  formData.append("response_format", "text");

  try {
    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${settings.groqApiKey}`
      },
      body: formData
    });

    if (!response.ok) {
      const err = await response.json();
      console.error("Whisper error:", err);
      appendTranscriptLine("[Transcription error — check console]");
      return;
    }

    const text = await response.text();
    const trimmed = text.trim();

    if (!trimmed) return;  // silence, skip

    fullTranscript += " " + trimmed;
    appendTranscriptLine(trimmed);

  } catch (err) {
    console.error("Network error during transcription:", err);
    appendTranscriptLine("[Network error — check console]");
  }
}

// ─── UI helpers ───────────────────────────────────────────────────────────────
function appendTranscriptLine(text) {
  const p = document.createElement("p");
  p.textContent = text;
  p.style.marginBottom = "8px";
  transcriptBox.appendChild(p);
  transcriptBox.scrollTop = transcriptBox.scrollHeight;  // auto-scroll
}

// ─── Pick best supported audio format ────────────────────────────────────────
function getSupportedMimeType() {
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return types.find(t => MediaRecorder.isTypeSupported(t)) || "";
}

// ─── Expose transcript for other modules ─────────────────────────────────────
function getFullTranscript() {
  return fullTranscript.trim();
}

function getRecentTranscript(wordLimit) {
  const words = fullTranscript.trim().split(/\s+/);
  return words.slice(-wordLimit).join(" ");
}

// Inside startRecording(), after isRecording = true:
if (typeof startSuggestionRefresh === "function") {
  startSuggestionRefresh();
}

// Inside stopRecording(), after isRecording = false:
if (typeof stopSuggestionRefresh === "function") {
  stopSuggestionRefresh();
}