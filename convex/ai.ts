import { action } from "./_generated/server";
import { v } from "convex/values";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { api } from "./_generated/api";

type Announcement = {
  id: string;
  title: string;
  content: string;
  priority: "normal" | "urgent";
  date: string;
};

type QAPair = {
  id: string;
  question: string;
  answer: string;
};

type Contacts = {
  phone: string;
  email: string;
  location: string;
  website: string;
};

type AdminContent = {
  ai_context: string;
  contacts: Contacts;
  announcements: Announcement[];
  fee_updates: string;
  school_info_updates: string;
  custom_qa: QAPair[];
  last_updated: string;
};

const EMPTY_CONTACTS: Contacts = {
  phone: "",
  email: "",
  location: "",
  website: "",
};

const EMPTY_ADMIN_CONTENT: AdminContent = {
  ai_context: "",
  contacts: EMPTY_CONTACTS,
  announcements: [],
  fee_updates: "",
  school_info_updates: "",
  custom_qa: [],
  last_updated: "",
};

function normalizeContacts(raw: unknown): Contacts {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_CONTACTS };
  }
  const data = raw as Partial<Contacts>;
  return {
    phone: typeof data.phone === "string" ? data.phone : "",
    email: typeof data.email === "string" ? data.email : "",
    location: typeof data.location === "string" ? data.location : "",
    website: typeof data.website === "string" ? data.website : "",
  };
}

function normalizeAdminContent(raw: unknown, lastUpdated: string): AdminContent {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_ADMIN_CONTENT, last_updated: lastUpdated };
  }

  const data = raw as Partial<AdminContent>;
  const aiContext = typeof data.ai_context === "string" ? data.ai_context : "";
  const announcements = Array.isArray(data.announcements)
    ? (data.announcements as Announcement[])
    : [];
  const customQa = Array.isArray(data.custom_qa) ? (data.custom_qa as QAPair[]) : [];
  const feeUpdates = typeof data.fee_updates === "string" ? data.fee_updates : "";
  const schoolInfoUpdates =
    typeof data.school_info_updates === "string" ? data.school_info_updates : "";
  const updated = typeof data.last_updated === "string" ? data.last_updated : "";

  return {
    ai_context: aiContext,
    contacts: normalizeContacts(data.contacts),
    announcements,
    fee_updates: feeUpdates,
    school_info_updates: schoolInfoUpdates,
    custom_qa: customQa,
    last_updated: updated || lastUpdated,
  };
}

function buildContactBlock(contacts: Contacts): string {
  const lines: string[] = [];
  if (contacts.phone) lines.push(`- Phone: ${contacts.phone}`);
  if (contacts.email) lines.push(`- Email: ${contacts.email}`);
  if (contacts.location) lines.push(`- Location: ${contacts.location}`);
  if (contacts.website) lines.push(`- Website: ${contacts.website}`);
  return lines.join("\n");
}

function buildGroundingRules(contacts: Contacts): string {
  const contactBlock = buildContactBlock(contacts);
  const contactText = contactBlock
    ? `\n\n## SCHOOL CONTACT DETAILS (use these for the fallback)\n${contactBlock}`
    : "";

  return (
    `## ANSWERING RULES (CRITICAL — FOLLOW EXACTLY)\n` +
    `- Answer ONLY using the information provided in this context (the school knowledge, ` +
    `announcements, fee updates, school info updates, and custom Q&A above/below).\n` +
    `- Do NOT use outside knowledge, do NOT guess, and do NOT make up any facts, ` +
    `numbers, dates, names, or policies.\n` +
    `- If the answer is not clearly present in the provided context, do NOT attempt to ` +
    `answer. Instead, politely tell the user to contact the school office and share the ` +
    `contact details below. Reply in the user's language (Nepali or English).\n` +
    `- Keep the language rule: always respond in the same language the user wrote in.\n` +
    `- FORMAT your reply in clean Markdown: use **bold** for key terms, bullet lists ` +
    `(\`- \`) for multiple items, numbered lists for steps, and short paragraphs. ` +
    `Keep it tidy and easy to read. Do NOT use headings larger than \`###\`, and do ` +
    `NOT wrap the whole reply in a code block.` +
    contactText
  );
}

function buildDynamicContext(content: AdminContent): string {
  const parts: string[] = [];

  const urgent = content.announcements.filter((a) => a.priority === "urgent");
  const normal = content.announcements.filter((a) => a.priority === "normal");

  if (urgent.length > 0) {
    parts.push("## URGENT ANNOUNCEMENTS (SHARE IMMEDIATELY)");
    urgent.forEach((item) => {
      parts.push(`### ${item.title} (${item.date})\n${item.content}`);
    });
  }

  if (normal.length > 0) {
    parts.push("## RECENT ANNOUNCEMENTS");
    normal.forEach((item) => {
      parts.push(`### ${item.title} (${item.date})\n${item.content}`);
    });
  }

  if (content.fee_updates.trim()) {
    parts.push(`## LATEST FEE INFORMATION\n${content.fee_updates.trim()}`);
  }

  if (content.school_info_updates.trim()) {
    parts.push(
      `## UPDATED SCHOOL INFORMATION\n${content.school_info_updates.trim()}`,
    );
  }

  if (content.custom_qa.length > 0) {
    parts.push("## CUSTOM Q&A (USE THESE EXACT ANSWERS)");
    content.custom_qa.forEach((qa) => {
      parts.push(`Q: ${qa.question}\nA: ${qa.answer}`);
    });
  }

  if (parts.length === 0) {
    return "";
  }

  const timestamp = content.last_updated
    ? ` (last updated: ${content.last_updated.slice(0, 10)})`
    : "";

  return (
    `\n\n## LIVE ADMIN UPDATES${timestamp}\n` +
    "The following information was added by school administrators and OVERRIDES any conflicting info above.\n" +
    "Always share these updates with users when relevant.\n\n" +
    parts.join("\n\n")
  );
}

export const chat = action({
  args: {
    message: v.string(),
    history: v.array(
      v.object({
        role: v.union(v.literal("user"), v.literal("assistant")),
        content: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Make sure the base AI context exists in the DB before reading it.
    await ctx.runMutation(api.admin.ensure_context_seed, {});

    const admin = await ctx.runQuery(api.admin.get_admin_content, {});
    const adminContent = normalizeAdminContent(
      admin?.content,
      admin?.last_updated ?? "",
    );

    // System prompt = admin-managed base knowledge + announcements/fees/FAQs,
    // then strict grounding rules with the contact-info fallback.
    const dynamicContext = buildDynamicContext(adminContent);
    const groundingRules = buildGroundingRules(adminContent.contacts);
    const systemPrompt = [
      adminContent.ai_context.trim(),
      dynamicContext.trim(),
      groundingRules,
    ]
      .filter((part) => part.trim().length > 0)
      .join("\n\n");

    const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? "";
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set");
    }

    const modelName = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: systemPrompt,
    });

    const trimmedHistory = args.history.slice(-10);
    const contents = trimmedHistory.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }],
    }));

    contents.push({
      role: "user",
      parts: [{ text: args.message }],
    });

    const result = await model.generateContent({
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 800,
      },
    });

    const reply = result.response.text().trim();
    if (!reply) {
      throw new Error("Gemini returned an empty response");
    }

    const usageMeta = result.response.usageMetadata;
    const usage = usageMeta
      ? {
          prompt_tokens: usageMeta.promptTokenCount ?? 0,
          output_tokens: usageMeta.candidatesTokenCount ?? 0,
          total_tokens: usageMeta.totalTokenCount ?? 0,
        }
      : null;

    await ctx.runMutation(api.chat.log_chat_event, {
      created_at: new Date().toISOString(),
      user_message: args.message,
      assistant_response: reply,
      used_website: false,
      search_website: false,
      conversation_history: trimmedHistory,
      usage,
      model: modelName,
    });

    return { reply, usage, model: modelName };
  },
});

export const generate_reply = action({
  args: {
    system_prompt: v.string(),
    history: v.array(
      v.object({
        role: v.string(),
        content: v.string(),
      }),
    ),
    user_message: v.string(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.GEMINI_API_KEY ?? "";
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY must be set");
    }

    const modelName = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: args.system_prompt,
    });

    const contents = args.history.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }],
    }));
    contents.push({
      role: "user",
      parts: [{ text: args.user_message }],
    });

    const result = await model.generateContent({
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 800,
      },
    });

    const reply = result.response.text().trim();
    const usageMeta = result.response.usageMetadata;
    const usage = usageMeta
      ? {
          prompt_tokens: usageMeta.promptTokenCount ?? 0,
          output_tokens: usageMeta.candidatesTokenCount ?? 0,
          total_tokens: usageMeta.totalTokenCount ?? 0,
        }
      : null;

    return { reply, usage, model: modelName };
  },
});
