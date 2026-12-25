import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/guard";
import { createEmailDraft, listRecentEmails } from "@/lib/integrations/gmail";
import { summarizeEmailsWithGemini } from "@/lib/ai/summarizer";
import { createPendingAction, writeAuditLog } from "@/lib/memory/repository";

export async function GET(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "in:inbox";
    const emails = await listRecentEmails(auth.ownerId, { query, maxResults: 15 });
    return NextResponse.json({ ok: true, connected: true, emails });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gmail fetch failed.";
    const notConnected = msg.toLowerCase().includes("not connected") || msg.toLowerCase().includes("not configured");
    return NextResponse.json(
      { ok: false, connected: !notConnected, error: msg, emails: [] },
      { status: notConnected ? 200 : 500 }
    );
  }
}

const GmailActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("summarize"),
    query: z.string().optional(),
  }),
  z.object({
    action: z.literal("draft"),
    to: z.string().email(),
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(10000),
  }),
  z.object({
    action: z.literal("send"),
    to: z.string().email(),
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(10000),
  }),
]);

export async function POST(req: Request) {
  const auth = await requireOwner();
  if (!auth.ok) return auth.response;

  try {
    const parsed = GmailActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
    }

    if (parsed.data.action === "summarize") {
      const emails = await listRecentEmails(auth.ownerId, {
        query: parsed.data.query || "in:inbox",
        maxResults: 12,
      });
      const summary = await summarizeEmailsWithGemini(emails);
      return NextResponse.json({ ok: true, summary, count: emails.length });
    }

    if (parsed.data.action === "draft") {
      const draft = await createEmailDraft(auth.ownerId, {
        to: parsed.data.to,
        subject: parsed.data.subject,
        body: parsed.data.body,
      });
      await writeAuditLog(auth.ownerId, "draft_email", "executed", draft.message);
      return NextResponse.json({ ok: true, draft });
    }

    // Sending email ALWAYS requires explicit owner confirmation
    const pending = await createPendingAction(auth.ownerId, {
      action_type: "send_email",
      summary: `Send email to ${parsed.data.to}: "${parsed.data.subject}"`,
      payload: {
        to: parsed.data.to,
        subject: parsed.data.subject,
        body: parsed.data.body,
      },
      risk_level: "high",
    });
    return NextResponse.json({
      ok: true,
      status: "confirmation_required",
      message: "Email queued for confirmation. Review and approve it before it is sent.",
      pendingAction: pending,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gmail operation failed." },
      { status: 500 }
    );
  }
}
