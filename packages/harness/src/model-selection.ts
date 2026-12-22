import { anthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";

const MODEL_ID = "claude-sonnet-5";

export interface ModelSelectionEnv {
  anthropicApiKey: string | undefined;
  nodeEnv: "development" | "test" | "production";
}

/**
 * Returns the real Claude model when anthropicApiKey is set. Without a key the
 * behavior depends on the environment, deliberately:
 *
 * - production: throws. A missing key used to fall through to the mock, so agents
 *   looked healthy while replying with literal "[mock] ..." text to real users.
 *   Failing here instead surfaces as a failed agent run (callers run selectModel
 *   inside their own try/catch, see apps/worker's AgentRunExecutor.execute), which
 *   is recoverable and visible, unlike a wrong-but-successful reply.
 * - development/test: returns the canned mock, so every agent run still works
 *   end-to-end (run creation, step/trace storage, channel reply) with zero external
 *   dependencies. Warns loudly, since fake replies are easy to mistake for real ones.
 *
 * generateText()'s call shape doesn't change either way, only the model passed in.
 *
 * Takes a narrow { anthropicApiKey, nodeEnv } shape rather than the full ApiEnv so
 * this package has no dependency on @wire/config's whole env surface (DB/auth
 * secrets, etc.); see internal-docs/stack/monorepo-layout.md's "Agent/harness
 * isolation".
 */
export function selectModel(env: ModelSelectionEnv): LanguageModel {
  if (env.anthropicApiKey) {
    return anthropic(MODEL_ID);
  }

  if (env.nodeEnv === "production") {
    throw new Error(
      "ANTHROPIC_API_KEY is required in production: refusing to serve mock agent replies. " +
        "Set ANTHROPIC_API_KEY on this service, or set NODE_ENV to development/test to use the mock model."
    );
  }

  console.warn(
    `[@wire/harness] ANTHROPIC_API_KEY is unset (NODE_ENV=${env.nodeEnv}): agent replies are FAKE, served by a mock model and prefixed "[mock]". Set ANTHROPIC_API_KEY for real model calls.`
  );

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
