import type { ThreadId } from "@scentra/contracts";
import * as Schema from "effect/Schema";
import { useGT, useLocale } from "gt-react";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  BugIcon,
  CalendarClockIcon,
  CheckCheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  ClockIcon,
  LayoutListIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Textarea } from "../ui/textarea";
import { CrewAvatar } from "./CrewAvatar";
import type { CrewActivityModel } from "./crewActivityModel";
import {
  type ChatDetails,
  type ChatMessage,
  type CrewChat as CrewChatData,
  crewChats,
} from "./crewChatModel";
import { crewIdentities } from "./crewIdentity";
import { crewTitlePrefix } from "./crewModel";
import { chatDay, chatTime, clockLabel, dayKey, timeOnly } from "./crewTime";
import type { CrewActions } from "./useCrewActions";

const SeenTimes = Schema.Record(Schema.String, Schema.String);
/** Seen times are kept per chat; this key holds when the inbox was first used. */
const BASELINE = "*";
/** Before the inbox is first used, texts from the last few hours count as new. */
const FIRST_VISIT_MS = 6 * 60 * 60_000;
/** Texts from one sender this close together share one time stamp. */
const GROUP_MS = 10 * 60_000;

interface PendingText {
  readonly threadId: ThreadId;
  readonly text: string;
  readonly at: string;
}

/**
 * The Crew page as a messaging app: your agents on the left like contacts, one conversation on
 * the right. Agents text back one line when they finish, and the detail waits behind "More".
 */
export function CrewChat(props: {
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly selectedId: ThreadId | null;
  readonly onSelect: (id: ThreadId) => void;
  /** Opens the agent's full thread, when this app has it. */
  readonly canOpenThread: (id: ThreadId) => boolean;
  readonly onOpenThread: (id: ThreadId) => void;
  readonly onShowDetails: (id: ThreadId) => void;
  readonly actions: CrewActions;
  /** Texting reaches agents only in the Scentra Code install they run in. */
  readonly canMessage: boolean;
}) {
  const gt = useGT();
  // Helper threads can hide the crew's shared prefix ("CO"), so read it from the crew alone.
  const prefix =
    crewTitlePrefix([...props.model.agents.values()].map((agent) => agent.title)) ?? props.prefix;
  const identities = crewIdentities(
    props.model.order.flatMap((id) => {
      const agent = props.model.agents.get(id);
      return agent ? [agent.title] : [];
    }),
    prefix,
  );
  const names = new Map([...identities].map(([title, identity]) => [title, identity.name]));
  const chats = crewChats(props.model, prefix, props.now, names);
  const [filter, setFilter] = useState<"all" | "needs">("all");
  const [listOpen, setListOpen] = useState(props.selectedId === null);
  const [pending, setPending] = useState<ReadonlyArray<PendingText>>([]);
  const [seen, setSeen] = useLocalStorage("scentra-code:crew-seen", {}, SeenTimes);

  const selected = chats.find((chat) => chat.agent.id === props.selectedId) ?? chats[0] ?? null;

  // The open chat is read; leaving it or opening another marks both read up to their last text.
  const select = (chat: CrewChatData) => {
    setSeen((current) => {
      const next: Record<string, string> = {
        ...current,
        [BASELINE]: current[BASELINE] ?? new Date(props.now).toISOString(),
      };
      for (const read of [selected, chat]) {
        if (read?.last) next[read.agent.id] = read.last.at;
      }
      return next;
    });
    props.onSelect(chat.agent.id);
    setListOpen(false);
  };

  const unread = (chat: CrewChatData) => {
    if (chat.last === null || chat.last.from.kind === "me") return false;
    if (chat.agent.id === selected?.agent.id) return false;
    const since =
      seen[chat.agent.id] ?? seen[BASELINE] ?? new Date(props.now - FIRST_VISIT_MS).toISOString();
    return Date.parse(chat.last.at) > Date.parse(since);
  };
  const needsCount = chats.filter((chat) => chat.needsYou).length;
  const unreadCount = chats.filter(unread).length;
  const shown = filter === "needs" ? chats.filter((chat) => chat.needsYou) : chats;

  const markAllRead = () =>
    setSeen((current) => {
      const next = { ...current };
      for (const chat of chats) if (chat.last) next[chat.agent.id] = chat.last.at;
      return next;
    });

  // A sent text shows until the agent's thread has it.
  const stillPending = pending.filter((text) => {
    const chat = chats.find((candidate) => candidate.agent.id === text.threadId);
    const arrived = chat?.messages.some(
      (message) =>
        message.from.kind === "me" &&
        Date.parse(message.at) >= Date.parse(text.at) - 60_000 &&
        message.text.startsWith(text.text.slice(0, 40)),
    );
    return arrived !== true && props.now - Date.parse(text.at) < 10 * 60_000;
  });

  const send = async (chat: CrewChatData, text: string) => {
    const ok = await props.actions.message(chat.agent.id, chat.name, text);
    if (ok) {
      setPending((current) => [
        ...current,
        { threadId: chat.agent.id, text: text.trim(), at: new Date(props.now).toISOString() },
      ]);
    }
    return ok;
  };

  return (
    <div className="sc-chat grid min-h-0 flex-1 grid-cols-1 gap-2 p-2 md:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)]">
      <section
        aria-label={gt`Chats`}
        className={cn(
          "sc-chat-panel flex min-h-0 flex-col overflow-hidden rounded-2xl border",
          !listOpen && "max-md:hidden",
        )}
      >
        <InboxHeader chats={chats} needsCount={needsCount} now={props.now} />
        <div className="flex items-center gap-1 px-3 pt-1 pb-2">
          <FilterTab active={filter === "needs"} onClick={() => setFilter("needs")}>
            {gt`Needs you`}
            <span className="tabular-nums text-muted-foreground">{needsCount}</span>
          </FilterTab>
          <FilterTab active={filter === "all"} onClick={() => setFilter("all")}>
            {gt`All chats`}
            <span className="tabular-nums text-muted-foreground">{chats.length}</span>
          </FilterTab>
          <span className="flex-1" />
          <Button
            size="icon-sm"
            variant="ghost-muted"
            aria-label={gt`Mark all as read`}
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            <CheckCheckIcon />
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <ul className="flex flex-col gap-1 px-2 pb-2">
            {shown.length === 0 ? (
              <li className="px-3 py-10 text-center text-xs text-muted-foreground">
                {gt`Nobody needs you right now.`}
              </li>
            ) : (
              shown.map((chat) => (
                <li key={chat.agent.id}>
                  <ChatRow
                    chat={chat}
                    prefix={prefix}
                    now={props.now}
                    unread={unread(chat)}
                    selected={chat.agent.id === selected?.agent.id}
                    onSelect={() => select(chat)}
                  />
                </li>
              ))
            )}
          </ul>
        </ScrollArea>
      </section>

      {selected ? (
        <Conversation
          key={selected.agent.id}
          chat={selected}
          model={props.model}
          prefix={prefix}
          now={props.now}
          pending={stillPending.filter((text) => text.threadId === selected.agent.id)}
          names={names}
          crewSize={Math.max(0, chats.length - 1)}
          canMessage={props.canMessage}
          canOpenThread={props.canOpenThread(selected.agent.id)}
          className={listOpen ? "max-md:hidden" : undefined}
          onBack={() => setListOpen(true)}
          onOpenThread={() => props.onOpenThread(selected.agent.id)}
          onShowDetails={() => props.onShowDetails(selected.agent.id)}
          onSend={(text) => send(selected, text)}
        />
      ) : null}
    </div>
  );
}

function greeting(now: number, gt: ReturnType<typeof useGT>): string {
  const hour = new Date(now).getHours();
  if (hour < 12) return gt`Good morning`;
  if (hour < 18) return gt`Good afternoon`;
  return gt`Good evening`;
}

/** The inbox's top: the day, a greeting and three tiles, as Pep Monitor's Today screen opens. */
function InboxHeader(props: {
  readonly chats: ReadonlyArray<CrewChatData>;
  readonly needsCount: number;
  readonly now: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const working = props.chats.filter((chat) => chat.working).length;
  const today = dayKey(new Date(props.now).toISOString());
  const doneToday = props.chats.filter((chat) =>
    chat.agent.runs.some(
      (run) =>
        run.completedAt !== null && run.status === "completed" && dayKey(run.completedAt) === today,
    ),
  ).length;
  const next = props.chats
    .flatMap((chat) => chat.agent.upcoming.map((schedule) => schedule.nextRunAt))
    .filter((at): at is string => at !== null)
    .toSorted()[0];
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(props.now));
  return (
    <div className="flex flex-col gap-3 px-4 pt-4 pb-2">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{date}</span>
        <h2 className="sc-chat-display text-xl">{greeting(props.now, gt)}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <StatTile
          value={`${doneToday}/${props.chats.length}`}
          label={gt`Done today`}
          tone={doneToday > 0 ? "done" : undefined}
        />
        <StatTile
          value={String(props.needsCount > 0 ? props.needsCount : working)}
          label={props.needsCount > 0 ? gt`Need you` : gt`Working now`}
          tone={props.needsCount > 0 ? "input" : working > 0 ? "working" : undefined}
        />
        <StatTile
          value={next ? timeOnly(next, locale).replace(/\s?[AP]M$/i, "") : "–"}
          label={
            next
              ? gt`Next · ${{ period: timeOnly(next, locale).replace(/^[\d:]+\s?/, "") }}`
              : gt`Next run`
          }
        />
      </div>
    </div>
  );
}

function StatTile(props: {
  readonly value: string;
  readonly label: string;
  readonly tone?: "done" | "input" | "working" | undefined;
}) {
  return (
    <div
      data-crew-status={props.tone}
      className="sc-chat-tile flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2.5"
    >
      <span className="sc-chat-tile-value truncate text-lg font-bold tracking-tight tabular-nums">
        {props.value}
      </span>
      <span className="truncate text-2xs text-muted-foreground">{props.label}</span>
    </div>
  );
}

function FilterTab(props: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-active={props.active || undefined}
      onClick={props.onClick}
      className="sc-chat-filter inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium"
    >
      {props.children}
    </button>
  );
}

function ChatRow(props: {
  readonly chat: CrewChatData;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly unread: boolean;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { chat } = props;
  const status = chat.agent.status;
  const failing = status === "failed" || chat.agent.failing.length > 0;
  const line =
    status === "input" ? (
      <StatusLine tone="input" icon={<CircleHelpIcon />}>
        {gt`Needs your answer`}
      </StatusLine>
    ) : chat.working ? (
      <StatusLine tone="working" icon={<LoaderCircleIcon className="animate-spin" />}>
        {gt`Working on it`}
      </StatusLine>
    ) : failing ? (
      <StatusLine tone="failed" icon={<TriangleAlertIcon />}>
        {gt`Hit a problem`}
      </StatusLine>
    ) : status === "done" ? (
      <StatusLine tone="done" icon={<CircleCheckIcon />}>
        {gt`Done`}
      </StatusLine>
    ) : null;
  return (
    <button
      type="button"
      data-selected={props.selected || undefined}
      onClick={props.onSelect}
      className="sc-chat-row flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-start"
    >
      <CrewAvatar member={chat.agent} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span
            className={cn(
              "shrink-0 truncate text-sm tracking-tight",
              props.unread ? "font-bold" : "font-semibold",
            )}
          >
            {chat.name}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{chat.role}</span>
          {chat.bug ? (
            <span className="sc-chat-bug-chip inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 text-3xs font-medium">
              <BugIcon className="size-2.5" />
              {gt`Bug`}
            </span>
          ) : null}
          <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
            {chatTime(chat.lastAt, props.now, locale)}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          {props.unread ? <span className="sc-chat-unread size-2 shrink-0 rounded-full" /> : null}
          {line}
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              props.unread ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {preview(chat, gt) || gt`No messages yet`}
          </span>
        </span>
      </span>
    </button>
  );
}

/** The inbox line under a chat's name: who said what last. */
function preview(chat: CrewChatData, gt: ReturnType<typeof useGT>): string {
  const last = chat.last;
  if (last === null) return "";
  const text = phraseText(last, gt).replace(/\s+/g, " ").trim();
  if (last.from.kind === "me") return gt`You: ${{ text }}`;
  if (last.from.kind === "peer") {
    return gt`${{ name: last.from.name || gt`Another agent` }}: ${{ text }}`;
  }
  if (last.from.kind === "system") return gt`Scheduled: ${{ text: text || gt`a run` }}`;
  return text;
}

/** A message's words: its own text, or the stock line the model left for the page to word. */
function phraseText(message: ChatMessage, gt: ReturnType<typeof useGT>): string {
  switch (message.phrase) {
    case "on-it":
      return gt`On it.`;
    case "starting":
      return message.text
        ? gt`Starting: ${{ task: message.text }}`
        : gt`Starting my scheduled run.`;
    case "needs-answer":
      return gt`I need an answer from you before I can keep going.`;
    case "crew-plan": {
      const count = message.details?.orders.length ?? 0;
      return count === 1
        ? gt`What I'll tell the crew next: 1 agent gets new instructions.`
        : gt`What I'll tell the crew next: ${{ count }} agents get new instructions.`;
    }
    case null:
      break;
  }
  if (message.text.length > 0) return message.text;
  if (message.tone === "failed") return gt`I couldn't finish this one.`;
  if (message.from.kind === "system") return gt`Scheduled run`;
  return message.tone === "plain" ? gt`Done.` : "";
}

function StatusLine(props: {
  readonly tone: "input" | "working" | "failed" | "done";
  readonly icon: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <span
      data-crew-status={props.tone}
      className="sc-chat-status inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-px text-2xs font-semibold [&_svg]:size-3"
    >
      {props.icon}
      {props.children}
    </span>
  );
}

function Conversation(props: {
  readonly chat: CrewChatData;
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly pending: ReadonlyArray<PendingText>;
  /** First names by thread title. */
  readonly names: ReadonlyMap<string, string>;
  /** How many agents besides the Captain have chats. */
  readonly crewSize: number;
  readonly canMessage: boolean;
  readonly canOpenThread: boolean;
  readonly className?: string | undefined;
  readonly onBack: () => void;
  readonly onOpenThread: () => void;
  readonly onShowDetails: () => void;
  readonly onSend: (text: string) => Promise<boolean>;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { chat, names } = props;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const past = chat.messages.filter((message) => message.tone !== "planned");
  const planned = chat.messages.filter((message) => message.tone === "planned");
  const lastId = chat.last?.id ?? null;
  const pendingCount = props.pending.length;

  const captain = props.model.captain;
  const next = chat.agent.upcoming[0];
  const subtitle = chat.working
    ? gt`Working on it now`
    : next?.nextRunAt
      ? gt`Next run ${{ time: clockLabel(next.nextRunAt, props.now, locale) }}`
      : gt`Nothing scheduled`;

  return (
    <section
      aria-label={chat.name}
      className={cn(
        "sc-chat-panel flex min-h-0 flex-col overflow-hidden rounded-2xl border",
        props.className,
      )}
    >
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Button
          size="icon-sm"
          variant="ghost"
          className="md:hidden"
          aria-label={gt`Back to chats`}
          onClick={props.onBack}
        >
          <ChevronLeftIcon />
        </Button>
        <CrewAvatar member={chat.agent} size="md" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="sc-chat-display truncate text-lg">{chat.name}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {chat.role} · {subtitle}
          </p>
        </div>
        {chat.agent.role === "crew" && captain ? (
          <span className="sc-chat-boss hidden items-center gap-1.5 rounded-full border py-1 ps-1 pe-2.5 text-2xs font-medium lg:inline-flex">
            <CrewAvatar member={captain} size="sm" />
            {gt`Reports to ${{ name: names.get(captain.title) ?? gt`the Captain` }}`}
          </span>
        ) : chat.agent.role === "captain" ? (
          <span className="sc-chat-boss hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-medium lg:inline-flex">
            {gt`Runs the crew · ${{ count: props.crewSize }} agents`}
          </span>
        ) : null}
        <Button size="sm" variant="ghost" onClick={props.onShowDetails}>
          <LayoutListIcon />
          <span className="max-sm:hidden">{gt`Details`}</span>
        </Button>
        {props.canOpenThread ? (
          <Button size="sm" variant="outline" onClick={props.onOpenThread}>
            <span className="max-sm:hidden">{gt`Full thread`}</span>
            <ArrowRightIcon />
          </Button>
        ) : null}
      </header>

      <div className="sc-chat-stage relative flex min-h-0 flex-1 flex-col">
        <ScrollArea className="min-h-0 flex-1">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-1 px-4 py-5">
            <p className="pb-3 text-center text-2xs text-muted-foreground">
              {gt`Latest work from ${{ agent: chat.name }}. Tap More on a message for the detail.`}
            </p>
            {past.map((message, index) => {
              const previous = past[index - 1];
              const following = past[index + 1];
              const newDay = previous === undefined || dayKey(previous.at) !== dayKey(message.at);
              const groupEnd =
                following === undefined ||
                !sameSender(message, following) ||
                Date.parse(following.at) - Date.parse(message.at) > GROUP_MS;
              const groupStart =
                newDay ||
                previous === undefined ||
                !sameSender(previous, message) ||
                Date.parse(message.at) - Date.parse(previous.at) > GROUP_MS;
              return (
                <div key={message.id} className="flex flex-col">
                  {newDay ? <DayDivider label={chatDay(message.at, props.now, locale)} /> : null}
                  <MessageRow
                    message={message}
                    model={props.model}
                    prefix={props.prefix}
                    now={props.now}
                    showSender={groupStart}
                    showTime={groupEnd}
                    open={open.has(message.id)}
                    onToggle={() => toggle(message.id)}
                  />
                </div>
              );
            })}
            {props.pending.map((text) => (
              <div key={`${text.at}:${text.text}`} className="flex flex-col items-end gap-1 pt-2">
                <div
                  className="sc-chat-bubble max-w-[78%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm whitespace-pre-wrap"
                  data-from="me"
                >
                  {text.text}
                </div>
                <span className="text-3xs text-muted-foreground">
                  {gt`Sent · waiting for ${{ agent: chat.name }} to pick it up`}
                </span>
              </div>
            ))}
            {planned.length > 0 ? (
              <>
                <DayDivider label={gt`Coming up`} />
                {planned.map((message) => (
                  <MessageRow
                    key={message.id}
                    message={message}
                    model={props.model}
                    prefix={props.prefix}
                    now={props.now}
                    showSender
                    showTime={false}
                    open={open.has(message.id)}
                    onToggle={() => toggle(message.id)}
                  />
                ))}
              </>
            ) : null}
            {/* Keyed on the newest text, so a new one remounts it and scrolls the chat down. */}
            <div
              key={`${lastId}:${pendingCount}`}
              ref={(node) => node?.scrollIntoView({ block: "end" })}
            />
          </div>
        </ScrollArea>
      </div>

      <Composer name={chat.name} disabled={!props.canMessage} onSend={props.onSend} />
    </section>
  );
}

function sameSender(a: ChatMessage, b: ChatMessage): boolean {
  if (a.from.kind !== b.from.kind) return false;
  if (a.from.kind === "peer" && b.from.kind === "peer") return a.from.id === b.from.id;
  return a.from.kind !== "system";
}

function DayDivider(props: { readonly label: string }) {
  return (
    <div className="flex justify-center py-3">
      <span className="text-2xs font-medium text-muted-foreground">{props.label}</span>
    </div>
  );
}

function MessageRow(props: {
  readonly message: ChatMessage;
  readonly model: CrewActivityModel;
  readonly prefix: string | undefined;
  readonly now: number;
  readonly showSender: boolean;
  readonly showTime: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { message } = props;
  const time = props.showTime ? (
    <span className="px-1 pt-0.5 text-3xs text-muted-foreground tabular-nums">
      {timeOnly(message.at, locale)}
    </span>
  ) : null;

  if (message.from.kind === "system") {
    return (
      <div className="flex justify-center py-1.5">
        <span className="sc-chat-system inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs text-muted-foreground">
          <CalendarClockIcon className="size-3 shrink-0" />
          <span className="truncate">
            {message.text
              ? gt`Scheduled run · ${{ task: message.text }} · ${{ time: chatTime(message.at, props.now, locale) }}`
              : gt`Scheduled run · ${{ time: chatTime(message.at, props.now, locale) }}`}
          </span>
        </span>
      </div>
    );
  }

  if (message.from.kind === "me") {
    return (
      <div className={cn("flex flex-col items-end", props.showSender && "pt-2")}>
        <MineBubble text={message.text} />
        {time}
      </div>
    );
  }

  const peer = message.from.kind === "peer" ? props.model.agents.get(message.from.id) : undefined;
  const peerName = message.from.kind === "peer" ? message.from.name || gt`Another agent` : null;
  return (
    <div className={cn("flex items-end gap-2", props.showSender && "pt-2")}>
      {peerName !== null ? (
        <span className="w-6 shrink-0">
          {props.showSender && peer ? <CrewAvatar member={peer} size="sm" /> : null}
        </span>
      ) : null}
      <div className="flex max-w-[78%] min-w-0 flex-col items-start">
        {peerName !== null && props.showSender ? (
          <span className="px-1 pb-0.5 text-3xs font-medium text-muted-foreground">{peerName}</span>
        ) : null}
        <TheirBubble
          message={message}
          now={props.now}
          open={props.open}
          onToggle={props.onToggle}
        />
        {time}
      </div>
    </div>
  );
}

const MINE_CLAMP = 420;

function MineBubble(props: { readonly text: string }) {
  const gt = useGT();
  const [full, setFull] = useState(false);
  const long = props.text.length > MINE_CLAMP;
  return (
    <div
      data-from="me"
      className="sc-chat-bubble max-w-[78%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm whitespace-pre-wrap wrap-anywhere"
    >
      {long && !full ? `${props.text.slice(0, MINE_CLAMP).trimEnd()}…` : props.text}
      {long ? (
        <button
          type="button"
          onClick={() => setFull((value) => !value)}
          className="sc-chat-more mt-1 block text-xs font-medium"
        >
          {full ? gt`Less` : gt`More`}
        </button>
      ) : null}
    </div>
  );
}

function TheirBubble(props: {
  readonly message: ChatMessage;
  readonly now: number;
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { message } = props;
  if (message.tone === "working") {
    return (
      <div
        data-from="agent"
        aria-label={gt`Working on it`}
        className="sc-chat-bubble sc-chat-typing inline-flex items-center gap-1 rounded-2xl rounded-bl-md px-3.5 py-3"
      >
        <span className="size-1.5 rounded-full" />
        <span className="size-1.5 rounded-full" />
        <span className="size-1.5 rounded-full" />
      </div>
    );
  }
  const details = message.details;
  return (
    <div
      data-from={message.from.kind}
      data-tone={message.tone}
      className={cn(
        "sc-chat-bubble flex flex-col gap-1 rounded-2xl rounded-bl-md px-3.5 py-2 text-sm",
        message.tone === "ack" && "py-1.5",
      )}
    >
      {message.tone === "planned" ? (
        <span className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
          <ClockIcon className="size-3" />
          {message.from.kind === "agent"
            ? gt`Next run · ${{ time: clockLabel(message.at, props.now, locale) }}`
            : gt`Will tell it next time`}
        </span>
      ) : null}
      <p className="flex items-start gap-1.5 whitespace-pre-wrap wrap-anywhere">
        {message.tone === "failed" ? (
          <TriangleAlertIcon className="sc-chat-failed-icon mt-0.5 size-3.5 shrink-0" />
        ) : message.tone === "input" ? (
          <CircleHelpIcon className="sc-chat-input-icon mt-0.5 size-3.5 shrink-0" />
        ) : null}
        <span className={cn(message.from.kind === "peer" && !props.open && "line-clamp-3")}>
          {phraseText(message, gt)}
        </span>
      </p>
      {details?.bug ? (
        <span className="sc-chat-bug-chip inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium">
          <BugIcon className="size-3" />
          {gt`Found a bug`}
        </span>
      ) : null}
      {message.tone === "input" ? (
        <span className="text-xs text-muted-foreground">
          {gt`Answer it in the agent's thread in Scentra Code.`}
        </span>
      ) : null}
      {details ? (
        <>
          {props.open ? <DetailsBody details={details} /> : null}
          <button
            type="button"
            aria-expanded={props.open}
            onClick={props.onToggle}
            className="sc-chat-more inline-flex w-fit items-center gap-0.5 text-xs font-medium"
          >
            {props.open ? gt`Less` : moreLabel(details, gt)}
            <ChevronDownIcon
              className={cn("size-3.5 transition-transform", props.open && "rotate-180")}
            />
          </button>
        </>
      ) : null}
    </div>
  );
}

function moreLabel(details: ChatDetails, gt: ReturnType<typeof useGT>): string {
  if (details.orders.length > 0) return gt`See the plan`;
  if (details.story.length === 0 && details.todos.length > 0) return gt`What's next`;
  return gt`More`;
}

function DetailsBody(props: { readonly details: ChatDetails }) {
  const gt = useGT();
  const { details } = props;
  return (
    <div className="sc-chat-details mt-1 flex flex-col gap-2.5 border-t pt-2.5 text-sm">
      {details.story ? <PlainText text={details.story} /> : null}
      {details.why ? (
        <Section label={gt`Why it matters`}>
          <p>{details.why}</p>
        </Section>
      ) : null}
      {details.bug ? (
        <div className="sc-crew-bug flex gap-2 rounded-lg border px-2.5 py-2 text-xs">
          <BugIcon className="mt-0.5 size-3.5 shrink-0" />
          <p>{details.bug}</p>
        </div>
      ) : null}
      {details.todos.length > 0 ? (
        <Section label={gt`Next`}>
          <ul className="flex flex-col gap-1">
            {details.todos.map((todo) => (
              <li key={todo} className="flex gap-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-current opacity-60" />
                {todo}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {details.orders.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {details.orders.map((order) => (
            <li key={order.name} className="flex flex-col">
              <span className="text-xs font-semibold">{order.name}</span>
              <span>{order.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Section(props: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-2xs font-semibold tracking-wide text-muted-foreground uppercase">
        {props.label}
      </span>
      {props.children}
    </div>
  );
}

/** Plain text with its paragraphs and "- " bullets kept. */
function PlainText(props: { readonly text: string }) {
  const blocks = props.text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      {blocks.map((block) => {
        const lines = block.split("\n").map((line) => line.trim());
        const bullets = lines.every((line) => /^[-*•]\s/.test(line));
        if (bullets) {
          return (
            <ul key={block} className="flex flex-col gap-1">
              {lines.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-current opacity-60" />
                  {line.replace(/^[-*•]\s+/, "")}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={block} className="whitespace-pre-wrap wrap-anywhere">
            {lines.map((line) => line.replace(/^[-*•]\s+/, "• ")).join("\n")}
          </p>
        );
      })}
    </div>
  );
}

function Composer(props: {
  readonly name: string;
  readonly disabled: boolean;
  readonly onSend: (text: string) => Promise<boolean>;
}) {
  const gt = useGT();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const canSend = !props.disabled && !sending && text.trim().length > 0;
  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    const ok = await props.onSend(text);
    setSending(false);
    if (ok) setText("");
  };
  return (
    <form
      className="px-3 pt-1 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="sc-chat-composer flex items-end gap-2 rounded-3xl border py-1.5 ps-2 pe-1.5">
        <Textarea
          unstyled
          rows={1}
          value={text}
          disabled={props.disabled || sending}
          aria-label={gt`Message ${{ agent: props.name }}`}
          placeholder={
            props.disabled
              ? gt`Texting works when the crew is read live from Scentra Code`
              : gt`Message ${{ agent: props.name }}`
          }
          className="min-w-0 flex-1"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <span className="sc-chat-send shrink-0">
          <Button type="submit" size="icon-sm" aria-label={gt`Send`} disabled={!canSend}>
            {sending ? <LoaderCircleIcon className="animate-spin" /> : <ArrowUpIcon />}
          </Button>
        </span>
      </div>
    </form>
  );
}
