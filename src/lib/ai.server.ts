import Anthropic from "@anthropic-ai/sdk";
import type { Sql } from "@/lib/db";

/**
 * The one way United Under God calls a model (AppEngine
 * source-of-truth/ai-runtime-standard.md):
 *
 *   1. every AI call in this app goes through here;
 *   2. the model id is set once, below, and UUG_AI_MODEL replaces it;
 *   3. a direct Anthropic key (ANTHROPIC_API_KEY), no gateway in between;
 *   4. each caller states the sensitivity of what it sends; this wrapper only
 *      takes "public" and "tenant" text (vendor research is public business
 *      information), never personal text;
 *   5. callers are staff-only routes, so no open route spends the key;
 *   6. every call is logged in uug_ai_calls with the tokens the provider reported;
 *   8. without a key, or when the call fails, the caller gets a plain message.
 *
 * Rule 7 (model by job): web research with judgment about what counts as an
 * independent review is not a classify job, so the default is the current
 * Sonnet, not the small model.
 */

export const UUG_AI_MODEL = (process.env.UUG_AI_MODEL || "claude-sonnet-5-5").trim();

export type Sensitivity = "public" | "tenant";

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export const AI_NOT_SET_UP = "AI research is not set up for United Under God yet (no ANTHROPIC_API_KEY).";

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ||= new Anthropic({ maxRetries: 1 });
  return client;
}

export type ResearchSource = { title: string; url: string };

export type AiResult =
  | { ok: true; text: string; sources: ResearchSource[]; model: string }
  | { ok: false; error: string; model: string };

async function logCall(
  sql: Sql | null,
  row: { feature: string; model: string; input: number; output: number; searches: number; ok: boolean; error: string },
) {
  if (!sql) return;
  try {
    await sql`
      insert into uug_ai_calls (id, feature, provider, model, input_tokens, output_tokens, web_searches, ok, error)
      values (${crypto.randomUUID()}, ${row.feature}, ${"anthropic"}, ${row.model}, ${row.input}, ${row.output},
        ${row.searches}, ${row.ok}, ${row.error.slice(0, 500)})
    `;
  } catch (err) {
    // A missing log table must not break the feature; say so where someone will see it.
    console.error("[ai] usage log failed:", err instanceof Error ? err.message : err);
  }
}

/**
 * One research request with web search. Returns the model's final text and the
 * pages its searches returned. Resumes a paused server-tool turn a few times.
 */
export async function researchWithWebSearch(args: {
  feature: string;
  sensitivity: Sensitivity;
  system: string;
  prompt: string;
  maxSearches?: number;
  sql: Sql | null;
}): Promise<AiResult> {
  const model = UUG_AI_MODEL;
  if (!aiConfigured()) return { ok: false, error: AI_NOT_SET_UP, model };
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: args.prompt }];
  const totals = { input: 0, output: 0, searches: 0 };
  const sources = new Map<string, ResearchSource>();
  let text = "";
  let finished = false;
  // The whole request stays inside the platform's 300-second function limit.
  const deadline = Date.now() + 230_000;
  try {
    for (let turn = 0; turn < 3; turn += 1) {
      const left = deadline - Date.now();
      if (left < 20_000) break;
      const message = await anthropic().beta.messages.create(
        {
          model,
          max_tokens: 16000,
          system: args.system,
          messages,
          tools: [{ type: "web_search_20260318", name: "web_search", max_uses: args.maxSearches ?? 8 }],
          output_config: { effort: "medium" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { timeout: Math.min(150_000, left), maxRetries: 0 },
      );
      totals.input += message.usage.input_tokens ?? 0;
      totals.output += message.usage.output_tokens ?? 0;
      totals.searches += message.usage.server_tool_use?.web_search_requests ?? 0;
      for (const block of message.content) {
        if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          for (const result of block.content) {
            if (result.type === "web_search_result" && result.url && !sources.has(result.url)) {
              sources.set(result.url, { title: result.title, url: result.url });
            }
          }
        }
        if (block.type === "text") text += block.text;
      }
      if (message.stop_reason === "refusal") {
        throw new Error("The research helper declined this one. Research it by hand.");
      }
      if (message.stop_reason !== "pause_turn") {
        finished = true;
        break;
      }
      messages.push({ role: "assistant", content: message.content });
      text = "";
    }
    if (!finished) throw new Error("The research did not finish in time. Try again, or research it by hand.");
    await logCall(args.sql, { feature: args.feature, model, ...totals, ok: true, error: "" });
    return { ok: true, text, sources: [...sources.values()], model };
  } catch (err) {
    const error =
      err instanceof Anthropic.APIError
        ? `The research helper is unavailable right now (${err.status ?? "network"}).`
        : err instanceof Error
          ? err.message
          : "The research helper failed.";
    await logCall(args.sql, { feature: args.feature, model, ...totals, ok: false, error: String(err instanceof Error ? err.message : err) });
    return { ok: false, error, model };
  }
}
