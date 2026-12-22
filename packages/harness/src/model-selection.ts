import { anthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";

const MODEL_ID = "claude-sonnet-5";

export interface ModelSelectionEnv {
  anthropicApiKey: string | undefined;
}

/**
 * Zero-dependency default: no anthropicApiKey means every agent run still works
 * end-to-end (run creation, step/trace storage, channel reply) against a canned
 * response instead of a real model call. Set ANTHROPIC_API_KEY to switch to Claude;
 * generateText()'s call shape doesn't change either way, only the model passed in.
 *
 * Takes a narrow { anthropicApiKey } shape rather than the full ApiEnv so this
 * package has no dependency on @wire/config's whole env surface (DB/auth secrets,
 * etc.); see internal-docs/stack/monorepo-layout.md's "Agent/harness isolation".
 */
export function selectModel(env: ModelSelectionEnv): LanguageModel {
  if (env.anthropicApiKey) {
    return anthropic(MODEL_ID);
  }

  return new MockLanguageModelV4({
    // biome-ignore lint/suspicious/useAwait: doGenerate's contract is always async (PromiseLike)
    doGenerate: async (options) => {
      const prompt = options.prompt
        .flatMap((message) => {
          if (message.role === "system") {
            return [message.content];
          }
          if (message.role === "user") {
            return message.content.map((part) =>
              part.type === "text" ? part.text : ""
            );
          }
          return [];
        })
        .join(" ")
        .trim();

      return {
        content: [{ type: "text", text: `[mock] ${prompt}` }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: {
            total: undefined,
            noCache: undefined,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: {
            total: undefined,
            text: undefined,
            reasoning: undefined,
          },
        },
        warnings: [],
      };
    },
  });
}
