import { formatMessageTimestamp } from "@/utils/chat";

export interface RoomItemProps {
  /** Gig name shown as the room title (`ChatRoom.name`). */
  gigName: string;
  /** Resolved counterparty display name (OQ-F1), when known. */
  counterpartyName?: string;
  createdAt: string;
  onClick: () => void;
}

/**
 * RoomItem Component
 *
 * Displays a chat room entry in the chat list. `/v1` rooms no longer carry a
 * last-message preview (OQ-F1), so the row shows the gig name plus the
 * counterparty and the room's created time.
 */
export function RoomItem({
  gigName,
  counterpartyName,
  createdAt,
  onClick,
}: RoomItemProps) {
  const formattedTimestamp = formatMessageTimestamp(createdAt);

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col gap-2 border-b border-neutral-200 px-4 py-3 text-left transition-colors active:bg-neutral-50"
    >
      {/* Top row: gig name and timestamp */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-primary">{gigName}</h3>
        <span className="text-xs text-tertiary">{formattedTimestamp}</span>
      </div>

      {/* Counterparty */}
      {counterpartyName && <p className="text-xs text-tertiary">{counterpartyName}</p>}
    </button>
  );
}
