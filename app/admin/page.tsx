"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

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

const EMPTY_CONTENT: AdminContent = {
  ai_context: "",
  contacts: EMPTY_CONTACTS,
  announcements: [],
  fee_updates: "",
  school_info_updates: "",
  custom_qa: [],
  last_updated: "",
};

const TOKEN_KEY = "nps_admin_token";

const createId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

function normalizeContent(raw: unknown, lastUpdated: string): AdminContent {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_CONTENT, last_updated: lastUpdated };
  }

  const data = raw as Partial<AdminContent>;
  const contactsRaw = (data.contacts && typeof data.contacts === "object"
    ? data.contacts
    : {}) as Partial<Contacts>;

  return {
    ai_context: typeof data.ai_context === "string" ? data.ai_context : "",
    contacts: {
      phone: typeof contactsRaw.phone === "string" ? contactsRaw.phone : "",
      email: typeof contactsRaw.email === "string" ? contactsRaw.email : "",
      location:
        typeof contactsRaw.location === "string" ? contactsRaw.location : "",
      website:
        typeof contactsRaw.website === "string" ? contactsRaw.website : "",
    },
    announcements: Array.isArray(data.announcements)
      ? (data.announcements as Announcement[])
      : [],
    fee_updates: typeof data.fee_updates === "string" ? data.fee_updates : "",
    school_info_updates:
      typeof data.school_info_updates === "string" ? data.school_info_updates : "",
    custom_qa: Array.isArray(data.custom_qa) ? (data.custom_qa as QAPair[]) : [],
    last_updated:
      typeof data.last_updated === "string" && data.last_updated
        ? data.last_updated
        : lastUpdated,
  };
}

function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <Link href="/" className="brand">
          <span className="brand__logo">
            <Image
              src="/logo.png"
              alt="Nepal Police School crest"
              width={44}
              height={44}
              priority
            />
          </span>
          <span className="brand__text">
            <span className="brand__name">Admin Console</span>
            <span className="brand__sub">Manage live assistant updates</span>
          </span>
        </Link>
        <nav className="topbar__nav" aria-label="Primary">
          {children}
          <Link href="/" className="btn btn-outline">
            ← Back to chat
          </Link>
        </nav>
      </div>
    </header>
  );
}

export default function AdminPage() {
  // --- Auth state ---
  const [token, setToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [username, setUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  const ensureSeed = useMutation(api.auth.ensure_admin_seed);
  const ensureContextSeed = useMutation(api.admin.ensure_context_seed);
  const login = useMutation(api.auth.login);
  const logout = useMutation(api.auth.logout);
  const session = useQuery(
    api.auth.verify_session,
    token ? { token } : "skip",
  );

  // Load any stored token, seed the admin user + AI context (once), then
  // mark auth ready so the dashboard reads already-seeded content.
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const stored =
        typeof window !== "undefined"
          ? window.localStorage.getItem(TOKEN_KEY)
          : null;
      if (!cancelled) setToken(stored);
      try {
        await ensureSeed({});
      } catch {
        /* ignore */
      }
      try {
        await ensureContextSeed({});
      } catch {
        /* ignore */
      }
      if (!cancelled) setAuthReady(true);
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [ensureSeed, ensureContextSeed]);

  // Drop an invalid/expired token.
  useEffect(() => {
    if (token && session && !session.valid) {
      window.localStorage.removeItem(TOKEN_KEY);
      setToken(null);
    }
  }, [token, session]);

  const authed = Boolean(token && session?.valid);
  const verifying = Boolean(token) && session === undefined;

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    if (loginPending) return;

    setLoginPending(true);
    setLoginError(null);
    try {
      const result = await login({
        username: username.trim(),
        password: loginPassword,
      });
      window.localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setLoginPassword("");
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : "Unable to sign in.",
      );
    } finally {
      setLoginPending(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await logout({ token });
      } catch {
        /* ignore */
      }
    }
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
  };

  // --- Loading gate ---
  if (!authReady || verifying) {
    return (
      <div className="site">
        <TopBar />
        <div className="auth-loading">
          <span className="spinner" aria-hidden="true" />
          <span>Checking your session…</span>
        </div>
      </div>
    );
  }

  // --- Login gate ---
  if (!authed) {
    return (
      <div className="site">
        <TopBar />
        <main className="auth">
          <div className="auth-card">
            <span className="auth-card__icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm3 8H9V7a3 3 0 0 1 6 0v3Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div>
              <h1 className="auth-card__title">Admin sign in</h1>
              <p className="card-note">
                Enter your admin username and password to manage live updates.
              </p>
            </div>
            <form className="auth-form" onSubmit={handleLogin}>
              <div className="field-group">
                <label htmlFor="username" className="field-label">
                  Username
                </label>
                <input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="admin"
                  autoComplete="username"
                  className="field"
                  aria-invalid={Boolean(loginError)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="password" className="field-label">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="field"
                  aria-invalid={Boolean(loginError)}
                  aria-describedby={loginError ? "loginError" : undefined}
                />
              </div>
              {loginError ? (
                <p className="field-error" id="loginError">
                  {loginError}
                </p>
              ) : null}
              <button
                type="submit"
                className="btn btn-primary btn-block"
                data-state={loginPending ? "loading" : undefined}
                disabled={
                  loginPending ||
                  username.trim().length === 0 ||
                  loginPassword.length === 0
                }
              >
                <span>{loginPending ? "Signing in…" : "Sign in"}</span>
                {loginPending ? (
                  <span className="spinner" aria-hidden="true" />
                ) : null}
              </button>
            </form>
          </div>
        </main>
        <footer className="foot">
          <span>NPS Assistant Admin · Nepal Police School, Garuda-8, Rautahat</span>
          <span className="foot-credit">Created By Abhimanyu Yadav</span>
        </footer>
      </div>
    );
  }

  return (
    <Dashboard
      token={token as string}
      username={session?.username}
      onLogout={handleLogout}
    />
  );
}

type TabKey =
  | "overview"
  | "context"
  | "contacts"
  | "announcements"
  | "faqs"
  | "security";

const TABS: { key: TabKey; label: string; icon: string; desc: string }[] = [
  {
    key: "overview",
    label: "Overview",
    icon: "▦",
    desc: "A snapshot of everything the assistant currently knows.",
  },
  {
    key: "context",
    label: "AI Context",
    icon: "❖",
    desc: "The assistant's base knowledge, sent on every message.",
  },
  {
    key: "contacts",
    label: "Contacts",
    icon: "✆",
    desc: "Shown on the home page and used as the assistant's fallback.",
  },
  {
    key: "announcements",
    label: "Announcements",
    icon: "◈",
    desc: "Broadcast notices shown to users and shared by the assistant.",
  },
  {
    key: "faqs",
    label: "FAQs",
    icon: "?",
    desc: "Question and answer pairs the assistant answers word-for-word.",
  },
  {
    key: "security",
    label: "Security",
    icon: "🔒",
    desc: "Change your admin account password.",
  },
];

function truncate(text: string, max = 64) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max)}…`;
}

function Dashboard({
  token,
  username,
  onLogout,
}: {
  token: string;
  username?: string;
  onLogout: () => void;
}) {
  const admin = useQuery(api.admin.get_admin_content);
  const saveContent = useMutation(api.admin.save_admin_content);

  const [content, setContent] = useState<AdminContent>(EMPTY_CONTENT);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<TabKey>("overview");
  // Editing modal: which row is open, by kind + id.
  const [editing, setEditing] = useState<
    { kind: "ann" | "qa"; id: string } | null
  >(null);

  useEffect(() => {
    if (!admin || hydrated) {
      return;
    }
    setContent(normalizeContent(admin.content, admin.last_updated));
    setHydrated(true);
  }, [admin, hydrated]);

  // Single mutator that also flags unsaved changes.
  const mutate = (updater: (prev: AdminContent) => AdminContent) => {
    setContent(updater);
    setDirty(true);
    if (status === "saved") setStatus("idle");
  };

  const updateAnnouncement = (id: string, patch: Partial<Announcement>) =>
    mutate((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === id ? { ...a, ...patch } : a,
      ),
    }));

  const updateQa = (id: string, patch: Partial<QAPair>) =>
    mutate((prev) => ({
      ...prev,
      custom_qa: prev.custom_qa.map((q) =>
        q.id === id ? { ...q, ...patch } : q,
      ),
    }));

  const addAnnouncement = () => {
    const id = createId("ann");
    mutate((prev) => ({
      ...prev,
      announcements: [
        ...prev.announcements,
        { id, title: "", content: "", priority: "normal", date: "" },
      ],
    }));
    setEditing({ kind: "ann", id });
  };

  const addQa = () => {
    const id = createId("qa");
    mutate((prev) => ({
      ...prev,
      custom_qa: [...prev.custom_qa, { id, question: "", answer: "" }],
    }));
    setEditing({ kind: "qa", id });
  };

  const removeAnnouncement = (id: string) =>
    mutate((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== id),
    }));

  const removeQa = (id: string) =>
    mutate((prev) => ({
      ...prev,
      custom_qa: prev.custom_qa.filter((q) => q.id !== id),
    }));

  const handleSave = async () => {
    setStatus("saving");
    setError(null);
    try {
      const result = await saveContent({ token, content });
      setContent((prev) => ({ ...prev, last_updated: result.last_updated }));
      setStatus("saved");
      setDirty(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Save failed.";
      setError(message);
      setStatus("error");
    }
  };

  const lastUpdatedLabel = useMemo(() => {
    if (!content.last_updated) {
      return "Not saved yet";
    }
    return `Last saved ${new Date(content.last_updated).toLocaleString()}`;
  }, [content.last_updated]);

  const stats = useMemo(() => {
    const urgent = content.announcements.filter(
      (a) => a.priority === "urgent",
    ).length;
    const contactsFilled = Object.values(content.contacts).filter((v) =>
      v.trim(),
    ).length;
    return {
      announcements: content.announcements.length,
      urgent,
      faqs: content.custom_qa.length,
      contextChars: content.ai_context.length,
      contactsFilled,
    };
  }, [content]);

  const saveState =
    status === "saving"
      ? "loading"
      : status === "saved"
        ? "success"
        : status === "error"
          ? "error"
          : undefined;
  const saveLabel =
    status === "saving"
      ? "Saving…"
      : !dirty && status === "saved"
        ? "Saved ✓"
        : "Save & publish";

  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];

  const editingAnn =
    editing?.kind === "ann"
      ? content.announcements.find((a) => a.id === editing.id) ?? null
      : null;
  const editingQaItem =
    editing?.kind === "qa"
      ? content.custom_qa.find((q) => q.id === editing.id) ?? null
      : null;

  return (
    <div className="site">
      <TopBar>
        <span className="session-chip" title="Signed in">
          👤 {username ?? "admin"}
        </span>
        <button type="button" onClick={onLogout} className="btn btn-ghost">
          Log out
        </button>
      </TopBar>

      <div className="admin-shell">
        <aside className="admin-nav" aria-label="Admin sections">
          <p className="admin-nav__label">Manage</p>
          {TABS.map((t) => {
            const badge =
              t.key === "announcements"
                ? stats.announcements
                : t.key === "faqs"
                  ? stats.faqs
                  : null;
            return (
              <button
                key={t.key}
                type="button"
                className={`admin-nav__item ${tab === t.key ? "is-active" : ""}`}
                onClick={() => setTab(t.key)}
                aria-current={tab === t.key}
              >
                <span className="admin-nav__icon" aria-hidden="true">
                  {t.icon}
                </span>
                <span>{t.label}</span>
                {badge && badge > 0 ? (
                  <span className="admin-nav__badge">{badge}</span>
                ) : null}
              </button>
            );
          })}
        </aside>

        <main className="admin-content">
          <header className="admin-bar">
            <div className="admin-bar__head">
              <h1 className="admin-bar__title">{activeTab.label}</h1>
              <p className="admin-bar__desc">{activeTab.desc}</p>
            </div>
            <div className="admin-bar__actions">
              <span
                className={`save-status ${
                  dirty ? "is-dirty" : status === "saved" ? "is-saved" : ""
                }`}
              >
                {dirty
                  ? "● Unsaved changes"
                  : status === "saved"
                    ? "✓ All changes saved"
                    : lastUpdatedLabel}
              </span>
              <button
                type="button"
                onClick={handleSave}
                className="btn btn-primary"
                data-state={saveState}
                disabled={status === "saving" || (!dirty && status !== "error")}
              >
                <span>{saveLabel}</span>
                {status === "saving" ? (
                  <span className="spinner" aria-hidden="true" />
                ) : null}
              </button>
            </div>
          </header>

          {error ? (
            <div className="admin-alert" role="alert">
              {error}
            </div>
          ) : null}

          <div className="admin-panel">
            {tab === "overview" ? (
              <div className="stack">
                <div className="stat-grid">
                  <button
                    type="button"
                    className="stat"
                    onClick={() => setTab("announcements")}
                  >
                    <span className="stat__value">{stats.announcements}</span>
                    <span className="stat__label">Announcements</span>
                  </button>
                  <button
                    type="button"
                    className="stat"
                    onClick={() => setTab("announcements")}
                  >
                    <span className="stat__value stat__value--alert">
                      {stats.urgent}
                    </span>
                    <span className="stat__label">Urgent</span>
                  </button>
                  <button
                    type="button"
                    className="stat"
                    onClick={() => setTab("faqs")}
                  >
                    <span className="stat__value">{stats.faqs}</span>
                    <span className="stat__label">FAQs</span>
                  </button>
                  <button
                    type="button"
                    className="stat"
                    onClick={() => setTab("context")}
                  >
                    <span className="stat__value">
                      {(stats.contextChars / 1000).toFixed(1)}k
                    </span>
                    <span className="stat__label">Context chars</span>
                  </button>
                  <button
                    type="button"
                    className="stat"
                    onClick={() => setTab("contacts")}
                  >
                    <span className="stat__value">{stats.contactsFilled}/4</span>
                    <span className="stat__label">Contacts set</span>
                  </button>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Section</th>
                        <th>Status</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          key: "context" as TabKey,
                          name: "AI knowledge context",
                          ok: stats.contextChars > 0,
                          note: `${stats.contextChars.toLocaleString()} characters`,
                        },
                        {
                          key: "contacts" as TabKey,
                          name: "Quick contacts",
                          ok: stats.contactsFilled > 0,
                          note: `${stats.contactsFilled} of 4 fields filled`,
                        },
                        {
                          key: "announcements" as TabKey,
                          name: "Announcements",
                          ok: stats.announcements > 0,
                          note: `${stats.announcements} item(s), ${stats.urgent} urgent`,
                        },
                        {
                          key: "faqs" as TabKey,
                          name: "FAQs",
                          ok: stats.faqs > 0,
                          note: `${stats.faqs} pair(s)`,
                        },
                      ].map((row) => (
                        <tr key={row.key}>
                          <td className="td-strong">{row.name}</td>
                          <td>
                            <span
                              className={`dot-status ${row.ok ? "is-ok" : "is-empty"}`}
                            >
                              <span className="dot" aria-hidden="true" />
                              {row.note}
                            </span>
                          </td>
                          <td className="td-actions">
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => setTab(row.key)}
                            >
                              Manage →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {tab === "context" ? (
              <div className="stack">
                <p className="card-note">
                  This is the assistant&apos;s base knowledge — who it is, the
                  school facts, language rule, and behaviour. Edit it freely, or
                  clear it to remove the base context entirely. Announcements
                  and FAQs are always appended on top of this.
                </p>
                <textarea
                  value={content.ai_context}
                  onChange={(event) =>
                    mutate((prev) => ({
                      ...prev,
                      ai_context: event.target.value,
                    }))
                  }
                  placeholder="Describe who the assistant is and everything it should know about the school…"
                  rows={22}
                  className="field field-textarea field-context"
                />
                <div className="item-head">
                  <span className="status-line">
                    {content.ai_context.length.toLocaleString()} characters
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mutate((prev) => ({ ...prev, ai_context: "" }))
                    }
                    className="btn btn-ghost btn-danger"
                    disabled={content.ai_context.length === 0}
                  >
                    Clear context
                  </button>
                </div>
              </div>
            ) : null}

            {tab === "contacts" ? (
              <div className="stack">
                <p className="card-note">
                  These details appear in the &ldquo;Quick contacts&rdquo; card
                  on the public page, and the assistant shares them when an
                  answer isn&apos;t in the context. Leave a field blank to hide
                  that row.
                </p>
                <div className="form-grid-2">
                  {(
                    [
                      ["phone", "Phone", "+977 985-5043532"],
                      ["email", "Email", "npsprincipal24@gmail.com"],
                      ["location", "Location", "Garuda-8, Rautahat"],
                      ["website", "Website", "npsrautahat.edu.np"],
                    ] as const
                  ).map(([key, label, placeholder]) => (
                    <div className="field-group" key={key}>
                      <label htmlFor={`contact-${key}`} className="field-label">
                        {label}
                      </label>
                      <input
                        id={`contact-${key}`}
                        value={content.contacts[key]}
                        onChange={(event) =>
                          mutate((prev) => ({
                            ...prev,
                            contacts: {
                              ...prev.contacts,
                              [key]: event.target.value,
                            },
                          }))
                        }
                        placeholder={placeholder}
                        className="field"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {tab === "announcements" ? (
              <div className="stack">
                <div className="panel-toolbar">
                  <span className="status-line">
                    {stats.announcements} announcement(s) · {stats.urgent}{" "}
                    urgent
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={addAnnouncement}
                  >
                    + New announcement
                  </button>
                </div>

                {content.announcements.length === 0 ? (
                  <p className="empty">
                    No announcements yet. Create one to broadcast it through the
                    assistant and on the home page.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Priority</th>
                          <th>Title</th>
                          <th>Date</th>
                          <th>Message</th>
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {content.announcements.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <span
                                className={`pill ${
                                  item.priority === "urgent"
                                    ? "pill--urgent"
                                    : "pill--normal"
                                }`}
                              >
                                {item.priority === "urgent"
                                  ? "● Urgent"
                                  : "Normal"}
                              </span>
                            </td>
                            <td className="td-strong">
                              {item.title || (
                                <span className="td-muted">Untitled</span>
                              )}
                            </td>
                            <td className="td-muted">{item.date || "—"}</td>
                            <td className="td-muted">
                              {item.content ? (
                                truncate(item.content)
                              ) : (
                                <span className="td-muted">No message</span>
                              )}
                            </td>
                            <td className="td-actions">
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() =>
                                  setEditing({ kind: "ann", id: item.id })
                                }
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-danger"
                                onClick={() => removeAnnouncement(item.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}

            {tab === "faqs" ? (
              <div className="stack">
                <div className="panel-toolbar">
                  <span className="status-line">{stats.faqs} FAQ pair(s)</span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={addQa}
                  >
                    + New FAQ
                  </button>
                </div>

                {content.custom_qa.length === 0 ? (
                  <p className="empty">
                    No FAQs yet. Add question/answer pairs the assistant should
                    answer word-for-word.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Question</th>
                          <th>Answer</th>
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {content.custom_qa.map((item) => (
                          <tr key={item.id}>
                            <td className="td-strong">
                              {item.question || (
                                <span className="td-muted">No question</span>
                              )}
                            </td>
                            <td className="td-muted">
                              {item.answer ? (
                                truncate(item.answer, 80)
                              ) : (
                                <span className="td-muted">No answer</span>
                              )}
                            </td>
                            <td className="td-actions">
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() =>
                                  setEditing({ kind: "qa", id: item.id })
                                }
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-danger"
                                onClick={() => removeQa(item.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}

            {tab === "security" ? <SecurityPanel token={token} /> : null}
          </div>
        </main>
      </div>

      {editingAnn ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit announcement"
          onClick={() => setEditing(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h3 className="modal__title">Edit announcement</h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditing(null)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="modal__body">
              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="m-ann-title">
                    Title
                  </label>
                  <input
                    id="m-ann-title"
                    className="field"
                    value={editingAnn.title}
                    onChange={(e) =>
                      updateAnnouncement(editingAnn.id, {
                        title: e.target.value,
                      })
                    }
                    placeholder="e.g. Winter break schedule"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="m-ann-date">
                    Date
                  </label>
                  <input
                    id="m-ann-date"
                    type="date"
                    className="field field-date"
                    value={editingAnn.date}
                    onChange={(e) =>
                      updateAnnouncement(editingAnn.id, { date: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="m-ann-priority">
                  Priority
                </label>
                <select
                  id="m-ann-priority"
                  className="field"
                  value={editingAnn.priority}
                  onChange={(e) =>
                    updateAnnouncement(editingAnn.id, {
                      priority: e.target.value as "normal" | "urgent",
                    })
                  }
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="m-ann-content">
                  Message
                </label>
                <textarea
                  id="m-ann-content"
                  className="field field-textarea"
                  rows={5}
                  value={editingAnn.content}
                  onChange={(e) =>
                    updateAnnouncement(editingAnn.id, {
                      content: e.target.value,
                    })
                  }
                  placeholder="What should the assistant tell users?"
                />
              </div>
            </div>
            <div className="modal__foot">
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                onClick={() => {
                  removeAnnouncement(editingAnn.id);
                  setEditing(null);
                }}
              >
                Delete
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setEditing(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editingQaItem ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit FAQ"
          onClick={() => setEditing(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h3 className="modal__title">Edit FAQ</h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditing(null)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="modal__body">
              <div className="field-group">
                <label className="field-label" htmlFor="m-qa-q">
                  Question
                </label>
                <input
                  id="m-qa-q"
                  className="field"
                  value={editingQaItem.question}
                  onChange={(e) =>
                    updateQa(editingQaItem.id, { question: e.target.value })
                  }
                  placeholder="What might a user ask?"
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="m-qa-a">
                  Answer
                </label>
                <textarea
                  id="m-qa-a"
                  className="field field-textarea"
                  rows={6}
                  value={editingQaItem.answer}
                  onChange={(e) =>
                    updateQa(editingQaItem.id, { answer: e.target.value })
                  }
                  placeholder="The exact answer to give"
                />
              </div>
            </div>
            <div className="modal__foot">
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                onClick={() => {
                  removeQa(editingQaItem.id);
                  setEditing(null);
                }}
              >
                Delete
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setEditing(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SecurityPanel({ token }: { token: string }) {
  const changePassword = useMutation(api.auth.change_password);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setCurrent("");
    setNext("");
    setConfirm("");
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (status === "saving") return;

    setError(null);
    if (next !== confirm) {
      setError("New password and confirmation do not match.");
      setStatus("error");
      return;
    }
    if (next.length < 6) {
      setError("New password must be at least 6 characters.");
      setStatus("error");
      return;
    }

    setStatus("saving");
    try {
      await changePassword({
        token,
        current_password: current,
        new_password: next,
      });
      reset();
      setStatus("saved");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not change password.",
      );
      setStatus("error");
    }
  };

  return (
    <div className="security-wrap">
      <form className="card security-card" onSubmit={handleSubmit}>
        <p className="card-note">
          Update the password for your admin account. You&apos;ll need your
          current password to confirm. After changing it, any other active
          admin sessions will be signed out.
        </p>

        <div className="field-group">
          <label htmlFor="sec-current" className="field-label">
            Current password
          </label>
          <input
            id="sec-current"
            type="password"
            className="field"
            value={current}
            autoComplete="current-password"
            onChange={(e) => {
              setCurrent(e.target.value);
              if (status !== "idle") setStatus("idle");
            }}
            placeholder="••••••••"
          />
        </div>

        <div className="field-group">
          <label htmlFor="sec-new" className="field-label">
            New password
          </label>
          <input
            id="sec-new"
            type="password"
            className="field"
            value={next}
            autoComplete="new-password"
            onChange={(e) => {
              setNext(e.target.value);
              if (status !== "idle") setStatus("idle");
            }}
            placeholder="At least 6 characters"
          />
        </div>

        <div className="field-group">
          <label htmlFor="sec-confirm" className="field-label">
            Confirm new password
          </label>
          <input
            id="sec-confirm"
            type="password"
            className="field"
            value={confirm}
            autoComplete="new-password"
            onChange={(e) => {
              setConfirm(e.target.value);
              if (status !== "idle") setStatus("idle");
            }}
            placeholder="Re-enter new password"
          />
        </div>

        {error ? <p className="field-error">{error}</p> : null}
        {status === "saved" ? (
          <p className="save-note">✓ Password changed successfully</p>
        ) : null}

        <button
          type="submit"
          className="btn btn-primary"
          data-state={
            status === "saving"
              ? "loading"
              : status === "saved"
                ? "success"
                : status === "error"
                  ? "error"
                  : undefined
          }
          disabled={
            status === "saving" ||
            current.length === 0 ||
            next.length === 0 ||
            confirm.length === 0
          }
        >
          <span>
            {status === "saving" ? "Updating…" : "Update password"}
          </span>
          {status === "saving" ? (
            <span className="spinner" aria-hidden="true" />
          ) : null}
        </button>
      </form>
    </div>
  );
}
