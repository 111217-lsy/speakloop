# SpeakLoop

A closed-loop English listening & speaking practice website for Grade 7 students,
built as a Grade 9 Digital Design project.

## What it does

- **3 campus scenes** (Classroom, Canteen, Library), 8 spoken lines each
- **Listen** to the sentence, then **speak** it yourself
- Instant scoring on **Words / Fluency / Accuracy** (pass mark: 70 each)
- Up to **3 attempts** per line, weak-word tags, stars / XP / streaks
- Adaptive difficulty: level up after 3 passed sessions, down after 2 poor ones

## Running the full version locally

The full version (with the AI coach and saved practice records) runs locally:

```bash
python3 server.py
# then open http://127.0.0.1:5173 in your browser
```

`server.py` serves the static files, proxies `/ollama/...` to a local Ollama,
forwards `/api/chat` to your own OpenAI-compatible endpoint (https only,
never localhost/private networks), and saves practice records to
`data/attempts.json`. **Your API key stays in your browser's localStorage and
is never written into records, logs, or this repository.**

## This Pages deployment

This GitHub Pages site hosts the **static demo**: scenes, listening, speaking
and scoring all work in the browser. The AI coach and record storage are
disabled here because they need the local `server.py`.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page structure (scene library, practice, result views) |
| `styles.css` | All styling, design tokens |
| `app.js` | Practice logic, Web Speech scoring, model switching |
| `server.py` | Local helper server (not needed on Pages) |
