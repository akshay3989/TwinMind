# TwinMind Live Suggestions

A real-time AI meeting assistant that listens to live audio, transcribes it, and surfaces 3 contextual suggestions every 30 seconds — questions to ask, answers to recent questions, talking points, fact-checks, and clarifications.


## Live Demo

[https://twinmind25.netlify.app]



## Setup

1. Clone the repo:
git clone https://github.com/akshay3989/TwinMind  cd TwinMind

2. Serve locally:
   python -m http.server 3000

Or use VS Code Live Server extension.

3. Open `http://localhost:3000` in Chrome

4. Click ⚙️ Settings → paste your Groq API key → Save

5. Click 🎙️ Start → speak → watch suggestions appear

---

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | Plain HTML/JS | Zero build tools, runs anywhere, easy to deploy |
| Transcription | Groq Whisper Large V3 | Fast, accurate, runs on Groq's low-latency infra |
| Suggestions + Chat | Groq llama-3.3-70b-versatile | Best balance of speed and quality on Groq |
| Storage | localStorage | No backend needed, API key stays on device |
| Hosting |  Netlify | Free, instant deploy from GitHub |

---

## Project Structure


TwinMind/
├── index.html           # Main app — 3-column layout
├── settings.html        # API key + prompt settings
├── css/
│   └── style.css        # All styles
├── js/
│   ├── settings.js      # Load/save settings from localStorage
│   ├── transcription.js # Mic capture + Whisper API
│   ├── suggestions.js   # Live suggestion generation
│   ├── chat.js          # Chat panel + streaming responses
│   └── export.js        # Session export (JSON + text)
└── README.md


## Prompt Strategy

### The Core Problem
A generic AI assistant asked "what should I say next?" gives useless answers without context. The challenge is: what context to pass, how much, and how to instruct the model to pick the *right type* of suggestion for the moment.

### What I Pass as Context
- **Suggestions prompt**: last N words of transcript (default 300 words ~2 min of speech). Keeps it focused on what's being said *right now* rather than diluting with old context.
- **Detail prompt**: full transcript (up to 1000 words). When a user clicks a card they want depth, so more context = better answer.
- **Chat prompt**: full transcript + last 6 chat turns. Maintains conversation continuity.

### Suggestion Type Selection
The model chooses from 5 types based on rules in the system prompt:
- `answer` — if a question was just asked, the model MUST include one
- `fact_check` — if a factual claim was made (numbers, statistics, comparisons)
- `clarification` — if a technical term or reference appeared
- `question` — smart follow-up to deepen the conversation
- `talking_point` — relevant angle or fact worth raising

This means the 3 suggestions are never a random mix — they reflect what actually just happened in the conversation.

### Why JSON Output
The model is instructed to return a strict JSON array with `type`, `preview`, and `detail_hint` fields. This lets the UI:
- Color-code cards by type instantly
- Show the preview without an extra API call
- Use `detail_hint` to focus the expanded answer prompt

### Latency Decisions
- Suggestions use `stream: false` — 3 cards appear together, not one by one
- Chat uses `stream: true` — first token appears in ~300ms, feels instant
- Audio chunks are 30s — short enough to stay current, long enough for Whisper to be accurate

---

## Tradeoffs

| Decision | Tradeoff |
|---|---|
| Plain HTML/JS over React | Faster to build and deploy, but harder to scale UI complexity |
| 30s chunk interval | Good latency vs accuracy balance — shorter chunks increase API calls and cost |
| 300 word suggestion context | Focused on recent speech — risk of missing earlier context if relevant |
| No backend | Simpler architecture — API key is in localStorage, fine for a demo |
| localStorage for settings | No login needed — but settings lost if user clears browser data |

---

## Settings You Can Tune

All of these are editable in the Settings page without touching code:

| Setting | Default | What it controls |
|---|---|---|
| Suggestion context window | 300 words | How much transcript the suggestion prompt sees |
| Detail context window | 1000 words | How much transcript the click-to-expand prompt sees |
| Suggestion prompt | See settings.js | Full system prompt for generating 3 cards |
| Detail prompt | See settings.js | System prompt for expanded card answers |
| Chat prompt | See settings.js | System prompt for free-form chat |

---

## Export Format

Clicking Export downloads two files:

**twinmind-session.json** — structured data for programmatic use:
```json
{
  "exportedAt": "2026-04-19T14:35:00.000Z",
  "transcript": { "full": "...", "wordCount": 342 },
  "suggestions": [
    {
      "timestamp": "2026-04-19T14:32:00.000Z",
      "items": [
        { "type": "answer", "preview": "...", "detailHint": "..." }
      ]
    }
  ],
  "chat": [
    { "role": "user", "content": "...", "timestamp": "..." },
    { "role": "assistant", "content": "...", "timestamp": "..." }
  ]
}
```

**twinmind-session.txt** — human readable, timestamped

---

## What I Would Improve With More Time

- Speaker diarization — label WHO said what in the transcript
- Topic detection — detect when conversation shifts and reset suggestion context
- Smarter deduplication — embeddings-based check instead of prompt instruction
- Mobile responsive layout
- Backend API proxy so the Groq key never touches the browser
