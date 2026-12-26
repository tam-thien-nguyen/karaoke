type TabsProps<Id extends string> = {
  label: string;
  tabs: { id: Id; text: string }[];
  active: Id;
  onSelect: (id: Id) => void;
};

/** The page renders the content of the active tab in an element with the id `panel`. */
export function Tabs<Id extends string>({ label, tabs, active, onSelect }: TabsProps<Id>) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 rounded-full border border-line bg-surface p-1">
      {tabs.map(({ id, text }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`tab-${id}`}
          aria-selected={id === active}
          aria-controls="panel"
          onClick={() => onSelect(id)}
          className="h-10 flex-1 cursor-pointer rounded-full font-medium aria-selected:bg-raised aria-selected:text-strong"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
