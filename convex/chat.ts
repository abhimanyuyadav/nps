import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const log_chat_event = mutation({
  args: {
    created_at: v.string(),
    user_message: v.string(),
    assistant_response: v.string(),
    used_website: v.boolean(),
    search_website: v.boolean(),
    conversation_history: v.any(),
    usage: v.optional(v.any()),
    model: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("chat_logs", args);
  },
});
