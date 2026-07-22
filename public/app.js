const form = document.querySelector("#chat-form");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const button = form.querySelector("button");

function addMessage(text, type = "bot", sources = [], demoMode = false) {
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

  if (demoMode) {
    const demo = document.createElement("span");
    demo.className = "demo";
    demo.textContent = "Preview mode: add an OpenAI API key to enable LLM wording.";
    item.appendChild(demo);
  }

  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
  return item;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;

  addMessage(message, "user");
  input.value = "";
  button.disabled = true;

  const typing = addMessage("Checking the Elverys help centre and order sheet...", "bot");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const data = await response.json();
    typing.remove();

    if (!response.ok) throw new Error(data.error || "Something went wrong.");
    addMessage(data.answer, "bot", data.sources || [], data.demoMode);
  } catch (error) {
    typing.remove();
    addMessage(error.message, "bot error");
  } finally {
    button.disabled = false;
    input.focus();
  }
});
