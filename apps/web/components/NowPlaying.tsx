import type { Entry } from "@karaoke/shared";

type NowPlayingProps = {
  current: Entry;
  next: Entry[];
  currentLabel: string;
  nextLabel: string;
};

/** The thin bar above the video. */
export function NowPlaying({ current, next, currentLabel, nextLabel }: NowPlayingProps) {
  return (
    <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-2 md:flex old:[&>*+*]:ml-6">
      <Song song={current} label={currentLabel} current />
      {next.map((song, index) => (
        <Song key={song.id} song={song} label={`${nextLabel} ${index + 1}`} />
      ))}
    </div>
  );
}

function Song({ song, label, current }: { song: Entry; label: string; current?: boolean }) {
  return (
    <div
      aria-current={current}
      className="min-w-0 flex-1 border-l-2 border-line pl-3 aria-[current]:flex-[1.5] aria-[current]:border-accent max-md:aria-[current]:col-span-2 nth-4:max-2xl:hidden"
    >
      <p className="label truncate 2xl:text-base">
        {label} · {song.singer}
      </p>
      <p className={`truncate text-strong ${current ? "font-medium 2xl:text-2xl" : "2xl:text-xl"}`}>{song.title}</p>
    </div>
  );
}
