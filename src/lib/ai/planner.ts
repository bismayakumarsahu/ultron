import { z } from "zod";

/**
 * Structured intent classification & lightweight task plan.
 * Strictly advisory — never executes commands or bypasses the permission matrix.
 */
export const IntentCategorySchema = z.enum([
  "conversation",
  "research",
  "coding",
  "computer_action",
  "personal_task",
  "communication",
  "finance_research",
  "memory",
]);

export type IntentCategory = z.infer<typeof IntentCategorySchema>;

export const TaskPlanSchema = z.object({
  intent: IntentCategorySchema,
  complexity: z.enum(["simple", "multi_step"]),
  suggestedAgent: z.enum(["core", "research", "coding", "computer", "personal"]),
  steps: z.array(z.string().min(1).max(200)).max(6),
  requiresApproval: z.boolean(),
});

export type TaskPlan = z.infer<typeof TaskPlanSchema>;

const KEYWORD_RULES: Array<{
  intent: IntentCategory;
  agent: TaskPlan["suggestedAgent"];
  patterns: RegExp[];
  requiresApproval?: boolean;
}> = [
  {
    intent: "communication",
    agent: "personal",
    patterns: [/\b(send\s+email|email\s+to|reply\s+to|gmail|calendar\s+invite|schedule\s+meeting)\b/i],
    requiresApproval: true,
  },
  {
    intent: "computer_action",
    agent: "computer",
    patterns: [/\b(open\s+(app|vscode|notepad|calculator|chrome|edge|explorer)|lock\s+(screen|laptop|pc)|shutdown|restart|sleep|cpu|ram|battery)\b/i],
  },
  {
    intent: "coding",
    agent: "coding",
    patterns: [/\b(debug|refactor|typescript|python|bug|compile|build|unit\s+test|git|code\s+review|pull\s+request)\b/i],
  },
  {
    intent: "finance_research",
    agent: "research",
    patterns: [/\b(stock|ticker|share\s+price|nasdaq|nse|aapl|nvda|tsla|reliance\.ns|tcs\.ns)\b/i],
  },
  {
    intent: "research",
    agent: "research",
    patterns: [/\b(search|research|latest\s+news|compare|summarize\s+article|youtube|find\s+videos)\b/i],
  },
  {
    intent: "personal_task",
    agent: "personal",
    patterns: [/\b(remind\s+me|task|todo|to-do|mark\s+.*done|complete\s+task|my\s+schedule)\b/i],
  },
  {
    intent: "memory",
    agent: "personal",
    patterns: [/\b(remember\s+(that|this)|save\s+to\s+memory|what\s+do\s+you\s+remember|forget\s+that)\b/i],
  },
];

/**
 * Fast, deterministic local intent & plan classifier (0 tokens, <1ms).
 * Used to guide the AI brain and prepare for Phase 3 multi-agent delegation.
 */
export function classifyIntentLocal(message: string): TaskPlan {
  const trimmed = message.trim();
  const isMultiStep = /\b(and\s+then|after\s+that|also|plus|first\b.*\bthen\b)\b/i.test(trimmed);

  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((p) => p.test(trimmed))) {
      const approvalHint =
        rule.requiresApproval ||
        /\b(send|delete|shutdown|restart|lock|install|overwrite)\b/i.test(trimmed);

      return {
        intent: rule.intent,
        complexity: isMultiStep ? "multi_step" : "simple",
        suggestedAgent: rule.agent,
        steps: [
          `Understand request as ${rule.intent}`,
          approvalHint
            ? "Prepare action and queue for explicit owner approval"
            : `Execute via ${rule.agent} workflow`,
        ],
        requiresApproval: Boolean(approvalHint),
      };
    }
  }

  return {
    intent: "conversation",
    complexity: isMultiStep ? "multi_step" : "simple",
    suggestedAgent: "core",
    steps: ["Respond directly using conversation context and recalled memory"],
    requiresApproval: false,
  };
}

/**
 * Safely validates model-produced JSON plan output with Zod.
 * Returns null if invalid so callers always fail safely to the local classifier.
 */
export function parseTaskPlanJson(rawJson: string): TaskPlan | null {
  try {
    const parsed = JSON.parse(rawJson);
    const result = TaskPlanSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
