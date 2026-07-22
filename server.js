const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const SHEET_URL =
  process.env.SHEET_URL ||
  "https://docs.google.com/spreadsheets/d/1gDZYTvKQPqciNzCcbmcn7RKqH7ngGNvEqquGA8AIw_s/edit?usp=sharing";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.6-luna";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const LOCAL_CSV = path.join(__dirname, "elverys_knowledge_base.csv");
const PUBLIC_DIR = path.join(__dirname, "public");
const allowedOrigins = new Set([
  "https://kmccarthy-hub.github.io",
  "http://localhost:3000",
  "http://localhost:4174",
  "http://127.0.0.1:4174"
]);

let cachedKnowledge = [];
let cacheUpdatedAt = 0;
const CACHE_MS = 5 * 60 * 1000;

const stopwords = new Set([
  "about",
  "after",
  "again",
  "all",
  "and",
  "any",
  "are",
  "can",
  "does",
  "for",
  "from",
  "have",
  "how",
  "into",
  "is",
  "it",
  "my",
  "of",
  "on",
  "or",
  "the",
  "to",
  "what",
  "when",
  "where",
  "will",
  "with",
  "your"
]);

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const equals = trimmed.indexOf("=");
    if (equals === -1) continue;

    const key = trimmed.slice(0, equals).trim();
    const value = trimmed.slice(equals + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) process.env[key] = value;
  }
}

function sheetExportUrl(sheetUrl) {
  const match = sheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) return sheetUrl;

  const gidMatch = sheetUrl.match(/[?&]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : "0";
  return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv&gid=${gid}`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  row.push(field);
  rows.push(row);

  const headers = rows.shift().map((header) => header.trim().replace(/^\uFEFF/, ""));
  return rows
    .filter((item) => item.some((value) => value.trim()))
    .map((item) => {
      const record = {};
      headers.forEach((header, index) => {
        record[header] = item[index] || "";
      });
      return record;
    });
}

async function getKnowledgeBase() {
  if (cachedKnowledge.length && Date.now() - cacheUpdatedAt < CACHE_MS) {
    return cachedKnowledge;
  }

  try {
    const response = await fetch(sheetExportUrl(SHEET_URL));
    if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`);
    cachedKnowledge = parseCsv(await response.text());
  } catch (error) {
    if (!fs.existsSync(LOCAL_CSV)) throw error;
    cachedKnowledge = parseCsv(fs.readFileSync(LOCAL_CSV, "utf8"));
  }

  cacheUpdatedAt = Date.now();
  return cachedKnowledge;
}

function tokens(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopwords.has(word));
}

function findMatches(question, rows, limit = 5) {
  const queryTokens = tokens(question);
  return rows
    .map((row) => {
      const questionTokens = new Set(tokens(row.customer_question));
      const titleTokens = new Set(tokens(row.source_title));
      const keywordTokens = new Set(tokens(row.keywords));
      const answerTokens = new Set(tokens(row.canonical_answer));
      const score = queryTokens.reduce((total, token) => {
        if (questionTokens.has(token)) return total + 4;
        if (titleTokens.has(token)) return total + 3;
        if (keywordTokens.has(token)) return total + 2;
        if (answerTokens.has(token)) return total + 1;
        return total;
      }, 0);
      return { row, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.row);
}

function fallbackAnswer(matches) {
  const best = matches[0];
  const answer =
    best.canonical_answer.length > 1100
      ? `${best.canonical_answer.slice(0, 1100).trim()}...`
      : best.canonical_answer;
  return [
    answer,
    "",
    `Source: ${best.source_title} (${best.source_url})`
  ].join("\n");
}

function uniqueSources(matches) {
  const seen = new Set();
  const sources = [];
  for (const row of matches) {
    const key = row.source_url || row.source_title;
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      title: row.source_title,
      url: row.source_url
    });
    if (sources.length === 3) break;
  }
  return sources;
}

async function askOpenAI(question, matches) {
  if (!process.env.OPENAI_API_KEY) {
    return {
      answer: fallbackAnswer(matches),
      demoMode: true
    };
  }

  const knowledge = matches
    .map((row, index) => {
      return [
        `Result ${index + 1}`,
        `Question: ${row.customer_question}`,
        `Answer: ${row.canonical_answer}`,
        `Source: ${row.source_title} - ${row.source_url}`
      ].join("\n");
    })
    .join("\n\n");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      reasoning: { effort: "low" },
      text: { verbosity: "low" },
      input: [
        {
          role: "system",
          content:
            "You are a helpful customer support chatbot for Elverys. Answer in natural language using only the provided knowledge base results. If the knowledge base does not contain the answer, say you do not have that information and suggest contacting Elverys support. Keep answers short and practical."
        },
        {
          role: "user",
          content: `Customer question: ${question}\n\nKnowledge base results:\n${knowledge}`
        }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI returned ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const outputText =
    data.output_text ||
    (data.output || [])
      .flatMap((item) => item.content || [])
      .map((content) => content.text || "")
      .join("\n")
      .trim();

  return {
    answer: outputText || fallbackAnswer(matches),
    demoMode: false
  };
}

async function askGemini(question, matches) {
  const knowledge = matches
    .map((row, index) => {
      return [
        `Result ${index + 1}`,
        `Question: ${row.customer_question}`,
        `Answer: ${row.canonical_answer}`,
        `Source: ${row.source_title} - ${row.source_url}`
      ].join("\n");
    })
    .join("\n\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [
            {
              text:
                "You are a helpful customer support chatbot for Elverys. Answer in natural language using only the provided knowledge base results. If the knowledge base does not contain the answer, say you do not have that information and suggest contacting Elverys support. Keep answers short and practical."
            }
          ]
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Customer question: ${question}\n\nKnowledge base results:\n${knowledge}`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 350
        }
      })
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini returned ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const outputText =
    data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n").trim() || "";

  return {
    answer: outputText || fallbackAnswer(matches),
    demoMode: false
  };
}

async function askModel(question, matches) {
  if (process.env.GEMINI_API_KEY) {
    return askGemini(question, matches);
  }

  if (process.env.OPENAI_API_KEY) {
    return askOpenAI(question, matches);
  }

  return {
    answer: fallbackAnswer(matches),
    demoMode: true
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function applyCors(req, res) {
  const origin = req.headers.origin || "";
  if (allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");
}

function sendFile(res, filePath) {
  const extensions = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".png": "image/png",
    ".svg": "image/svg+xml"
  };
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": extensions[ext] || "text/plain" });
  fs.createReadStream(filePath).pipe(res);
}

async function handleChat(req, res) {
  applyCors(req, res);
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", async () => {
    try {
      const { message } = JSON.parse(body || "{}");
      const question = String(message || "").trim();
      if (!question) {
        sendJson(res, 400, { error: "Please enter a question." });
        return;
      }

      const rows = await getKnowledgeBase();
      const matches = findMatches(question, rows);
      if (!matches.length) {
        sendJson(res, 200, {
          answer:
            "I could not find that in the Elverys help centre knowledge base. Please contact Elverys support for the most accurate answer.",
          sources: [],
          demoMode: !process.env.OPENAI_API_KEY
        });
        return;
      }

      const result = await askModel(question, matches);
      sendJson(res, 200, {
        answer: result.answer,
        demoMode: result.demoMode,
        sources: uniqueSources(matches)
      });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
  });
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "OPTIONS" && requestUrl.pathname === "/api/chat") {
    applyCors(req, res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/chat") {
    handleChat(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      sheet: sheetExportUrl(SHEET_URL),
      model: process.env.GEMINI_API_KEY ? GEMINI_MODEL : OPENAI_MODEL,
      provider: process.env.GEMINI_API_KEY ? "gemini" : "openai"
    });
    return;
  }

  const requestedPath = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requestedPath));
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  sendFile(res, filePath);
});

server.listen(PORT, () => {
  console.log(`Elverys chatbot running at http://localhost:${PORT}`);
});
