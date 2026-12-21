import { Server, CloudOff, Clock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function SyncStatusWidget({ lastSync }) {
  const { isMoodleOnline } = useAuth();

  return (
    <div
      className={`hidden md:inline-flex items-center gap-2 rounded-full border px-2.5 xl:px-3 py-1.5 text-xs shrink-0 transition-colors ${
        isMoodleOnline
          ? "border-primary/30 bg-primary/10 text-foreground"
          : "border-border bg-muted/50 text-muted-foreground"
      }`}
      title={
        isMoodleOnline
          ? `Serveur Moodle en ligne${lastSync ? ` · Synchro : ${lastSync}` : ""}`
          : "Serveur Moodle hors-ligne"
      }
    >
      {isMoodleOnline ? (
        <>
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
          </span>
          <span className="hidden xl:inline-flex items-center gap-1 font-semibold text-primary">
            <Server className="h-3.5 w-3.5" />
            <span>Serveur en ligne</span>
          </span>
        </>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
          <CloudOff className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          <span className="hidden xl:inline">Hors-ligne</span>
        </span>
      )}

      {lastSync && (
        <span className="hidden 2xl:inline-flex items-center gap-1 text-[11px] text-muted-foreground border-l border-border pl-2">
          <Clock className="h-3 w-3" />
          {lastSync}
        </span>
      )}
    </div>
  );
}
