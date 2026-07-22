# Elverys Support Chatbot

A simple class-project chatbot for Elverys customer support questions. It checks a Google Sheets knowledge base first, then uses an LLM API to answer naturally from the matching help-centre information.

## What it does

- Loads the Elverys knowledge base from Google Sheets.
- Loads simulated customer order data from a second Google Sheet.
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

## Shareable page

The GitHub Pages version is available at:

https://kmccarthy-hub.github.io/elverys-support-chatbot/

This version runs in the browser and calls a protected Vercel API endpoint for Gemini-powered answers. The API key must stay in Vercel environment variables, not in GitHub Pages JavaScript.

Expected Vercel endpoint:

https://elverys-support-chatbot.vercel.app/api/chat

Required Vercel environment variables:

```bash
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
SHEET_URL=https://docs.google.com/spreadsheets/d/1gDZYTvKQPqciNzCcbmcn7RKqH7ngGNvEqquGA8AIw_s/edit?usp=sharing
ORDER_SHEET_URL=https://docs.google.com/spreadsheets/d/1ymQnNog_kSoh6hWqT80wQ1z63xn83jnLbQp1TMIUbXY/edit?usp=sharing
ORDER_CACHE_MS=15000
```

## Knowledge base

The app uses this Google Sheet:

https://docs.google.com/spreadsheets/d/1gDZYTvKQPqciNzCcbmcn7RKqH7ngGNvEqquGA8AIw_s/edit?usp=sharing

The original generated CSV is included as `elverys_knowledge_base.csv`.

The simulated order sheet is:

https://docs.google.com/spreadsheets/d/1ymQnNog_kSoh6hWqT80wQ1z63xn83jnLbQp1TMIUbXY/edit?usp=sharing

The fallback generated CSV is included as `elverys_simulated_orders.csv`.

## Refreshing the CSV

The CSV can be regenerated from the Elverys help centre with:

```bash
python tools/build_elverys_kb.py elverys_knowledge_base.csv
```

The live chatbot reads from Google Sheets, so update the sheet after refreshing the CSV.
