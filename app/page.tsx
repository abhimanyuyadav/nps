"use client";

import Link from "next/link";
import Image from "next/image";
import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAction, useQuery } from "convex/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../convex/_generated/api";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type Contacts = {
  phone: string;
  email: string;
  location: string;
  website: string;
};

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

const STARTER_PROMPTS = [
  "Grade 1 admission process",
  "Hostel facilities",
  "School timings",
  "Fee structure guidance",
  "Scholarship eligibility",
];

export default function HomePage() {
  const sendChat = useAction(api.ai.chat);
  const adminContent = useQuery(api.admin.get_admin_content);

  const contacts = useMemo<Contacts>(() => {
    const raw = (adminContent?.content as { contacts?: unknown } | undefined)
      ?.contacts;
    const data = (raw && typeof raw === "object" ? raw : {}) as Partial<Contacts>;
    return {
      phone: typeof data.phone === "string" ? data.phone : "",
      email: typeof data.email === "string" ? data.email : "",
      location: typeof data.location === "string" ? data.location : "",
      website: typeof data.website === "string" ? data.website : "",
    };
  }, [adminContent]);

  const contactRows = useMemo(
    () =>
      (
        [
          ["Phone", contacts.phone],
          ["Email", contacts.email],
          ["Location", contacts.location],
          ["Website", contacts.website],
        ] as const
      ).filter(([, value]) => value.trim().length > 0),
    [contacts],
  );

  const announcements = useMemo<Announcement[]>(() => {
    const raw = (adminContent?.content as { announcements?: unknown } | undefined)
      ?.announcements;
    return Array.isArray(raw) ? (raw as Announcement[]) : [];
  }, [adminContent]);

  const faqs = useMemo<QAPair[]>(() => {
    const raw = (adminContent?.content as { custom_qa?: unknown } | undefined)
      ?.custom_qa;
    return (Array.isArray(raw) ? (raw as QAPair[]) : []).filter(
      (qa) => qa.question?.trim() && qa.answer?.trim(),
    );
  }, [adminContent]);

  const sortedAnnouncements = useMemo(
    () =>
      [...announcements]
        .filter((a) => a.title?.trim() || a.content?.trim())
        .sort((a, b) => {
          if (a.priority === b.priority) return 0;
          return a.priority === "urgent" ? -1 : 1;
        }),
    [announcements],
  );
  const infoTabs = useMemo(
    () =>
      (
        [
          { key: "contacts", label: "Contacts", count: contactRows.length },
          {
            key: "announcements",
            label: "Notices",
            count: sortedAnnouncements.length,
          },
          { key: "faqs", label: "FAQs", count: faqs.length },
        ] as const
      ).filter((t) => t.count > 0),
    [contactRows.length, sortedAnnouncements.length, faqs.length],
  );

  type InfoTabKey = "contacts" | "announcements" | "faqs";
  const [infoTab, setInfoTab] = useState<InfoTabKey>("contacts");

  // Keep the active tab valid as content loads / changes.
  useEffect(() => {
    if (infoTabs.length === 0) return;
    if (!infoTabs.some((t) => t.key === infoTab)) {
      setInfoTab(infoTabs[0].key);
    }
  }, [infoTabs, infoTab]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Namaste! 🙏 I am the NPS Assistant. Ask me about admissions, academics, fees, hostel, or school life — in English or Nepali.",
    },
  ]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages, pending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

  const handleSend = async (event?: FormEvent) => {
    event?.preventDefault();
    if (pending) {
      return;
    }

    const trimmed = input.trim();
    if (!trimmed) {
      return;
    }

    const history = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInput("");
    setPending(true);
    setError(null);

    try {
      const result = await sendChat({
        message: trimmed,
        history,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result.reply,
        },
      ]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to reach NPS Assistant.";
      setError(message);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, I ran into an issue. Please try again in a moment.",
        },
      ]);
    } finally {
      setPending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const helperText = error
    ? error
    : "Press Enter to send • Shift + Enter for a new line.";

  return (
    <div className="site">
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
              <span className="brand__name">NPS Assistant</span>
              <span className="brand__sub">
                Nepal Police School, Garuda, Rautahat
              </span>
            </span>
          </Link>
          <nav className="topbar__nav" aria-label="Primary">
            <span className="badge badge--live">
              <span className="badge__dot" aria-hidden="true" />
              Online
            </span>
            <Link href="/admin" className="btn btn-outline">
              Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="layout">
        <aside className="sidebar">
          <section className="card card--hero">
            <span className="eyebrow">AI Assistant</span>
            <h1 className="hero-title">Answers about NPS, instantly.</h1>
            <p className="hero-lede">
              Ask about admissions, fees, transport, routines, and campus life.
              The assistant replies in the same language as your question —
              English or नेपाली.
            </p>
            <div className="chip-list">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setInput(prompt);
                    textareaRef.current?.focus();
                  }}
                  className="chip"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </section>

          {adminContent === undefined ? (
            <section className="card info-card" aria-hidden="true">
              <div className="info-skeleton">
                <span className="sk sk-line sk-line--sm" />
                <span className="sk sk-line" />
                <span className="sk sk-line" />
                <span className="sk sk-line sk-line--md" />
              </div>
            </section>
          ) : infoTabs.length > 0 ? (
            <section className="card info-card">
              <div className="info-tabs" role="tablist" aria-label="School info">
                {infoTabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={infoTab === t.key}
                    className={`info-tab ${infoTab === t.key ? "is-active" : ""}`}
                    onClick={() => setInfoTab(t.key)}
                  >
                    {t.label}
                    <span className="info-tab__count">{t.count}</span>
                  </button>
                ))}
              </div>

              <div className="info-body" role="tabpanel">
                {infoTab === "contacts" ? (
                  <div className="contact-list">
                    {contactRows.map(([label, value]) => (
                      <div className="contact-row" key={label}>
                        <span>{label}</span>
                        <span className="contact-value">{value}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {infoTab === "announcements" ? (
                  <div className="ann-list">
                    {sortedAnnouncements.map((item) => (
                      <article
                        key={item.id}
                        className={`ann-item ${
                          item.priority === "urgent" ? "ann-item--urgent" : ""
                        }`}
                      >
                        <div className="ann-item__top">
                          <h3 className="ann-item__title">
                            {item.title || "Announcement"}
                          </h3>
                          {item.priority === "urgent" ? (
                            <span className="pill pill--urgent">● Urgent</span>
                          ) : null}
                        </div>
                        {item.date ? (
                          <span className="ann-item__date">{item.date}</span>
                        ) : null}
                        {item.content ? (
                          <p className="ann-item__body">{item.content}</p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                ) : null}

                {infoTab === "faqs" ? (
                  <div className="faq-list">
                    {faqs.map((item) => (
                      <details key={item.id} className="faq">
                        <summary className="faq__q">
                          <span>{item.question}</span>
                          <span className="faq__chevron" aria-hidden="true">
                            +
                          </span>
                        </summary>
                        <p className="faq__a">{item.answer}</p>
                      </details>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </aside>

        <section className="chat" aria-label="Chat with NPS Assistant">
          <div className="chat__head">
            <div className="chat__id">
              <span className="chat__avatar">
                <Image
                  src="/logo.png"
                  alt="Nepal Police School crest"
                  width={44}
                  height={44}
                />
              </span>
              <div>
                <p className="chat__name">NPS Assistant</p>
                <span className="chat__status">
                  <span className="badge__dot" aria-hidden="true" />
                  Bilingual • Online
                </span>
              </div>
            </div>
            <span className="badge">Context-based answers</span>
          </div>

          <div className="chat__feed" ref={feedRef}>
            {messages.map((message, index) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={`${message.role}-${index}`}
                  className={`msg-row ${isUser ? "is-user" : "is-bot"}`}
                >
                  <span
                    className={`msg-avatar ${isUser ? "is-you" : "is-bot"}`}
                    aria-hidden="true"
                  >
                    {isUser ? (
                      "You"
                    ) : (
                      <Image
                        src="/logo.png"
                        alt=""
                        width={32}
                        height={32}
                      />
                    )}
                  </span>
                  <div className={`bubble ${isUser ? "bubble--user" : "bubble--bot"}`}>
                    {isUser ? (
                      message.content
                    ) : (
                      <div className="markdown">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            a: ({ node, ...props }) => (
                              <a
                                {...props}
                                target="_blank"
                                rel="noopener noreferrer"
                              />
                            ),
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {pending ? (
              <div className="msg-row is-bot">
                <span className="msg-avatar is-bot" aria-hidden="true">
                  <Image src="/logo.png" alt="" width={32} height={32} />
                </span>
                <div className="bubble bubble--bot bubble--typing">
                  <span className="typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  Thinking…
                </div>
              </div>
            ) : null}
          </div>

          <form
            onSubmit={handleSend}
            className="composer"
            data-state={error ? "error" : undefined}
          >
            <label htmlFor="chatInput" className="sr-only" style={{ display: "none" }}>
              Your question
            </label>
            <div className="composer__box" data-state={error ? "error" : undefined}>
              <textarea
                id="chatInput"
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about Nepal Police School…"
                rows={1}
                aria-invalid={Boolean(error)}
                aria-describedby="chatHelper"
              />
              <button
                type="submit"
                disabled={pending || input.trim().length === 0}
                className="btn btn-send"
                data-state={pending ? "loading" : undefined}
                aria-label="Send message"
              >
                {pending ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 12L20 4L13 20L11 13L4 12Z"
                      fill="currentColor"
                    />
                  </svg>
                )}
              </button>
            </div>
            <div className="composer__row">
              <p
                className="composer__hint"
                id="chatHelper"
                data-state={error ? "error" : undefined}
              >
                {helperText}
              </p>
            </div>
          </form>
        </section>
      </main>

      <footer className="foot">
        <span>
          NPS Assistant · Nepal Police School, Garuda-8, Rautahat ·
          npsrautahat.edu.np
        </span>
        <span className="foot-credit">Created By Abhimanyu Yadav</span>
      </footer>
    </div>
  );
}
