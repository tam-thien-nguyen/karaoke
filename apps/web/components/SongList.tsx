import type { Entry } from "@karaoke/shared";
import type { ReactNode } from "react";
import { Panel } from "./Panel";
import { SongRow } from "./SongRow";

type SongListProps = {
  title: string;
  label?: string;
  songs: Entry[];
  emptyText: string;
  currentId?: string;
  mark?: (song: Entry) => string | undefined;
  action?: (song: Entry) => ReactNode;
};

export function SongList({ title, label, songs, emptyText, currentId, mark, action }: SongListProps) {
  return (
    <Panel title={title} label={label}>
      {songs.length === 0 && <p className="px-4 py-3">{emptyText}</p>}
      <ol>
        {songs.map((song) => (
          <SongRow
            key={song.id}
            title={song.title}
            detail={song.singer}
            active={song.id === currentId}
            mark={mark?.(song)}
            action={action?.(song)}
          />
        ))}
      </ol>
    </Panel>
  );
}
