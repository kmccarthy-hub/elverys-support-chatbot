# Elverys Support Chatbot

A simple class-project chatbot for Elverys customer support questions. It checks a Google Sheets knowledge base first, then uses an LLM API to answer naturally from the matching help-centre information.

## What it does

- Loads the Elverys knowledge base from Google Sheets.
- Finds the most relevant support rows for the customer's question.
- Uses a Gemini API key, or an OpenAI API key if preferred, to write a short answer.
- Shows source links from the Elverys help centre.
- Falls back to the local CSV if the Google Sheet cannot be reached.

## Run locally

1. Copy `.env.example` to `.env`.
2. Add your Gemini API key:

```bash
GEMINI_API_KEY=your_gemini_api_key_here
```

3. Start the chatbot:

```bash
npm start
```

4. Open:

```bash
http://localhost:3000
```

If no API key is added, the app still runs in preview mode using the best matching knowledge-base answer.

## Knowledge base

The app uses this Google Sheet:

https://docs.google.com/spreadsheets/d/1gDZYTvKQPqciNzCcbmcn7RKqH7ngGNvEqquGA8AIw_s/edit?usp=sharing

The original generated CSV is included as `elverys_knowledge_base.csv`.

## Refreshing the CSV

The CSV can be regenerated from the Elverys help centre with:

```bash
python tools/build_elverys_kb.py elverys_knowledge_base.csv
```

The live chatbot reads from Google Sheets, so update the sheet after refreshing the CSV.
