const form = document.querySelector("#chat-form");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const button = form.querySelector("button");
const promptButtons = document.querySelectorAll("[data-prompt]");

const API_URL = window.ELVERYS_API_URL || "/api/chat";
let history = [];

function addMessage(text, type = "bot", sources = [], note = "") {
  const item = document.createElement("article");
  item.className = `message ${type}`;

  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  item.appendChild(paragraph);

  if (sources.length) {
    const sourceBox = document.createElement("div");
    sourceBox.className = "sources";
    sourceBox.textContent = "Sources: ";

    sources.forEach((source, index) => {
      const link = document.createElement("a");
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = source.title || "Elverys Help Centre";
      sourceBox.appendChild(link);
      if (index < sources.length - 1) sourceBox.appendChild(document.createTextNode(", "));
    });

    item.appendChild(sourceBox);
  }

  if (note) {
    const noteElement = document.createElement("span");
    noteElement.className = "note";
    noteElement.textContent = note;
    item.appendChild(noteElement);
  }

  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
  return item;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  sendMessage(input.value);
});

promptButtons.forEach((promptButton) => {
  promptButton.addEventListener("click", () => {
    sendMessage(promptButton.dataset.prompt || "");
  });
});

async function sendMessage(rawMessage) {
  const message = rawMessage.trim();
  if (!message) return;

  addMessage(message, "user");
  const priorHistory = history.slice(-8);
  history.push({ role: "user", text: message });
  input.value = "";
  button.disabled = true;

  const checking = addMessage("Checking the Elverys help centre and order sheet with Gemini...", "bot");

  try {
    if (!API_URL) throw new Error("The live API endpoint is not configured.");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: priorHistory }),
      signal: controller.signal
    });
    window.clearTimeout(timeout);
    const result = await response.json();
    const reply = result.reply || result.answer;
    if (!response.ok || !reply) {
      throw new Error(result.error || "The AI service is temporarily unavailable.");
    }

    checking.remove();
    addMessage(reply, "bot", result.sources || [], result.demoMode === false || result.llmUsed ? "AI-powered" : "");
    history.push({ role: "assistant", text: reply });
  } catch (error) {
    checking.remove();
    const message =
      error.name === "AbortError"
        ? "The AI service took too long to respond. Please try again."
        : error.message;
    addMessage(message, "bot error");
  } finally {
    button.disabled = false;
    input.focus();
  }
}
