import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  admin_content: defineTable({
    key: v.string(),
    content: v.any(),
    last_updated: v.string(),
  }).index("by_key", ["key"]),
  admin_users: defineTable({
    username: v.string(),
    password_hash: v.string(),
    created_at: v.string(),
  }).index("by_username", ["username"]),
  admin_sessions: defineTable({
    token: v.string(),
    username: v.string(),
    created_at: v.string(),
    expires_at: v.number(),
  }).index("by_token", ["token"]),
  chat_logs: defineTable({
    created_at: v.string(),
    user_message: v.string(),
    assistant_response: v.string(),
    used_website: v.boolean(),
    search_website: v.boolean(),
    conversation_history: v.any(),
    usage: v.optional(v.any()),
    model: v.optional(v.string()),
  }),
});
