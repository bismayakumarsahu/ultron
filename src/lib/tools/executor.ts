import { z } from "zod";
import {
  createMemory,
  createPendingAction,
  createTask,
  deleteMemory,
  deleteTask,
  listMemories,
  listTasks,
  updateTask,
  writeAuditLog,
} from "@/lib/memory/repository";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listUpcomingCalendarEvents,
} from "@/lib/integrations/calendar";
import {
  createEmailDraft,
  listRecentEmails,
  sendEmailConfirmed,
} from "@/lib/integrations/gmail";
import {
  getMyYouTubeChannel,
  searchYouTubeVideos,
} from "@/lib/integrations/youtube";
import { fetchStockData } from "@/lib/integrations/stocks";
import { searchWebAndNews } from "@/lib/integrations/news";
import {
  executeAllowlistedLaptopAction,
  type AllowedLaptopAction,
} from "@/lib/tools/laptop-allowlist";
import type { MemoryCategory, TaskPriority, TaskStatus, ToolExecutionResult } from "@/lib/db/types";

const EmailPayloadSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(10000),
});

const CalendarPayloadSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  start_iso: z.string().min(8),
  end_iso: z.string().min(8),
  attendees: z.array(z.string().email()).optional(),
  add_meet_link: z.boolean().optional(),
});

function isConfigError(msg: string): boolean {
  return (
    msg.toLowerCase().includes("not configured") ||
    msg.toLowerCase().includes("not connected") ||
    msg.toLowerCase().includes("missing") ||
    msg.toLowerCase().includes("authorize it in settings")
  );
}

/**
 * Executes an AI tool call safely. Consequential actions are NOT executed directly;
 * they are persisted into `pending_actions` for explicit owner approval.
 */
export async function executeUltronTool(
  ownerId: string,
  name: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  try {
    switch (name) {
      case "create_task": {
        const title = String(args.title ?? "").trim();
        if (!title) return { ok: false, status: "error", summary: "Task title is required." };
        const task = await createTask(ownerId, {
          title,
          description: args.description ? String(args.description) : null,
          priority: (args.priority as TaskPriority) ?? "medium",
          category: args.category ? String(args.category) : "general",
          due_at: args.due_at ? String(args.due_at) : null,
          reminder_at: args.reminder_at ? String(args.reminder_at) : null,
        });
        await writeAuditLog(ownerId, "create_task", "executed", `Created task: ${task.title}`);
        return { ok: true, status: "executed", summary: `Created task "${task.title}" (${task.priority}).`, data: task };
      }

      case "list_tasks": {
        const status = args.status as TaskStatus | undefined;
        const tasks = await listTasks(ownerId, status);
        return {
          ok: true,
          status: "executed",
          summary: `Retrieved ${tasks.length} task(s).`,
          data: tasks.slice(0, 20),
        };
      }

      case "complete_task": {
        const taskId = args.task_id ? String(args.task_id) : "";
        const match = args.title_match ? String(args.title_match).toLowerCase() : "";
        const tasks = await listTasks(ownerId);
        const found = taskId
          ? tasks.find((t) => t.id === taskId)
          : tasks.find((t) => t.title.toLowerCase().includes(match));
        if (!found) return { ok: false, status: "error", summary: "Matching task not found." };
        const updated = await updateTask(ownerId, found.id, { status: "completed" });
        await writeAuditLog(ownerId, "complete_task", "executed", `Completed task: ${found.title}`);
        return { ok: true, status: "executed", summary: `Marked "${found.title}" as completed.`, data: updated };
      }

      case "save_memory": {
        const category = (String(args.category ?? "fact") as MemoryCategory);
        const title = String(args.title ?? "").trim();
        const content = String(args.content ?? "").trim();
        const importance = Number(args.importance ?? 3);
        const mem = await createMemory(ownerId, {
          category,
          title,
          content,
          importance,
          source: "conversation",
        });
        await writeAuditLog(ownerId, "save_memory", "executed", `Saved memory: ${mem.title}`);
        return { ok: true, status: "executed", summary: `Saved to memory: "${mem.title}".`, data: mem };
      }

      case "search_memories": {
        const query = String(args.query ?? "");
        const results = await listMemories(ownerId, { search: query });
        return {
          ok: true,
          status: "executed",
          summary: `Found ${results.length} matching memor${results.length === 1 ? "y" : "ies"}.`,
          data: results.slice(0, 12),
        };
      }

      case "get_calendar_events": {
        const days = Math.min(30, Math.max(1, Number(args.days_ahead ?? 7)));
        const events = await listUpcomingCalendarEvents(ownerId, days, 20);
        return {
          ok: true,
          status: "executed",
          summary: `Retrieved ${events.length} upcoming Google Calendar event(s).`,
          data: events,
        };
      }

      case "create_calendar_event": {
        const parsed = CalendarPayloadSchema.safeParse(args);
        if (!parsed.success) {
          return {
            ok: false,
            status: "error",
            summary: `Invalid event fields: ${parsed.error.message}`,
          };
        }
        const pending = await createPendingAction(ownerId, {
          action_type: "create_calendar_event",
          summary: `Create Calendar event "${parsed.data.title}" (${parsed.data.start_iso})`,
          payload: parsed.data,
          risk_level: parsed.data.attendees?.length ? "high" : "medium",
        });
        return {
          ok: true,
          status: "confirmation_required",
          summary: `Queued Calendar event "${parsed.data.title}" for your approval.`,
          pendingAction: pending,
        };
      }

      case "summarize_emails": {
        const emails = await listRecentEmails(ownerId, {
          query: args.query ? String(args.query) : "in:inbox",
          maxResults: Math.min(15, Math.max(1, Number(args.max_results ?? 10))),
        });
        return {
          ok: true,
          status: "executed",
          summary: `Fetched ${emails.length} authorized email(s) from Gmail.`,
          data: emails,
        };
      }

      case "draft_email": {
        const parsed = EmailPayloadSchema.safeParse(args);
        if (!parsed.success) {
          return { ok: false, status: "error", summary: `Invalid draft fields: ${parsed.error.message}` };
        }
        const draft = await createEmailDraft(ownerId, parsed.data);
        await writeAuditLog(ownerId, "draft_email", "executed", draft.message);
        return { ok: true, status: "executed", summary: draft.message, data: draft };
      }

      case "send_email": {
        const parsed = EmailPayloadSchema.safeParse(args);
        if (!parsed.success) {
          return { ok: false, status: "error", summary: `Invalid email fields: ${parsed.error.message}` };
        }
        const pending = await createPendingAction(ownerId, {
          action_type: "send_email",
          summary: `Send email to ${parsed.data.to}: "${parsed.data.subject}"`,
          payload: parsed.data,
          risk_level: "high",
        });
        return {
          ok: true,
          status: "confirmation_required",
          summary: `Email to ${parsed.data.to} queued for explicit owner confirmation. Nothing has been sent yet.`,
          pendingAction: pending,
        };
      }

      case "search_youtube": {
        const query = String(args.query ?? "").trim();
        if (!query) return { ok: false, status: "error", summary: "YouTube search query required." };
        const videos = await searchYouTubeVideos(
          ownerId,
          query,
          Math.min(10, Math.max(1, Number(args.max_results ?? 6)))
        );
        return {
          ok: true,
          status: "executed",
          summary: `Found ${videos.length} YouTube video(s) for "${query}".`,
          data: videos,
        };
      }

      case "get_youtube_channel_stats": {
        const channel = await getMyYouTubeChannel(ownerId);
        if (!channel) {
          return { ok: true, status: "executed", summary: "No YouTube channel found for this Google account.", data: null };
        }
        return {
          ok: true,
          status: "executed",
          summary: `Retrieved stats for YouTube channel "${channel.title}".`,
          data: channel,
        };
      }

      case "analyze_stock": {
        const symbol = String(args.symbol ?? "").trim();
        const range = (["1mo", "3mo", "6mo", "1y"].includes(String(args.range))
          ? String(args.range)
          : "3mo") as "1mo" | "3mo" | "6mo" | "1y";
        const stock = await fetchStockData(symbol, range);
        return {
          ok: true,
          status: "executed",
          summary: `Retrieved live market data for ${stock.symbol} (${stock.price} ${stock.currency}).`,
          data: {
            ...stock,
            history: stock.history.slice(-15),
          },
        };
      }

      case "search_web_news": {
        const news = await searchWebAndNews(
          args.query ? String(args.query) : undefined,
          Math.min(10, Math.max(1, Number(args.limit ?? 8)))
        );
        return {
          ok: true,
          status: "executed",
          summary: `Fetched ${news.articles.length} item(s) via ${news.provider}.`,
          data: news,
        };
      }

      case "laptop_action": {
        const action = String(args.action ?? "") as AllowedLaptopAction;
        const target = args.target ? String(args.target) : undefined;
        if (action === "lock_screen") {
          const pending = await createPendingAction(ownerId, {
            action_type: "laptop_lock_screen",
            summary: "Lock Windows workstation",
            payload: { action: "lock_screen" },
            risk_level: "high",
          });
          return {
            ok: true,
            status: "confirmation_required",
            summary: "Queued Windows lock action for confirmation.",
            pendingAction: pending,
          };
        }
        const res = await executeAllowlistedLaptopAction(action, target);
        await writeAuditLog(ownerId, `laptop_${action}`, res.ok ? "executed" : "blocked", res.message);
        return {
          ok: res.ok,
          status: res.ok ? "executed" : isConfigError(res.message) || res.message.includes("disabled") ? "not_configured" : "error",
          summary: res.message,
          data: res.data,
        };
      }

      default:
        return { ok: false, status: "error", summary: `Unknown tool: ${name}` };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: isConfigError(message) ? "not_configured" : "error",
      summary: message,
      error: message,
    };
  }
}

/**
 * Executes a previously queued PendingAction AFTER the owner explicitly clicks Approve.
 */
export async function executeApprovedPendingAction(
  ownerId: string,
  actionType: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result: Record<string, unknown> }> {
  switch (actionType) {
    case "send_email": {
      const parsed = EmailPayloadSchema.parse(payload);
      const sent = await sendEmailConfirmed(ownerId, parsed);
      await writeAuditLog(ownerId, "send_email", "executed", sent.message);
      return { ok: true, result: sent };
    }
    case "create_calendar_event": {
      const parsed = CalendarPayloadSchema.parse(payload);
      const ev = await createCalendarEvent(ownerId, {
        title: parsed.title,
        description: parsed.description,
        startIso: parsed.start_iso,
        endIso: parsed.end_iso,
        attendees: parsed.attendees,
        addMeetLink: parsed.add_meet_link,
      });
      await writeAuditLog(ownerId, "create_calendar_event", "executed", `Created event: ${ev.title}`);
      return { ok: true, result: { event: ev, message: `Created Google Calendar event "${ev.title}".` } };
    }
    case "delete_calendar_event": {
      const eventId = String(payload.eventId ?? "");
      await deleteCalendarEvent(ownerId, eventId);
      await writeAuditLog(ownerId, "delete_calendar_event", "executed", `Deleted event ${eventId}`);
      return { ok: true, result: { message: "Calendar event deleted." } };
    }
    case "delete_memory": {
      const id = String(payload.id ?? "");
      const ok = await deleteMemory(ownerId, id);
      await writeAuditLog(ownerId, "delete_memory", ok ? "executed" : "not_found", `Deleted memory ${id}`);
      return { ok, result: { message: ok ? "Memory permanently deleted." : "Memory not found." } };
    }
    case "delete_task": {
      const id = String(payload.id ?? "");
      const ok = await deleteTask(ownerId, id);
      await writeAuditLog(ownerId, "delete_task", ok ? "executed" : "not_found", `Deleted task ${id}`);
      return { ok, result: { message: ok ? "Task deleted." : "Task not found." } };
    }
    case "laptop_lock_screen": {
      const res = await executeAllowlistedLaptopAction("lock_screen");
      await writeAuditLog(ownerId, "laptop_lock_screen", res.ok ? "executed" : "failed", res.message);
      return { ok: res.ok, result: { message: res.message } };
    }
    default:
      return { ok: false, result: { message: `Unsupported pending action type: ${actionType}` } };
  }
}
