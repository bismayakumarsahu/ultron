/**
 * Prevents API keys, passwords, private keys, bearer tokens, and payment
 * card numbers from ever being saved into ULTRON's long-term memory.
 */

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "Google/Gemini API key", regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: "OpenAI/ElevenLabs style secret key", regex: /\bsk[-_][0-9A-Za-z_-]{20,}\b/i },
  { label: "GitHub token", regex: /\bgh[pousr]_[0-9A-Za-z]{24,}\b/ },
  { label: "AWS access key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "Bearer token", regex: /\bbearer\s+[0-9A-Za-z._-]{24,}\b/i },
  { label: "Private key block", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "Explicit password/secret assignment", regex: /\b(password|passwd|api[_\s-]?key|client[_\s-]?secret|access[_\s-]?token|refresh[_\s-]?token|service[_\s-]?role[_\s-]?key)\s*[:=]\s*\S{6,}/i },
  { label: "JWT token", regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { label: "Database connection string with credentials", regex: /\bpostgres(ql)?:\/\/[^:\s]+:[^@\s]+@/i },
  { label: "Credit/Debit card sequence", regex: /\b(?:\d[ -]*?){13,16}\b/ },
];

export interface SanitizeResult {
  safe: boolean;
  reason?: string;
}

export function checkMemoryForSecrets(title: string, content: string): SanitizeResult {
  const combined = `${title}\n${content}`;
  for (const rule of SECRET_PATTERNS) {
    if (rule.regex.test(combined)) {
      return {
        safe: false,
        reason: `Blocked for security: looks like a ${rule.label}. ULTRON never stores credentials, API keys, or payment numbers in long-term memory.`,
      };
    }
  }
  return { safe: true };
}
