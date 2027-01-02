"use client";

import {
  MAX_NAME_LENGTH,
  MAX_QUERY_LENGTH,
  songsUntil,
  type Command,
  type Entry,
  type FailureCode,
  type Messages,
  type Song,
} from "@karaoke/shared";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/Button";
import { EditButton } from "@/components/EditButton";
import { Footer } from "@/components/Footer";
import { Heading } from "@/components/Heading";
import { LanguageSelect } from "@/components/LanguageSelect";
import { SongList } from "@/components/SongList";
import { Tabs } from "@/components/Tabs";
import { TextForm } from "@/components/TextForm";
import { searchSongs } from "@/lib/api";
import { formatDuration } from "@/lib/duration";
import { useTextForm } from "@/lib/form";
import { useText } from "@/lib/language";
import { useRoom } from "@/lib/room";
import { lastGuestName, saveGuestName, useGuestToken } from "@/lib/session";

type Tab = "find" | "queue";

/** The song a guest has tapped. It joins the queue only after a second tap on the check button. */
type Picked = { videoId: string; step: "chosen" | "adding" | "added"; error?: FailureCode };

export default function JoinPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-6 px-4 py-6">
      <Suspense>
        <Join />
      </Suspense>
      {/* On a short page it stays at the bottom of the screen. */}
      <div className="mt-auto">
        <Footer />
      </div>
    </main>
  );
}

function Join() {
  const code = useSearchParams().get("room");
  const token = useGuestToken();
  const text = useText();
  if (!token) return null;
  if (!code) {
    return <Heading title={text.guest.noRoomTitle} subtitle={text.guest.noRoom} aside={<LanguageSelect />} />;
  }
  return <GuestRoom key={code} code={code} token={token} />;
}

function GuestRoom({ code, token }: { code: string; token: string }) {
  const { room, send } = useRoom(code, "guest", token);
  const [tab, setTab] = useState<Tab>("find");
  const [renaming, setRenaming] = useState(false);
  const [results, setResults] = useState<Song[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [notRemoved, setNotRemoved] = useState<{ entryId: string; error: FailureCode } | null>(null);
  const { state, name } = room;
  const text = useText();

  const searchForm = useTextForm(async (songName) => {
    // Closes the keyboard of a phone, which would cover the results.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const result = await searchSongs(code, token, songName);
    if ("error" in result) return { say: (text) => text.errors[result.error], failed: true };
    const count = result.songs.length;
    setResults(result.songs);
    setPicked(null);
    return { say: ({ guest }) => (count ? guest.found(count) : guest.foundNothing) };
  });

  async function add(videoId: string) {
    setPicked({ videoId, step: "adding" });
    const error = await send({ type: "add", videoId });
    // The guest may have tapped another song in the meantime.
    setPicked((now) => {
      if (now?.videoId !== videoId) return now;
      return error ? { videoId, step: "chosen", error } : { videoId, step: "added" };
    });
  }

  async function remove({ id, videoId }: Entry) {
    const error = await send({ type: "remove", entryId: id });
    setNotRemoved(error && { entryId: id, error });
    // The search results would still say that this song was added.
    if (!error) setPicked((now) => (now?.videoId === videoId ? null : now));
  }

  if (room.status === "closed") {
    return (
      <Heading title={text.closed[room.reason]} subtitle={text.guest.closedHint} aside={<LanguageSelect />} />
    );
  }

  if (!state) return <Heading title={text.guest.title} subtitle={text.connection.connecting} />;
  if (!name) {
    return (
      <>
        <Heading title={text.guest.askName} subtitle={text.guest.askNameHint} aside={<LanguageSelect />} />
        <NameForm
          send={send}
          primary
          initialName={lastGuestName()}
          label={text.guest.yourName}
          submitLabel={text.guest.enter}
        />
      </>
    );
  }

  const queue = state.current ? [state.current, ...state.upcoming] : [];

  return (
    <>
      <div className="space-y-4">
        <Heading
          title={text.guest.title}
          subtitle={
            <>
              {text.guest.name(name)}
              <EditButton
                label={renaming ? text.guest.cancelRename : text.guest.rename}
                open={renaming}
                onClick={() => setRenaming(!renaming)}
              />
            </>
          }
          aside={<LanguageSelect />}
        />
        {renaming && (
          <NameForm
            send={send}
            inline
            initialName={name}
            label={text.guest.newName}
            submitLabel={text.guest.saveName}
            onSaved={() => setRenaming(false)}
          />
        )}
        <p role="status" className="text-strong">
          {room.status === "connecting" && text.connection.reconnecting}
        </p>
      </div>

      <Tabs
        label={text.guest.tabs}
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: "find", text: text.guest.find },
          { id: "queue", text: text.guest.queue(queue.length) },
        ]}
      />
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
        {tab === "find" ? (
          <>
            <TextForm
              {...searchForm}
              primary
              inline
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={MAX_QUERY_LENGTH}
              label={text.guest.songName}
              placeholder={text.guest.songNameExample}
              submitLabel={searchForm.busy ? text.guest.searching : text.guest.search}
            />
            {results.length > 0 && (
              <SongList
                title={text.guest.results}
                label="YouTube"
                songs={results.map(({ videoId, title, channel, seconds }) => {
                  const step = videoId === picked?.videoId ? picked.step : null;
                  const isQueued = queue.some((entry) => entry.videoId === videoId);
                  return {
                    id: videoId,
                    title,
                    detail: `${formatDuration(seconds)} · ${channel}`,
                    active: step !== null,
                    mark: isQueued && step !== "added" ? text.guest.queued : undefined,
                    onSelect: () => setPicked({ videoId, step: "chosen" }),
                    children: step && <AddSong step={step} error={picked?.error} onAdd={() => add(videoId)} />,
                  };
                })}
              />
            )}
          </>
        ) : (
          <>
            <p role="status" className="text-strong">
              {turnText(text, songsUntil(state, name))}
            </p>
            <SongList
              title={text.guest.queueTitle}
              label={text.songCount(queue.length)}
              emptyText={text.guest.queueEmpty}
              songs={queue.map((entry) => {
                const { id, title, singer } = entry;
                const isPlaying = id === state.current?.id;
                const isMine = singer === name;
                return {
                  id,
                  title,
                  detail: singer,
                  active: isPlaying,
                  mark: isMine ? text.guest.mine : undefined,
                  swipe: true,
                  action: isMine && !isPlaying && (
                    <Button swipe aria-label={text.removeSong(title)} onClick={() => remove(entry)}>
                      {text.remove}
                    </Button>
                  ),
                  children: notRemoved?.entryId === id && (
                    <p role="alert" className="text-strong">
                      {text.errors[notRemoved.error]}
                    </p>
                  ),
                };
              })}
            />
          </>
        )}
      </div>
    </>
  );
}

/** Below the song a guest has tapped. */
function AddSong({ step, error, onAdd }: Pick<Picked, "step" | "error"> & { onAdd: () => void }) {
  const text = useText();
  return (
    <div className="grid">
      {step !== "added" && (
        <Button primary disabled={step === "adding"} onClick={onAdd}>
          {step === "adding" ? text.guest.adding : `✓ ${text.guest.add}`}
        </Button>
      )}
      <p role="status" className="text-strong not-first:not-empty:mt-2">
        {step === "added" ? text.guest.added : error && text.errors[error]}
      </p>
    </div>
  );
}

type NameFormProps = {
  send: (command: Command) => Promise<FailureCode | null>;
  initialName: string;
  label: string;
  submitLabel: string;
  primary?: boolean;
  inline?: boolean;
  onSaved?: () => void;
};

function NameForm({ send, initialName, label, submitLabel, primary, inline, onSaved }: NameFormProps) {
  const form = useTextForm(async (name) => {
    const error = await send({ type: "rename", name });
    if (error) return { say: (text) => text.errors[error], failed: true };
    saveGuestName(name.trim());
    onSaved?.();
    return null;
  }, initialName);

  return (
    <TextForm
      {...form}
      primary={primary}
      inline={inline}
      autoComplete="nickname"
      maxLength={MAX_NAME_LENGTH}
      label={label}
      submitLabel={submitLabel}
    />
  );
}

function turnText(text: Messages, songs: number | null) {
  if (songs === null) return text.guest.noTurn;
  return songs === 0 ? text.guest.myTurn : text.guest.turnAfter(songs);
}
