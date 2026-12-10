import type { Model } from "./types.ts";

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Cliente mínimo de uma API compatível com OpenAI (chat completions). */
export class OpenAICompatModel implements Model {
  name = "llm";

  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly apiKey = "",
    private readonly fetchFn: Fetch = fetch,
  ) {}

  static fromEnv(env: Record<string, string | undefined> = process.env, fetchFn?: Fetch): OpenAICompatModel {
    const base = env.LLM_BASE_URL ?? "";
    const model = env.LLM_MODEL ?? "";
    if (!base || !model) {
      throw new Error("defina LLM_BASE_URL e LLM_MODEL para usar --model llm");
    }
    return new OpenAICompatModel(base, model, env.LLM_API_KEY ?? "", fetchFn);
  }

  async complete(prompt: string): Promise<string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    const res = await this.fetchFn(this.baseUrl.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers,
      body: JSON.stringify({ model: this.model, temperature: 0, messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) throw new Error(`provedor respondeu ${res.status}`);
    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    return data.choices[0].message.content.trim();
  }
}
