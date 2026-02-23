interface ConnectionBadgeProps {
  connected: boolean;
  reconnecting: boolean;
}

export const ConnectionBadge = ({ connected, reconnecting }: ConnectionBadgeProps) => {
  const label = connected ? "Connected" : reconnecting ? "Reconnecting..." : "Disconnected";
  const classes = connected
    ? "bg-emerald-100 text-emerald-700 border-emerald-300"
    : reconnecting
      ? "bg-amber-100 text-amber-700 border-amber-300"
      : "bg-rose-100 text-rose-700 border-rose-300";

  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${classes}`}>{label}</span>
  );
};
