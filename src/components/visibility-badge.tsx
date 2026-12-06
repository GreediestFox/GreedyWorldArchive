/** "Shared" or "GM only" chip, shown to the GM next to anything players may or may not see. */
export function VisibilityBadge({ visible }: { visible: boolean }) {
  return (
    <span className={`chip ${visible ? "border-[#5fd37a66] text-[#5fd37a]" : "text-muted"}`}>
      {visible ? "Shared" : "GM only"}
    </span>
  );
}
