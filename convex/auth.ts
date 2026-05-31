import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// Sessions stay valid for 12 hours.
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Creates the admin user in the database (once) from the
 * NPS_ADMIN_USERNAME / NPS_ADMIN_PASSWORD environment variables.
 * Safe to call repeatedly — it is a no-op once a user exists.
 * The login page calls this on mount so credentials live in the DB.
 */
export const ensure_admin_seed = mutation({
  args: {},
  returns: v.object({ seeded: v.boolean() }),
  handler: async (ctx) => {
    const existing = await ctx.db.query("admin_users").first();
    if (existing) {
      return { seeded: false };
    }

    const username = process.env.NPS_ADMIN_USERNAME ?? "admin";
    const password = process.env.NPS_ADMIN_PASSWORD ?? "";
    if (!password) {
      return { seeded: false };
    }

    await ctx.db.insert("admin_users", {
      username,
      password_hash: await hashPassword(password),
      created_at: new Date().toISOString(),
    });
    return { seeded: true };
  },
});

export const login = mutation({
  args: { username: v.string(), password: v.string() },
  returns: v.object({
    token: v.string(),
    username: v.string(),
    expires_at: v.number(),
  }),
  handler: async (ctx, args) => {
    const username = args.username.trim();
    const user = await ctx.db
      .query("admin_users")
      .withIndex("by_username", (q) => q.eq("username", username))
      .first();

    const passwordHash = await hashPassword(args.password);
    if (!user || user.password_hash !== passwordHash) {
      throw new Error("Invalid username or password");
    }

    const token = crypto.randomUUID();
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;

    await ctx.db.insert("admin_sessions", {
      token,
      username: user.username,
      created_at: new Date(now).toISOString(),
      expires_at: expiresAt,
    });

    return { token, username: user.username, expires_at: expiresAt };
  },
});

export const change_password = mutation({
  args: {
    token: v.string(),
    current_password: v.string(),
    new_password: v.string(),
  },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    // 1. Require a valid, unexpired session.
    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (!session || session.expires_at < Date.now()) {
      throw new Error("Your session has expired. Please log in again.");
    }

    // 2. Look up the signed-in user.
    const user = await ctx.db
      .query("admin_users")
      .withIndex("by_username", (q) => q.eq("username", session.username))
      .first();
    if (!user) {
      throw new Error("Account not found.");
    }

    // 3. Verify the current password.
    const currentHash = await hashPassword(args.current_password);
    if (currentHash !== user.password_hash) {
      throw new Error("Current password is incorrect.");
    }

    // 4. Validate the new password.
    if (args.new_password.length < 6) {
      throw new Error("New password must be at least 6 characters.");
    }
    if (args.new_password === args.current_password) {
      throw new Error("New password must be different from the current one.");
    }

    // 5. Update the stored hash.
    await ctx.db.patch(user._id, {
      password_hash: await hashPassword(args.new_password),
    });

    // 6. Invalidate all OTHER sessions for safety; keep the current one.
    const sessions = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token")
      .collect();
    for (const s of sessions) {
      if (s.token !== args.token) {
        await ctx.db.delete(s._id);
      }
    }

    return { ok: true };
  },
});

export const verify_session = query({
  args: { token: v.string() },
  returns: v.object({
    valid: v.boolean(),
    username: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    if (!args.token) {
      return { valid: false };
    }

    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (!session || session.expires_at < Date.now()) {
      return { valid: false };
    }

    return { valid: true, username: session.username };
  },
});

export const logout = mutation({
  args: { token: v.string() },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();

    if (session) {
      await ctx.db.delete(session._id);
    }
    return { ok: true };
  },
});
