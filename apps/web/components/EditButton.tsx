type EditButtonProps = {
  label: string;
  open: boolean;
  onClick: () => void;
};

/** A pencil that sits in a line of text and opens a form. It turns into a cross that closes the form. */
export function EditButton({ label, open, onClick }: EditButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={onClick}
      // Larger than the line it sits in, so a finger can hit it.
      className="-my-3 inline-grid size-11 cursor-pointer place-items-center rounded-full align-middle text-accent hover:text-strong"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-[18px]"
      >
        <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3"} />
      </svg>
    </button>
  );
}
