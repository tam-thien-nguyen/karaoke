"use client";

import { MAX_NAME_LENGTH, songsUntil, videoIdFromLink, vi as text } from "@karaoke/shared";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/Button";
import { Heading } from "@/components/Heading";
import { SongList } from "@/components/SongList";
import { Tabs } from "@/components/Tabs";
import { TextForm } from "@/components/TextForm";
import { useTextForm } from "@/lib/form";
import { useRoom } from "@/lib/room";
import { useGuestToken } from "@/lib/session";

type Tab = "find" | "queue";

export default function JoinPage() {
  return (
    <main className="mx-auto w-full max-w-[560px] space-y-6 px-4 py-6">
      <Suspense>
        <Join />
      </Suspense>
    </main>
  );
}

function Join() {
  const code = useSearchParams().get("room");
  const token = useGuestToken();
  if (!code) return <Heading title={text.guest.noRoomTitle} subtitle={text.guest.noRoom} />;
  return token && <GuestRoom key={code} code={code} token={token} />;
}

function GuestRoom({ code, token }: { code: string; token: string }) {
  const { room, send } = useRoom(code, "guest", token);
  const [tab, setTab] = useState<Tab>("find");
  const [renaming, setRenaming] = useState(false);
  const { state, name } = room;

  const linkForm = useTextForm(async (link) => {
    const videoId = videoIdFromLink(link);
    if (!videoId) return { text: text.guest.notALink, failed: true };
    const error = await send({ type: "add", videoId });
    return error ? { text: text.errors[error], failed: true } : { text: text.guest.added };
  });

  const nameForm = useTextForm(async (newName) => {
    const error = await send({ type: "rename", name: newName });
    if (error) return { text: text.errors[error], failed: true };
    setRenaming(false);
    return null;
  });

  if (room.status === "closed") {
    return <Heading title={text.closed[room.reason]} subtitle={text.guest.closedHint} />;
  }

  const queue = state?.current ? [state.current, ...state.upcoming] : [];

  return (
    <>
      <div className="space-y-2">
        <Heading title={text.guest.title} subtitle={name ? text.guest.name(name) : text.connection.connecting} />
        <p role="status" className="text-strong">
          {state && room.status === "connecting" && text.connection.reconnecting}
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
          <TextForm
            {...linkForm}
            primary
            autoComplete="off"
            label={text.guest.link}
            placeholder={text.guest.linkExample}
            submitLabel={linkForm.busy ? text.guest.adding : text.guest.add}
          />
        ) : (
          state && (
            <>
              <p role="status" className="text-strong">
                {turnText(songsUntil(state, name ?? ""))}
              </p>
              <SongList
                title={text.guest.queueTitle}
                label={text.songCount(queue.length)}
                songs={queue}
                emptyText={text.guest.queueEmpty}
                currentId={state.current?.id}
                mark={(song) => (song.singer === name ? text.guest.mine : undefined)}
              />
            </>
          )
        )}
      </div>

      {name && (
        <div className="space-y-4 border-t border-line pt-4">
          <Button aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>
            {renaming ? text.guest.cancelRename : text.guest.rename}
          </Button>
          {renaming && (
            <TextForm
              {...nameForm}
              autoComplete="nickname"
              maxLength={MAX_NAME_LENGTH}
              label={text.guest.newName}
              placeholder={name}
              submitLabel={text.guest.saveName}
            />
          )}
        </div>
      )}
    </>
  );
}

function turnText(songs: number | null) {
  if (songs === null) return text.guest.noTurn;
  return songs === 0 ? text.guest.myTurn : text.guest.turnAfter(songs);
}
