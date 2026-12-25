import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "@/lib/integrations/google-oauth";

export interface EmailSummaryDTO {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
}

function getHeader(headers: Array<{ name?: string | null; value?: string | null }> | undefined, name: string): string {
  const found = headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return found?.value ?? "";
}

function encodeRfc2822Email(input: { to: string; subject: string; body: string }): string {
  const lines = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    input.body,
  ];
  return Buffer.from(lines.join("\r\n"), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function listRecentEmails(
  ownerId: string,
  opts?: { query?: string; maxResults?: number }
): Promise<EmailSummaryDTO[]> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const gmail = google.gmail({ version: "v1", auth: client });

  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: opts?.query || "in:inbox",
    maxResults: opts?.maxResults ?? 15,
  });

  const ids = (listRes.data.messages ?? []).map((m) => m.id).filter(Boolean) as string[];
  const emails: EmailSummaryDTO[] = [];

  for (const id of ids) {
    const detail = await gmail.users.messages.get({
      userId: "me",
      id,
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    });
    const headers = detail.data.payload?.headers;
    emails.push({
      id,
      threadId: detail.data.threadId ?? id,
      from: getHeader(headers, "From") || "Unknown Sender",
      to: getHeader(headers, "To"),
      subject: getHeader(headers, "Subject") || "(No Subject)",
      date: getHeader(headers, "Date"),
      snippet: detail.data.snippet ?? "",
      unread: (detail.data.labelIds ?? []).includes("UNREAD"),
    });
  }

  return emails;
}

export async function createEmailDraft(
  ownerId: string,
  input: { to: string; subject: string; body: string }
): Promise<{ draftId: string; message: string }> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const gmail = google.gmail({ version: "v1", auth: client });
  const raw = encodeRfc2822Email(input);

  const res = await gmail.users.drafts.create({
    userId: "me",
    requestBody: {
      message: { raw },
    },
  });

  return {
    draftId: res.data.id ?? "",
    message: `Draft created for ${input.to} ("${input.subject}").`,
  };
}

export async function sendEmailConfirmed(
  ownerId: string,
  input: { to: string; subject: string; body: string }
): Promise<{ messageId: string; message: string }> {
  const { client } = await getAuthorizedGoogleClient(ownerId);
  const gmail = google.gmail({ version: "v1", auth: client });
  const raw = encodeRfc2822Email(input);

  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw },
  });

  return {
    messageId: res.data.id ?? "",
    message: `Email sent to ${input.to} ("${input.subject}").`,
  };
}
