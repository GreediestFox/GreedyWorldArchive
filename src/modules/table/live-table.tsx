"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { previewOf } from "@/modules/library/files";
import {
  FIT,
  cleanGrid,
  cleanView,
  initials,
  sameView,
  type ChatMessage,
  type Grid,
  type LiveChoice,
  type LiveContent,
  type LiveSession,
  type PartyMember,
  type Token,
  type View,
} from "@/modules/table/live";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Character } from "@/lib/types";
import { Board, type HpInfo, type Ping, type Tool } from "./board";
import type { Point } from "./pan-zoom";
import { ChatPanel, PartyPanel, ShowPanel } from "./sidebar";
import { useT } from "@/i18n/client";

// How often moves are sent to the table while dragging or panning.
const SEND_EVERY_MS = 120;
const TEXT_PREVIEW_BYTES = 300 * 1024;
const PING_MS = 2600;

type Shown = { content: LiveContent | null; url: string | null; text: string | null };
type Tab = "chat" | "party" | "show";

const keyOf = (s: Pick<LiveSession, "file_id" | "lore_entry_id"> | null) =>
  `${s?.file_id ?? ""}|${s?.lore_entry_id ?? ""}`;

/** Calls `send` at most every SEND_EVERY_MS with the latest value; `flush` sends now. */
function useThrottle<T>(send: (v: T) => void) {
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<T | null>(null);
  const sendRef = useRef(send);
  useLayoutEffect(() => {
    sendRef.current = send;
  });
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return useMemo(() => {
    const fire = () => {
      timer.current = null;
      last.current = Date.now();
      if (latest.current !== null) sendRef.current(latest.current);
    };
    return {
      push(v: T) {
        latest.current = v;
        if (timer.current) return;
        timer.current = setTimeout(fire, Math.max(0, last.current + SEND_EVERY_MS - Date.now()));
      },
      flush(v: T) {
        latest.current = v;
        if (timer.current) clearTimeout(timer.current);
        fire();
      },
    };
  }, []);
}

export function LiveTable({
  campaignId,
  campaignName,
  isGm,
  readOnly = false,
  me,
  party,
  initialSession,
  initialShown,
  initialTokens,
  initialCharacters,
  initialMessages,
  choices,
}: {
  campaignId: string;
  campaignName: string;
  isGm: boolean;
  /** Observer: sees the players' view, changes nothing, not shown as present. */
  readOnly?: boolean;
  me: PartyMember;
  party: PartyMember[];
  initialSession: LiveSession | null;
  initialShown: Shown;
  initialTokens: Token[];
  initialCharacters: Character[];
  initialMessages: ChatMessage[];
  choices: LiveChoice[];
}) {
  const t = useT();
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<LiveSession | null>(initialSession);
  const [shown, setShown] = useState<Shown>(initialShown);
  const [loading, setLoading] = useState(false);
  const [tokens, setTokens] = useState<Token[]>(initialTokens);
  const [characters, setCharacters] = useState<Character[]>(initialCharacters);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [pings, setPings] = useState<Ping[]>([]);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<"connecting" | "live" | "lost">("connecting");
  const [error, setError] = useState<string | null>(null);

  const [tool, setTool] = useState<Tool>("move");
  const [tab, setTab] = useState<Tab>(isGm ? "show" : "chat");
  const [selected, setSelected] = useState<string | null>(null);
  const [toGm, setToGm] = useState(false);
  const [unread, setUnread] = useState(0);

  // The GM's own view, or a player's view once they stop following the GM.
  const [myView, setMyView] = useState<View>(cleanView(initialSession?.view));
  const [follow, setFollow] = useState(true);
  const [shareView, setShareView] = useState(true);
  const view = isGm ? myView : follow ? cleanView(session?.view) : myView;
  const grid = cleanGrid(session?.grid);

  const fileId = session?.file_id ?? null;
  const fileIdRef = useRef(fileId);
  const tabRef = useRef(tab);
  useLayoutEffect(() => {
    fileIdRef.current = fileId;
    tabRef.current = tab;
  });

  const member = useCallback((id: string) => party.find((p) => p.id === id), [party]);
  const flash = useCallback((msg: string) => {
    setError(msg);
    setTimeout(() => setError((e) => (e === msg ? null : e)), 6000);
  }, []);

  // --- Realtime ------------------------------------------------------------
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  useEffect(() => {
    const channel = supabase.channel(`table:${campaignId}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    channelRef.current = channel;
    const mine = `campaign_id=eq.${campaignId}`;

    // Upsert a row by id, ignoring changes older than what we have.
    function merge<T extends { id: string; updated_at?: string }>(list: T[], row: T) {
      const i = list.findIndex((x) => x.id === row.id);
      if (i === -1) return [...list, row];
      if (row.updated_at && list[i].updated_at && row.updated_at < list[i].updated_at!) return list;
      const next = list.slice();
      next[i] = row;
      return next;
    }

    async function catchUp() {
      const [{ data: s }, { data: chars }, { data: chat }] = await Promise.all([
        supabase.from("live_sessions").select("*").eq("campaign_id", campaignId).maybeSingle<LiveSession>(),
        supabase.from("characters").select("*").eq("campaign_id", campaignId).order("name").returns<Character[]>(),
        supabase.from("chat_messages").select("*").eq("campaign_id", campaignId)
          .order("created_at", { ascending: false }).limit(100).returns<ChatMessage[]>(),
      ]);
      setSession(s);
      if (chars) setCharacters(chars);
      if (chat) setMessages(chat.reverse());
      if (s?.file_id) {
        const { data: t } = await supabase.from("tokens").select("*").eq("file_id", s.file_id).returns<Token[]>();
        if (t) setTokens(t);
      }
    }

    channel
      .on("postgres_changes", { event: "*", schema: "public", table: "live_sessions", filter: mine }, (p) => {
        if (p.eventType === "DELETE") setSession(null);
        else setSession(p.new as LiveSession);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tokens", filter: mine }, (p) => {
        const t = p.new as Token;
        if (t.file_id === fileIdRef.current) setTokens((list) => merge(list, t));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tokens", filter: mine }, (p) => {
        const t = p.new as Token;
        if (t.file_id === fileIdRef.current) setTokens((list) => merge(list, t));
      })
      // Realtime can't filter deletes; they only carry the id.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "tokens" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setTokens((list) => list.filter((t) => t.id !== id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: mine }, (p) => {
        const m = p.new as ChatMessage;
        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m].slice(-200)));
        if (tabRef.current !== "chat") setUnread((n) => n + 1);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setMessages((list) => list.filter((m) => m.id !== id));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: mine }, (p) => {
        if (p.eventType === "DELETE") return;
        const c = p.new as Character;
        setCharacters((list) => merge(list, c).sort((a, b) => a.name.localeCompare(b.name)));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "characters" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setCharacters((list) => list.filter((c) => c.id !== id));
      })
      .on("broadcast", { event: "ping" }, ({ payload }) => addPing(payload as Ping))
      .on("presence", { event: "sync" }, () => {
        setOnline(new Set(Object.keys(channel.presenceState())));
      })
      .subscribe((s) => {
        if (s === "SUBSCRIBED") {
          setStatus("live");
          if (!readOnly) void channel.track({ name: me.name });
          void catchUp();
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          setStatus("lost");
        }
      });

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, me.id, me.name, readOnly]);

  function addPing(p: Ping) {
    setPings((list) => [...list, p]);
    setTimeout(() => setPings((list) => list.filter((x) => x.id !== p.id)), PING_MS);
  }

  // --- Load whatever goes on the table -------------------------------------
  const shownKey = useRef(keyOf(initialSession));
  const currentKey = keyOf(session);
  useEffect(() => {
    if (shownKey.current === currentKey) return;
    shownKey.current = currentKey;
    let stale = false;
    setLoading(true);
    setFollow(true);
    setSelected(null);
    if (!isGm) setMyView(FIT);

    (async () => {
      const next: Shown = { content: null, url: null, text: null };
      let nextTokens: Token[] = [];
      if (currentKey !== "|") {
        const { data, error: e } = await supabase.rpc("live_content", { cid: campaignId });
        if (e) flash(e.message);
        next.content = (data as LiveContent | null) ?? null;
        if (next.content?.type === "file") {
          const c = next.content;
          if (previewOf(c.mime_type) === "text") {
            const { data: blob } = await supabase.storage.from(STORAGE_BUCKET).download(c.storage_path);
            if (blob) next.text = await blob.slice(0, TEXT_PREVIEW_BYTES).text();
          } else {
            const [{ data: link }, { data: t }] = await Promise.all([
              supabase.storage.from(STORAGE_BUCKET).createSignedUrl(c.storage_path, 60 * 60),
              supabase.from("tokens").select("*").eq("file_id", c.id).returns<Token[]>(),
            ]);
            next.url = link?.signedUrl ?? null;
            nextTokens = t ?? [];
          }
        }
      }
      if (!stale) {
        setShown(next);
        setTokens(nextTokens);
        setLoading(false);
      }
    })();
    return () => {
      stale = true;
    };
  }, [supabase, campaignId, currentKey, isGm, flash]);

  // --- GM: what is on the table, the view, the grid -------------------------
  async function show(choice: LiveChoice | null) {
    setMyView(FIT);
    const { error: e } = await supabase.from("live_sessions").upsert({
      campaign_id: campaignId,
      file_id: choice?.type === "file" ? choice.id : null,
      lore_entry_id: choice?.type === "lore" ? choice.id : null,
      view: null,
    });
    if (e) flash(e.message);
  }

  const viewSender = useThrottle<View>(async (v) => {
    const { error: e } = await supabase.from("live_sessions").update({ view: v }).eq("campaign_id", campaignId);
    if (e) flash(e.message);
  });

  function onViewChange(v: View) {
    if (sameView(v, view)) return;
    setMyView(v);
    if (isGm) {
      if (shareView) viewSender.push(v);
    } else {
      setFollow(false);
    }
  }

  const gridSender = useThrottle<Grid | null>(async (g) => {
    const { error: e } = await supabase.from("live_sessions").update({ grid: g }).eq("campaign_id", campaignId);
    if (e) flash(e.message);
  });
  function onGrid(g: Grid | null) {
    setSession((s) => (s ? { ...s, grid: g } : s));
    if (g) gridSender.push(g);
    else gridSender.flush(null);
  }

  // --- Tokens ---------------------------------------------------------------
  const canMove = useCallback((t: Token) => !readOnly && (isGm || t.owner_id === me.id), [readOnly, isGm, me.id]);

  const tokenSender = useThrottle<{ id: string; p: Point }>(async ({ id, p }) => {
    const { data, error: e } = await supabase
      .from("tokens").update({ x: p.x, y: p.y }).eq("id", id).select().maybeSingle<Token>();
    if (e) flash(e.message);
    else if (data) setTokens((list) => list.map((t) => (t.id === data.id && data.updated_at >= t.updated_at ? data : t)));
  });
  function onTokenMove(id: string, p: Point, done: boolean) {
    const clamped = { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
    if (done) {
      setTokens((list) => list.map((t) => (t.id === id ? { ...t, ...clamped } : t)));
      tokenSender.flush({ id, p: clamped });
    } else {
      tokenSender.push({ id, p: clamped });
    }
  }

  async function addToken(fields: Partial<Token>) {
    if (!fileId) return;
    const { data, error: e } = await supabase
      .from("tokens")
      .insert({ campaign_id: campaignId, file_id: fileId, x: view.x, y: view.y, ...fields })
      .select()
      .single<Token>();
    if (e) return flash(e.message);
    setTokens((list) => (list.some((t) => t.id === data.id) ? list : [...list, data]));
    setSelected(data.id);
    setTool("move");
  }

  async function updateToken(id: string, patch: Partial<Token>) {
    const { data, error: e } = await supabase.from("tokens").update(patch).eq("id", id).select().maybeSingle<Token>();
    if (e) return flash(e.message);
    if (data) setTokens((list) => list.map((t) => (t.id === id ? data : t)));
  }

  async function removeToken(id: string) {
    const { error: e } = await supabase.from("tokens").delete().eq("id", id);
    if (e) return flash(e.message);
    setTokens((list) => list.filter((t) => t.id !== id));
    setSelected(null);
  }

  // Signed links for token pictures, fetched once per picture.
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const missingPictures = tokens
    .map((t) => t.image_path)
    .filter((p): p is string => !!p && !(p in pictures))
    .sort()
    .join("|");
  useEffect(() => {
    if (!missingPictures) return;
    let stale = false;
    const paths = missingPictures.split("|");
    supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrls(paths, 60 * 60 * 6)
      .then(({ data }) => {
        if (stale) return;
        const found: Record<string, string> = {};
        for (const p of paths) found[p] = "";
        for (const d of data ?? []) if (d.path && d.signedUrl) found[d.path] = d.signedUrl;
        setPictures((old) => ({ ...old, ...found }));
      });
    return () => {
      stale = true;
    };
  }, [supabase, missingPictures]);

  // --- Pings, chat, dice, HP -------------------------------------------------
  function ping(p: Point) {
    const ping: Ping = { id: crypto.randomUUID(), x: p.x, y: p.y, color: me.color, name: me.name };
    addPing(ping);
    void channelRef.current?.send({ type: "broadcast", event: "ping", payload: ping });
  }

  async function send(text: string) {
    const { error: e } = await supabase
      .from("chat_messages")
      .insert({ campaign_id: campaignId, user_id: me.id, body: text, to_gm: !isGm && toGm });
    if (e) flash(e.message);
    return !e;
  }

  async function roll(formula: string, label = "") {
    const { data, error: e } = await supabase.rpc("roll_dice", {
      cid: campaignId,
      formula,
      label,
      to_gm: !isGm && toGm,
    });
    if (e) return flash(e.message);
    const m = data as ChatMessage;
    setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
    if (tab !== "chat") setUnread((n) => n + 1);
  }

  /** +1 heals; -1 takes damage, which uses up temporary hit points first. */
  async function changeHp(c: Character, delta: 1 | -1) {
    const patch: Partial<Character> =
      delta < 0 && (c.hp_temp ?? 0) > 0
        ? { hp_temp: c.hp_temp - 1 }
        : { hp_current: Math.max(0, Math.min(c.hp_max, c.hp_current + delta)) };
    setCharacters((list) => list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)));
    const { error: e } = await supabase.from("characters").update(patch).eq("id", c.id);
    if (e) flash(e.message);
  }

  // --- Layout ---------------------------------------------------------------
  const content = shown.content;
  const current = choices.find((c) => content && c.id === content.id && c.type === content.type);
  const isMap = content?.type === "file" && !!shown.url && previewOf(content.mime_type) === "image";
  const selectedToken = tokens.find((t) => t.id === selected) ?? null;
  const hp = useMemo(() => {
    const m = new Map<string, HpInfo>();
    for (const c of characters) m.set(c.id, { current: c.hp_current, max: c.hp_max });
    return m;
  }, [characters]);

  const tabs: { id: Tab; label: string }[] = [
    ...(isGm ? [{ id: "show" as const, label: t("Table") }] : []),
    { id: "chat", label: unread ? t("Chat ({n})", { n: unread }) : t("Chat") },
    { id: "party", label: t("Party") },
  ];

  return (
    <div className="relative left-1/2 -my-6 sm:-my-10 flex w-screen -translate-x-1/2 flex-col lg:h-[calc(100dvh-58px)]">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-white/10 bg-panel px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <Link href={`/campaigns/${campaignId}`} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
            ← {campaignName}
          </Link>
          <h1 className="truncate text-2xl font-bold [text-shadow:none]">{content ? content.title : t("The table")}</h1>
          {readOnly && (
            <span className="chip text-accent" title={t("You see what the players see. Nothing here can be changed from this account.")}>
              {t("Observer · read only")}
            </span>
          )}
          {isGm && current && !current.shared && (
            <span className="chip text-muted" title={t("Players see it while it is on the table. In the library it stays GM only.")}>
              {t("GM only in the library")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusDot status={status} />
          <span className="text-muted">{online.size} {t("at the table")}</span>
        </div>
      </div>
      {error && (
        <p role="alert" className="border-b border-white/10 bg-[#7a1020]/40 px-4 py-1.5 text-sm">
          {error}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Tools */}
        <nav className="flex shrink-0 select-none gap-1 border-b border-white/10 bg-panel-2 p-1.5 lg:flex-col lg:border-b-0 lg:border-r" aria-label={t("Tools")}>
          <ToolButton label={t("Move and pan (drag tokens, drag the map)")} on={tool === "move"} onClick={() => setTool("move")} disabled={!isMap}>
            <path d="M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3M22 12l-3-3m3 3-3 3" />
          </ToolButton>
          <ToolButton label={t("Ping: click the map to show everyone a spot")} on={tool === "ping"} onClick={() => setTool("ping")} disabled={!isMap || readOnly}>
            <circle cx="12" cy="12" r="3" />
            <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
          </ToolButton>
          <ToolButton label={t("Measure: drag to measure a distance")} on={tool === "measure"} onClick={() => setTool("measure")} disabled={!isMap}>
            <path d="M3 17 17 3l4 4L7 21z" />
            <path d="m7 13 2 2m1-5 2 2m1-5 2 2" />
          </ToolButton>
          <span className="mx-1 w-px bg-white/10 lg:mx-0 lg:my-1 lg:h-px lg:w-auto" />
          {isGm ? (
            <ToolButton
              label={shareView ? t("Players follow your view (click to look around alone)") : t("Looking around alone (click to bring players with you)")}
              on={shareView}
              onClick={() => {
                const next = !shareView;
                setShareView(next);
                if (next) viewSender.flush(myView);
              }}
            >
              <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
              {!shareView && <path d="M3 3l18 18" />}
            </ToolButton>
          ) : (
            <ToolButton
              label={follow ? t("Following the GM's view") : t("Follow the GM's view again")}
              on={follow}
              onClick={() => setFollow(true)}
            >
              <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </ToolButton>
          )}
        </nav>

        {/* Stage */}
        <div className="relative h-[65dvh] min-w-0 flex-1 bg-black lg:h-auto">
          <Stage
            shown={shown}
            loading={loading}
            isGm={isGm}
            board={
              isMap ? (
                <Board
                  url={shown.url!}
                  title={content!.title}
                  view={view}
                  onViewChange={onViewChange}
                  tool={tool}
                  grid={grid}
                  tokens={tokens}
                  hp={hp}
                  pictures={pictures}
                  canMove={canMove}
                  selected={selected}
                  onSelect={setSelected}
                  onTokenMove={onTokenMove}
                  pings={pings}
                  onPing={ping}
                />
              ) : null
            }
          />

          {selectedToken && canMove(selectedToken) && (
            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 border border-white/10 bg-panel/95 p-2 text-sm">
              <span className="font-head font-bold">{selectedToken.label || t("Token")}</span>
              {isGm && (
                <>
                  <button type="button" className="btn-ghost px-2 py-0.5" title={t("Smaller")}
                    onClick={() => updateToken(selectedToken.id, { size: selectedToken.size <= 1 ? 0.5 : selectedToken.size - 1 })}>−</button>
                  <span className="text-muted">{t("size")} {selectedToken.size}</span>
                  <button type="button" className="btn-ghost px-2 py-0.5" title={t("Bigger")}
                    onClick={() => updateToken(selectedToken.id, { size: Math.min(6, selectedToken.size < 1 ? 1 : selectedToken.size + 1) })}>+</button>
                </>
              )}
              <button type="button" className="btn-ghost btn-danger px-2 py-0.5" onClick={() => removeToken(selectedToken.id)}>{t("Remove")}</button>
              <button type="button" className="btn-ghost px-2 py-0.5" aria-label={t("Close")} onClick={() => setSelected(null)}>×</button>
            </div>
          )}

          <PartyStrip party={party} online={online} characters={characters} />
        </div>

        {/* Sidebar */}
        <aside className="flex h-[70dvh] shrink-0 flex-col border-t border-white/10 bg-panel lg:h-auto lg:w-[340px] lg:border-l lg:border-t-0">
          <div className="flex border-b border-white/10" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  if (t.id === "chat") setUnread(0);
                }}
                className={`flex-1 border-b-2 px-3 py-2 font-sc tracking-[0.1em] transition ${
                  tab === t.id ? "border-crimson text-foreground" : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {tab === "chat" && (
              <ChatPanel
                messages={messages}
                member={member}
                meId={me.id}
                isGm={isGm}
                readOnly={readOnly}
                toGm={toGm}
                setToGm={setToGm}
                onSend={send}
                onRoll={roll}
              />
            )}
            {tab === "party" && (
              <PartyPanel
                campaignId={campaignId}
                characters={characters}
                member={member}
                meId={me.id}
                isGm={isGm}
                readOnly={readOnly}
                mapShown={isMap}
                tokens={tokens}
                onRoll={roll}
                onHp={changeHp}
                onPlaceToken={(c) =>
                  addToken({
                    label: c.token_label || c.name,
                    character_id: c.id,
                    owner_id: c.owner_id,
                    color: c.token_color || member(c.owner_id)?.color || "#b3162a",
                    size: c.token_size || 1,
                    image_path: c.token_image_path,
                  })
                }
              />
            )}
            {tab === "show" && isGm && (
              <ShowPanel
                choices={choices}
                current={current}
                onShow={show}
                mapShown={isMap}
                grid={grid}
                onGrid={onGrid}
                onAddToken={(label, color, size) => addToken({ label, color, size })}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ToolButton({
  label,
  on,
  onClick,
  disabled,
  children,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={`grid h-10 w-10 place-items-center border transition disabled:cursor-not-allowed disabled:opacity-30 ${
        on ? "border-crimson bg-crimson/30 text-foreground" : "border-transparent text-muted hover:border-crimson hover:text-foreground"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

function StatusDot({ status }: { status: "connecting" | "live" | "lost" }) {
  const t = useT();
  const label = t({ connecting: "Connecting…", live: "Live", lost: "Reconnecting…" }[status]);
  const color = { connecting: "bg-[#a89f8f]", live: "bg-[#5fd37a]", lost: "bg-[#f26457]" }[status];
  return (
    <span className="flex items-center gap-2 font-sc tracking-[0.1em]" role="status">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} />
      {label}
    </span>
  );
}

/** Everyone in the campaign along the bottom of the table, lit when they are here. */
function PartyStrip({ party, online, characters }: { party: PartyMember[]; online: Set<string>; characters: Character[] }) {
  const t = useT();
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 right-16 flex select-none gap-2 overflow-x-auto">
      {party.map((p) => {
        const here = online.has(p.id);
        const hero = characters.find((c) => c.owner_id === p.id);
        const ratio = hero && hero.hp_max > 0 ? Math.max(0, Math.min(1, hero.hp_current / hero.hp_max)) : null;
        return (
          <div
            key={p.id}
            className={`pointer-events-auto w-28 shrink-0 border bg-panel/90 transition ${here ? "" : "opacity-45 grayscale"}`}
            style={{ borderColor: here ? p.color : "#ffffff1f" }}
            title={`${p.name}${p.role === "gm" ? ` (${t("GM")})` : ""} ${here ? t("is at the table") : t("is away")}`}
          >
            <div className="grid h-14 place-items-center font-head text-2xl font-bold text-white" style={{ background: `linear-gradient(160deg, ${p.color}, #0a0506)` }}>
              {initials(hero?.name ?? p.name)}
            </div>
            <div className="px-1.5 py-1">
              <div className="truncate font-sc text-[0.8rem] leading-tight tracking-[0.04em]">
                {p.role === "gm" ? `GM ${p.name}` : p.name}
              </div>
              {hero && <div className="truncate text-[0.7rem] leading-tight text-muted">{hero.name}</div>}
              {ratio !== null && (
                <div className="mt-1 h-1 bg-black/70">
                  <div className="h-full" style={{ width: `${ratio * 100}%`, background: ratio > 0.5 ? "#5fd37a" : ratio > 0.25 ? "#d9a441" : "#f26457" }} />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stage({ shown, loading, isGm, board }: { shown: Shown; loading: boolean; isGm: boolean; board: ReactNode }) {
  const t = useT();
  const { content, url, text } = shown;
  if (loading && !content) {
    return <p className="grid h-full place-items-center text-muted">{t("Bringing it to the table…")}</p>;
  }
  if (!content) {
    return (
      <div className="grid h-full place-items-center p-6 pb-32 text-center">
        <div className="space-y-2">
          <p className="font-head text-3xl">{t("The table is empty")}</p>
          <p className="text-muted">
            {isGm
              ? t("Pick a map, handout or lore page under Table to show it to everyone.")
              : t("When the GM shows a map or a page of lore, it appears here.")}
          </p>
        </div>
      </div>
    );
  }
  if (board) return board;

  if (content.type === "lore" || text !== null) {
    const body = content.type === "lore" ? content.body : text;
    return (
      <div className="absolute inset-0 overflow-y-auto bg-background px-5 pb-36 pt-10">
        <article className="card mx-auto max-w-3xl border-l-[3px] border-l-crimson">
          <h2 className="mb-4 text-3xl font-bold">{content.title}</h2>
          <div className="whitespace-pre-wrap break-words text-[1.2rem] leading-relaxed">{body}</div>
        </article>
      </div>
    );
  }

  if (!url) return <p className="grid h-full place-items-center text-[#f26457]">{t("Could not open this file.")}</p>;
  if (previewOf(content.mime_type) === "pdf") {
    return <object data={url} type="application/pdf" className="absolute inset-0 h-full w-full" aria-label={content.title} />;
  }
  return (
    <p className="grid h-full place-items-center text-muted">
      <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">{t("Open")} {content.title}</a>
    </p>
  );
}
