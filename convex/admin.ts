import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { DEFAULT_AI_CONTEXT, DEFAULT_CONTACTS } from "./defaultContext";

const ADMIN_KEY = "singleton";

export const get_admin_content = query({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("admin_content")
      .withIndex("by_key", (q) => q.eq("key", ADMIN_KEY))
      .first();

    if (!existing) {
      return { content: {}, last_updated: "" };
    }

    return {
      content: existing.content ?? {},
      last_updated: existing.last_updated ?? "",
    };
  },
});

/**
 * Seeds defaults into the database the first time each field is missing.
 * `ai_context` and `contacts` are seeded only when they have never been set —
 * if an admin deliberately clears the context to "", that empty value is
 * respected and not re-seeded. Idempotent and safe to call on every load/chat.
 */
export const ensure_context_seed = mutation({
  args: {},
  returns: v.object({ seeded: v.boolean() }),
  handler: async (ctx) => {
    const now = new Date().toISOString();
    const existing = await ctx.db
      .query("admin_content")
      .withIndex("by_key", (q) => q.eq("key", ADMIN_KEY))
      .first();

    if (existing) {
      const content =
        existing.content && typeof existing.content === "object"
          ? (existing.content as Record<string, unknown>)
          : {};

      const patch: Record<string, unknown> = { ...content };
      let changed = false;
      if (typeof content.ai_context !== "string") {
        patch.ai_context = DEFAULT_AI_CONTEXT;
        changed = true;
      }
      if (!content.contacts || typeof content.contacts !== "object") {
        patch.contacts = DEFAULT_CONTACTS;
        changed = true;
      }
      if (!changed) {
        return { seeded: false };
      }
      patch.last_updated = now;
      await ctx.db.patch(existing._id, { content: patch, last_updated: now });
      return { seeded: true };
    }

    await ctx.db.insert("admin_content", {
      key: ADMIN_KEY,
      content: {
        ai_context: DEFAULT_AI_CONTEXT,
        contacts: DEFAULT_CONTACTS,
        last_updated: now,
      },
      last_updated: now,
    });
    return { seeded: true };
  },
});

export const save_admin_content = mutation({
  args: {
    token: v.string(),
    content: v.any(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expires_at < Date.now()) {
      throw new Error("Your session has expired. Please log in again.");
    }

    const now = new Date().toISOString();
    const baseContent =
      args.content && typeof args.content === "object"
        ? (args.content as Record<string, unknown>)
        : {};
    const updatedContent = { ...baseContent, last_updated: now };

    const existing = await ctx.db
      .query("admin_content")
      .withIndex("by_key", (q) => q.eq("key", ADMIN_KEY))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        content: updatedContent,
        last_updated: now,
      });
    } else {
      await ctx.db.insert("admin_content", {
        key: ADMIN_KEY,
        content: updatedContent,
        last_updated: now,
      });
    }

    return { last_updated: now };
  },
});
