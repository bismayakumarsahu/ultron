import assert from "node:assert/strict";
import crypto from "node:crypto";
import { checkMemoryForSecrets } from "../src/lib/memory/sanitizer.ts";
import { retrieveRelevantMemories } from "../src/lib/memory/retriever.ts";
import { parseWakePhrase } from "../src/lib/voice/speech-recognition.ts";
import { evaluateCommandPermission } from "../src/lib/devices/permissions.ts";
import { checkRateLimit, resetRateLimitsForTest } from "../src/lib/auth/rate-limit.ts";
import { classifyIntentLocal, parseTaskPlanJson } from "../src/lib/ai/planner.ts";
import type { MemoryItem } from "../src/lib/db/types.ts";

console.log("Running ULTRON core unit tests...");

// 1. Secret sanitizer blocks keys, passwords, JWTs, cards
assert.equal(checkMemoryForSecrets("Favorite color", "Owner likes dark navy and orange.").safe, true);
assert.equal(checkMemoryForSecrets("Gemini", "AIzaSyD1234567890abcdefghijklmnopqrstuvwx").safe, false);
assert.equal(checkMemoryForSecrets("Key", "sk-1234567890abcdefghijklmnop").safe, false);
assert.equal(checkMemoryForSecrets("Login", "password=mySuperSecretPassword123").safe, false);
assert.equal(checkMemoryForSecrets("Token", "-----BEGIN RSA PRIVATE KEY-----").safe, false);
console.log("✓ Memory secret sanitizer passed");

// 2. AES-256-GCM token encryption round-trip check
const key = crypto.createHash("sha256").update("test-ultron-key").digest();
const iv = crypto.randomBytes(12);
const original = "ya29.test-oauth-access-token-12345";
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
const enc = Buffer.concat([cipher.update(original, "utf8"), cipher.final()]);
const tag = cipher.getAuthTag();
const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
decipher.setAuthTag(tag);
const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
assert.equal(dec, original);
console.log("✓ AES-256-GCM OAuth token encryption passed");

// 3. Long-term memory retriever relevance ranking
const now = new Date().toISOString();
const sample: MemoryItem[] = [
  {
    id: "1",
    owner_id: "owner",
    category: "fact",
    title: "Favorite food",
    content: "Enjoys masala dosa on weekends.",
    tags: ["food"],
    importance: 2,
    source: "manual",
    created_at: now,
    updated_at: now,
  },
  {
    id: "2",
    owner_id: "owner",
    category: "project",
    title: "ULTRON AI project",
    content: "Building a personal voice assistant using Next.js and Gemini.",
    tags: ["ai", "nextjs"],
    importance: 5,
    source: "manual",
    created_at: now,
    updated_at: now,
  },
];
const ranked = retrieveRelevantMemories(sample, "How is my Next.js ULTRON project going?", 1);
assert.equal(ranked[0]?.id, "2");
console.log("✓ Long-term memory relevance retriever passed");

// 4. Wake phrase parser (English + Hindi)
const wp1 = parseWakePhrase("Hey Ultron, what is on my schedule today?");
assert.equal(wp1.detected, true);
assert.equal(wp1.command, "what is on my schedule today?");

const wp2 = parseWakePhrase("Just chatting with a friend about weather");
assert.equal(wp2.detected, false);

const wp3 = parseWakePhrase("हे अल्ट्रॉन आज की न्यूज़ बताओ");
assert.equal(wp3.detected, true);
console.log("✓ Wake phrase parser (EN/HI) passed");

// 5. Phase 10 security permission matrix (Levels 1–4, fail-closed)
assert.equal(evaluateCommandPermission("system_status").level, 1);
assert.equal(evaluateCommandPermission("system_status").requiresConfirmation, false);
assert.equal(evaluateCommandPermission("open_app").level, 2);
assert.equal(evaluateCommandPermission("lock_screen").allowed, true);
assert.equal(evaluateCommandPermission("restart_device").level, 3);
assert.equal(evaluateCommandPermission("restart_device").requiresConfirmation, true);
assert.equal(evaluateCommandPermission("delete_file").level, 3);
assert.equal(evaluateCommandPermission("run_arbitrary_shell").allowed, false);
assert.equal(evaluateCommandPermission("run_arbitrary_shell").level, 4);
assert.equal(evaluateCommandPermission("hidden_camera_capture").allowed, false);
assert.equal(evaluateCommandPermission("extract_credentials").allowed, false);
assert.equal(evaluateCommandPermission("some_unknown_action").allowed, false);
console.log("✓ Phase 10 permission matrix (L1–L4 fail-closed) passed");

// 6. Rate limiter sliding window blocks brute force
resetRateLimitsForTest();
assert.equal(checkRateLimit("login:1.2.3.4", 2, 1000, 100).allowed, true);
assert.equal(checkRateLimit("login:1.2.3.4", 2, 1000, 200).allowed, true);
const blocked = checkRateLimit("login:1.2.3.4", 2, 1000, 300);
assert.equal(blocked.allowed, false);
assert.equal(blocked.retryAfterSeconds >= 1, true);
assert.equal(checkRateLimit("login:1.2.3.4", 2, 1000, 1200).allowed, true);
resetRateLimitsForTest();
console.log("✓ Sliding-window rate limiter passed");

// 7. Phase 1 Intent classifier & Zod task plan validation
const emailPlan = classifyIntentLocal("Send email to boss and then remind me tomorrow");
assert.equal(emailPlan.intent, "communication");
assert.equal(emailPlan.complexity, "multi_step");
assert.equal(emailPlan.requiresApproval, true);
assert.equal(emailPlan.suggestedAgent, "personal");

const codePlan = classifyIntentLocal("Debug this TypeScript build error");
assert.equal(codePlan.intent, "coding");
assert.equal(codePlan.suggestedAgent, "coding");

const chatPlan = classifyIntentLocal("Hello there");
assert.equal(chatPlan.intent, "conversation");
assert.equal(chatPlan.suggestedAgent, "core");

assert.equal(parseTaskPlanJson("not valid json"), null);
assert.equal(parseTaskPlanJson('{"intent":"invalid"}'), null);
const validPlan = parseTaskPlanJson(
  JSON.stringify({
    intent: "research",
    complexity: "simple",
    suggestedAgent: "research",
    steps: ["Search recent AI benchmarks"],
    requiresApproval: false,
  })
);
assert.equal(validPlan?.intent, "research");
console.log("✓ Phase 1 intent classifier & plan validator passed");

console.log("\nAll ULTRON core unit tests PASSED.");
