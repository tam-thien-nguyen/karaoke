import { Panel } from "./Panel";
import { SongRow, type SongRowProps } from "./SongRow";

type SongListProps = {
  title: string;
  label?: string;
  songs: (SongRowProps & { id: string })[];
  emptyText?: string;
};

export function SongList({ title, label, songs, emptyText }: SongListProps) {
  return (
    <Panel title={title} label={label}>
      {songs.length === 0 && <p className="px-4 py-3">{emptyText}</p>}
      <ol>
        {songs.map(({ id, ...song }) => (
          <SongRow key={id} {...song} />
        ))}
      </ol>
    </Panel>
  );
}
