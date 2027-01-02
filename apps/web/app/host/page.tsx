"use client";

import type { CloseReason, FailureCode, HostSession } from "@karaoke/shared";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Footer } from "@/components/Footer";
import { Heading } from "@/components/Heading";
import { HostScreen } from "@/components/HostScreen";
import { LanguageSelect } from "@/components/LanguageSelect";
import { NowPlaying } from "@/components/NowPlaying";
import { Panel } from "@/components/Panel";
import { QrCode } from "@/components/QrCode";
import { SongList } from "@/components/SongList";
import { TextForm } from "@/components/TextForm";
import { createRoom, replaceRoom } from "@/lib/api";
import { useTextForm } from "@/lib/form";
import {
  hostPhase,
  isFinishDue,
  isIpAddress,
  joinLink,
  useCountdown,
  useFullscreen,
  useIdle,
  type Finished,
} from "@/lib/host";
import { useText } from "@/lib/language";
import { useRoom } from "@/lib/room";
import { saveHostSession, useHostSession } from "@/lib/session";
import { useYouTubePlayer } from "@/lib/youtube";

const INVITE_SECONDS = 10;
const QR_SECONDS = 30;
const BUTTON_SECONDS = 3;

type SidePanel = "qr" | "list" | "newRoom";

export default function HostPage() {
  const session = useHostSession();
  const [lostReason, setLostReason] = useState<CloseReason | null>(null);
  const [soundAllowed, setSoundAllowed] = useState(false);

  if (session === undefined) return null;
  if (isIpAddress(location.hostname)) return <OpenByName />;
  if (session === null) return <SignIn reason={lostReason} onOpened={() => setSoundAllowed(true)} />;
  return (
    <HostRoom
      key={session.code}
      session={session}
      soundAllowed={soundAllowed}
      onAllowSound={() => setSoundAllowed(true)}
      onLost={(reason) => {
        setLostReason(reason);
        saveHostSession(null);
      }}
    />
  );
}

/** Keeps the songs safe: on such a page YouTube refuses most of them, as if the videos were broken. */
function OpenByName() {
  const text = useText();
  const link = new URL(location.href);
  link.hostname = "localhost";
  return (
    <main className="mx-auto grid w-full max-w-[480px] gap-6 px-4 py-16">
      <Heading title={text.host.ipTitle} subtitle={text.host.ipSubtitle} aside={<LanguageSelect />} />
      <a href={link.href} className="justify-self-start py-2.5 text-strong underline decoration-accent underline-offset-4">
        {link.href}
      </a>
    </main>
  );
}

function SignIn({ reason, onOpened }: { reason: CloseReason | null; onOpened: () => void }) {
  const text = useText();
  const form = useTextForm(async (password) => {
    const result = await createRoom(password);
    if ("error" in result) return { say: (text) => text.errors[result.error], failed: true };
    onOpened();
    saveHostSession(result);
    return null;
  });

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-4 pt-16 pb-6 old:min-h-screen">
      <div className="mb-6 grid gap-6">
        <Heading title={text.host.signInTitle} subtitle={text.host.signInSubtitle} aside={<LanguageSelect />} />
        {reason && (
          <p role="status" className="text-strong">
            {text.closed[reason]}
          </p>
        )}
        <TextForm
          {...form}
          primary
          type="password"
          autoComplete="current-password"
          label={text.host.password}
          submitLabel={form.busy ? text.host.openingRoom : text.host.openRoom}
        />
      </div>
      <Footer />
    </main>
  );
}

type HostRoomProps = {
  session: HostSession;
  soundAllowed: boolean;
  onAllowSound: () => void;
  onLost: (reason: CloseReason) => void;
};

function HostRoom({ session, soundAllowed, onAllowSound, onLost }: HostRoomProps) {
  const text = useText();
  const { room, send, connect } = useRoom(session.code, "host", session.hostToken);
  const [startedIds, setStartedIds] = useState<string[]>([]);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [refusedTitle, setRefusedTitle] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<SidePanel | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [panelError, setPanelError] = useState<FailureCode | null>(null);
  const { canFullscreen, isFullscreen, toggleFullscreen } = useFullscreen();

  const state = room.status === "closed" ? null : room.state;
  const current = state?.current ?? null;
  const upcoming = state?.upcoming ?? [];
  const phase = state && hostPhase(state, startedIds);
  const isPlaying = phase === "playing";
  const isOver = current !== null && current.id === finished?.entryId;

  // The other screens already show the code.
  const panel = openPanel === "qr" && !isPlaying ? null : openPanel;
  const buttonsHidden = useIdle(isPlaying && !panel, BUTTON_SECONDS);

  const container = useYouTubePlayer(isPlaying && !isOver ? current : null, (entryId, reason) => {
    setFinished({ entryId, reason });
    if (reason === "unplayable" && current) setRefusedTitle(current.title);
  });

  const finishDue = isFinishDue(room, finished);
  const sendFinish = useEffectEvent(() => finished && send({ type: "finish", ...finished }));
  useEffect(() => {
    if (finishDue) void sendFinish();
  }, [finishDue]);

  // Creating a new room closes this one, sometimes before the answer with the new session arrives.
  const lostReason =
    room.status === "closed" && room.reason !== "host_replaced" && !replacing ? room.reason : null;
  const reportLost = useEffectEvent(onLost);
  useEffect(() => {
    if (lostReason) reportLost(lostReason);
  }, [lostReason]);

  const countsDown = phase === "invite" && soundAllowed && !isOver;
  const startsIn = useCountdown(countsDown && current ? current.id : null, INVITE_SECONDS, startSong);
  const qrHidesIn = useCountdown(openPanel === "qr" ? openPanel : null, QR_SECONDS, () => setOpenPanel(null));

  function startSong() {
    setRefusedTitle(null);
    if (current) setStartedIds([current.id]);
  }

  /** The host pressed a button, so the next song starts without an invitation. */
  function skip(entryId: string) {
    setRefusedTitle(null);
    if (upcoming.length > 0) setStartedIds([...startedIds, upcoming[0].id]);
    setFinished({ entryId, reason: "skipped" });
  }

  function toggle(next: SidePanel) {
    setPanelError(null);
    setOpenPanel(panel === next ? null : next);
  }

  async function remove(entryId: string) {
    setPanelError(await send({ type: "remove", entryId }));
  }

  async function openNewRoom() {
    setReplacing(true);
    setPanelError(null);
    const result = await replaceRoom(session);
    if (!("error" in result)) return saveHostSession(result);
    setPanelError(result.error);
    setReplacing(false);
  }

  const qr = { link: joinLink(location.href, session.code, process.env.LAN_ADDRESS), label: text.host.qrLabel };

  return (
    // Browsers allow sound after any click on the page.
    <main
      onClick={onAllowSound}
      className={`flex h-dvh flex-col gap-4 p-4 old:h-screen ${buttonsHidden ? "cursor-none" : ""}`}
    >
      <header className="flex flex-col gap-x-6 gap-y-3 lg:flex-row lg:items-center old:mb-4 old:[&>*+*]:ml-6">
        {isPlaying && current ? (
          <NowPlaying
            current={current}
            next={upcoming.slice(0, 3)}
            currentLabel={text.host.now}
            nextLabel={text.host.next}
          />
        ) : (
          <p className="label flex-1 tracking-wider">{text.host.room(session.code)}</p>
        )}
        <p role="status" className="text-strong">
          {state && room.status === "connecting"
            ? text.connection.reconnecting
            : refusedTitle && text.host.refused(refusedTitle)}
        </p>
        {state && (
          <div
            className={`flex shrink-0 flex-wrap items-center gap-2 old:[&>*+*]:ml-2 ${
              // On wide screens the songs take the free place. On narrow ones that would resize the video.
              buttonsHidden ? "not-has-focus-visible:max-lg:invisible not-has-focus-visible:lg:hidden old:hidden" : ""
            }`}
          >
            {isPlaying && (
              <Button aria-expanded={panel === "qr"} onClick={() => toggle("qr")}>
                {text.host.showQr}
              </Button>
            )}
            {current && (
              <>
                <Button aria-expanded={panel === "list"} onClick={() => toggle("list")}>
                  {text.host.list}
                </Button>
                <Button disabled={isOver} onClick={() => skip(current.id)}>
                  {text.host.skip}
                </Button>
              </>
            )}
            <Button aria-expanded={panel === "newRoom"} onClick={() => toggle("newRoom")}>
              {text.host.newRoom}
            </Button>
            {canFullscreen && (
              <Button onClick={toggleFullscreen}>
                {isFullscreen ? text.host.exitFullscreen : text.host.fullscreen}
              </Button>
            )}
            {!isPlaying && <LanguageSelect />}
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* The player has to stay mounted, so between songs it is only hidden. */}
        <div
          className={
            isPlaying
              ? `@container-size flex min-h-0 min-w-0 flex-1 justify-center lg:items-center ${
                  panel ? "max-lg:aspect-video max-lg:flex-none" : ""
                }`
              : "hidden"
          }
        >
          <div ref={container} className="aspect-video h-fit w-[min(100cqw,calc(100cqh*16/9))] bg-surface old:size-full" />
        </div>

        {phase === "empty" && (
          <HostScreen title={text.host.emptyTitle} subtitle={text.host.emptySubtitle} qr={qr} />
        )}
        {phase === "invite" && current && (
          <HostScreen title={text.host.inviteTitle(current.singer)} subtitle={current.title} qr={qr}>
            <div className="flex flex-wrap items-center gap-4 old:[&>*+*]:ml-4">
              <Button primary large disabled={isOver} onClick={startSong}>
                {soundAllowed ? text.host.singNow : text.host.start}
              </Button>
              <p className="2xl:text-xl">{soundAllowed ? text.host.startsIn(startsIn) : text.host.startHint}</p>
            </div>
          </HostScreen>
        )}
        {room.status === "closed" && room.reason === "host_replaced" && (
          <HostScreen title={text.closed.host_replaced} subtitle={text.host.replacedSubtitle}>
            <Button primary large onClick={connect}>
              {text.host.playHere}
            </Button>
          </HostScreen>
        )}
        {room.status === "connecting" && !state && <p role="status">{text.connection.connecting}</p>}

        {state && panel && (
          <aside className="grid min-h-0 flex-1 auto-rows-max content-start gap-3 overflow-y-auto lg:w-[30%] lg:flex-none old:ml-4">
            {panel === "qr" && (
              <Panel title={text.host.scanToAdd} label={text.host.hidesIn(qrHidesIn)}>
                <div className="p-4">
                  <div className="mx-auto max-lg:max-w-[30dvh]">
                    <QrCode {...qr} />
                  </div>
                </div>
              </Panel>
            )}
            {panel === "list" && (
              <SongList
                title={text.host.list}
                label={text.songCount(upcoming.length)}
                emptyText={text.host.listEmpty}
                songs={upcoming.map(({ id, title, singer }) => ({
                  id,
                  title,
                  detail: singer,
                  action: (
                    <Button aria-label={text.removeSong(title)} onClick={() => remove(id)}>
                      {text.remove}
                    </Button>
                  ),
                }))}
              />
            )}
            {panel === "newRoom" && (
              <Panel title={text.host.newRoomQuestion}>
                <div className="grid gap-4 p-4">
                  <p>{text.host.newRoomWarning}</p>
                  <div className="flex flex-wrap gap-2 old:[&>*+*]:ml-2">
                    <Button disabled={replacing} onClick={openNewRoom}>
                      {replacing ? text.host.creatingRoom : text.host.newRoom}
                    </Button>
                    <Button disabled={replacing} onClick={() => setOpenPanel(null)}>
                      {text.host.keepRoom}
                    </Button>
                  </div>
                </div>
              </Panel>
            )}
            <p role="status" className="text-strong">
              {panelError && text.errors[panelError]}
            </p>
          </aside>
        )}
      </div>
    </main>
  );
}
