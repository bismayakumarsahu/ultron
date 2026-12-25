import { Type, type FunctionDeclaration } from "@google/genai";

export const ULTRON_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "create_task",
    description: "Create a new task or reminder for the owner in persistent storage.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short clear title of the task or reminder" },
        description: { type: Type.STRING, description: "Optional notes" },
        priority: {
          type: Type.STRING,
          enum: ["low", "medium", "high", "critical"],
          description: "Task priority",
        },
        category: { type: Type.STRING, description: "Category like study, work, personal" },
        due_at: { type: Type.STRING, description: "Optional ISO 8601 due/reminder date-time" },
        reminder_at: { type: Type.STRING, description: "Optional ISO 8601 reminder timestamp" },
      },
      required: ["title"],
    },
  },
  {
    name: "list_tasks",
    description: "List the owner's tasks and reminders.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ["pending", "in_progress", "completed", "cancelled"],
          description: "Optional filter by status",
        },
      },
    },
  },
  {
    name: "complete_task",
    description: "Mark an existing task as completed by task ID or matching title.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        task_id: { type: Type.STRING, description: "Exact task ID if known" },
        title_match: { type: Type.STRING, description: "Substring to match task title" },
      },
    },
  },
  {
    name: "save_memory",
    description:
      "Save an important voluntary personal fact, preference, or ongoing project to long-term memory. NEVER save API keys, passwords, tokens, or credit card numbers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: ["profile", "preference", "project", "fact", "command", "reminder", "note"],
        },
        title: { type: Type.STRING, description: "Short memory label" },
        content: { type: Type.STRING, description: "Concise fact to remember" },
        importance: { type: Type.NUMBER, description: "1 (minor) to 5 (core identity/preference)" },
      },
      required: ["category", "title", "content"],
    },
  },
  {
    name: "search_memories",
    description: "Search long-term memories by keyword.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Search term" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_calendar_events",
    description: "Retrieve upcoming events and Google Meet links from Google Calendar.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        days_ahead: { type: Type.NUMBER, description: "Number of days ahead to inspect (default 7)" },
      },
    },
  },
  {
    name: "create_calendar_event",
    description: "Queue a Google Calendar event/meeting creation (requires owner confirmation before sending invites or creating).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        start_iso: { type: Type.STRING, description: "ISO 8601 start timestamp with timezone offset" },
        end_iso: { type: Type.STRING, description: "ISO 8601 end timestamp with timezone offset" },
        attendees: { type: Type.ARRAY, items: { type: Type.STRING } },
        add_meet_link: { type: Type.BOOLEAN },
      },
      required: ["title", "start_iso", "end_iso"],
    },
  },
  {
    name: "summarize_emails",
    description: "Read recent authorized Gmail messages and summarize important ones.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Gmail search query, e.g. is:unread or in:inbox" },
        max_results: { type: Type.NUMBER },
      },
    },
  },
  {
    name: "draft_email",
    description: "Create a Gmail draft (safe, does not send).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: { type: Type.STRING },
        subject: { type: Type.STRING },
        body: { type: Type.STRING },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "send_email",
    description: "Queue sending an email via Gmail. Always requires explicit owner confirmation before sending.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: { type: Type.STRING },
        subject: { type: Type.STRING },
        body: { type: Type.STRING },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "search_youtube",
    description: "Search YouTube videos and retrieve real stats.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
        max_results: { type: Type.NUMBER },
      },
      required: ["query"],
    },
  },
  {
    name: "get_youtube_channel_stats",
    description: "Retrieve statistics for the owner's authorized YouTube channel.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "analyze_stock",
    description: "Fetch real live market price, recent trend, and fundamentals for a stock ticker (e.g., AAPL, NVDA, TSLA, RELIANCE.NS, TCS.NS). Research only — never executes trades.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        symbol: { type: Type.STRING, description: "Ticker symbol" },
        range: { type: Type.STRING, enum: ["1mo", "3mo", "6mo", "1y"] },
      },
      required: ["symbol"],
    },
  },
  {
    name: "search_web_news",
    description: "Fetch latest technology news or run a live web search.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Topic or search query" },
        limit: { type: Type.NUMBER },
      },
    },
  },
  {
    name: "laptop_action",
    description: "Run an allowlisted Windows laptop action (system_status, open_app, open_url, or lock_screen). Never runs arbitrary shell commands.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ["system_status", "open_app", "open_url", "lock_screen"],
        },
        target: { type: Type.STRING, description: "App ID (notepad, calculator, vscode, explorer, settings) or https URL" },
      },
      required: ["action"],
    },
  },
];
