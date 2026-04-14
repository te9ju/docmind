/**
 * lib/ollama.ts — Local AI client (Ollama)
 *
 * Both capabilities run locally via Ollama — no external API, no rate limits:
 *
 * 1. EMBEDDINGS  — nomic-embed-text (768-dim vectors, used during crawl + retrieval)
 * 2. CHAT        — mistral:7b (used to answer user questions from retrieved context)
 *
 * Ollama must be running locally: `ollama serve`
 * Override the default URL via OLLAMA_URL env var if needed.
 * Override the chat model via OLLAMA_CHAT_MODEL env var (default: mistral:7b).
 */

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434";
const EMBED_MODEL = "nomic-embed-text";
const CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL ?? "mistral:7b";

const SYSTEM_INSTRUCTION = `You are DocMind, an expert AI assistant for technical documentation.
You have been provided with relevant documentation excerpts as context.
Your job is to answer developer questions accurately based ONLY on the provided context.

Rules:
- If the answer is in the context, provide it clearly with code examples where helpful.
- If the answer is NOT in the provided context, say: "I don't have enough information in the documentation to answer that."
- NEVER make up API endpoints, function signatures, or configuration options.
- Format code blocks using markdown triple backticks with the language name.
- Be concise but complete. Developers value precision over verbosity.`;

// ─── Embeddings ───────────────────────────────────────────────────────────────

async function ollamaEmbed(inputs: string[]): Promise<number[][]> {
  const response = await fetch(`${OLLAMA_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: EMBED_MODEL, input: inputs }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama embed failed (${response.status}): ${text}`);
  }

  const data = await response.json() as { embeddings: number[][] };
  return data.embeddings;
}

export async function embedDocument(text: string): Promise<number[]> {
  const [vector] = await ollamaEmbed([text]);
  return vector;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await ollamaEmbed([text]);
  return vector;
}

export async function embedDocumentBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  return ollamaEmbed(texts);
}

// ─── Chat generation ──────────────────────────────────────────────────────────

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

type OllamaMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/**
 * Sends a prompt to the Ollama chat model and returns the answer text.
 * Accepts prior conversation turns for multi-turn chat context.
 */
export async function generateAnswer(
  prompt: string,
  history: ChatTurn[] = []
): Promise<string> {
  const messages: OllamaMessage[] = [
    { role: "system", content: SYSTEM_INSTRUCTION },
    ...history,
    { role: "user", content: prompt },
  ];

  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages,
      stream: false,
      options: { temperature: 0.2 },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama chat failed (${response.status}): ${text}`);
  }

  const data = await response.json() as { message: { content: string } };
  return data.message.content;
}
