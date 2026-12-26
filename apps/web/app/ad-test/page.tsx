"use client";

import type { FinishReason } from "@karaoke/shared";
import { useReducer, useState } from "react";
import { Button } from "@/components/Button";
import { Heading } from "@/components/Heading";
import { Panel } from "@/components/Panel";
import { SongRow } from "@/components/SongRow";
import { useYouTubePlayer } from "@/lib/youtube";
import { songs } from "./songs";
import { describeSong, emptyRun, report, testRun } from "./test-run";

export default function AdTestPage() {
  const [run, dispatch] = useReducer(testRun, emptyRun);
  const [copied, setCopied] = useState(false);
  const { current } = run.room;
  const finished = songs.filter((song) => run.log[song.id]?.outcome).length;

  const finishSong = (entryId: string, reason: FinishReason) =>
    dispatch({ type: "finish", entryId, reason });

  const { container, player } = useYouTubePlayer(current, {
    onEnded: (entryId) => finishSong(entryId, "ended"),
    onUnplayable: (entryId) => finishSong(entryId, "unplayable"),
  });

  async function copyReport() {
    await navigator.clipboard.writeText(report(songs, run.log));
    setCopied(true);
  }

  function markAd() {
    if (!current || !player) return;
    dispatch({ type: "ad", entryId: current.id, seconds: player.currentTime() });
    setCopied(false);
  }

  return (
    <main className="mx-auto grid w-full max-w-[1400px] items-start gap-8 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="space-y-5">
        <Heading title="Thử quảng cáo." subtitle={`${songs.length} bài, phát lần lượt.`} />
        <p className="max-w-[60ch]">
          Bấm Bắt đầu và để các bài tự phát. Mỗi lần thấy quảng cáo, bấm Vừa thấy quảng cáo. Xong thì bấm Chép kết
          quả và dán vào chat.
        </p>
        <div ref={container} className="aspect-video w-full border border-line bg-surface" />
        <div className="flex flex-wrap gap-2">
          {current ? (
            <>
              <Button primary onClick={markAd}>
                Vừa thấy quảng cáo
              </Button>
              <Button onClick={() => player?.seekNearEnd()}>Tua gần cuối</Button>
              <Button onClick={() => finishSong(current.id, "skipped")}>Bỏ qua</Button>
            </>
          ) : (
            <Button primary disabled={!player} onClick={() => dispatch({ type: "start", songs })}>
              Bắt đầu
            </Button>
          )}
          <Button disabled={run.room.version === 0} onClick={copyReport}>
            {copied ? "Đã chép" : "Chép kết quả"}
          </Button>
        </div>
      </section>
      <Panel title="Danh sách" label={`${finished} / ${songs.length}`}>
        <ol>
          {songs.map((song) => (
            <SongRow
              key={song.id}
              title={song.title}
              detail={run.log[song.id] ? describeSong(run.log[song.id]) : song.singer}
              active={song.id === current?.id}
            />
          ))}
        </ol>
      </Panel>
    </main>
  );
}
