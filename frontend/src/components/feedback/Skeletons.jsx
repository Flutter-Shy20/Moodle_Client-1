import { Skeleton } from "@/components/ui/skeleton";

// Squelettes : la forme de la page apparaît tout de suite, à la place d'un rond qui tourne.
// Le texte « Chargement… » reste lisible pour les lecteurs d'écran (sr-only).

/** Page de détail : bandeau, onglets, contenu principal et colonne latérale */
export function DetailSkeleton({ label }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="bg-primary/10 px-4 pb-10 pt-8 sm:px-6 sm:rounded-b-[1.5rem] rounded-b-2xl">
        <div className="mx-auto max-w-6xl space-y-3">
          <Skeleton className="h-4 w-28 bg-primary/15" />
          <Skeleton className="h-9 w-2/3 max-w-lg bg-primary/15" />
          <Skeleton className="h-4 w-1/3 max-w-xs bg-primary/15" />
        </div>
      </div>
      <div className="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
        <div className="mb-6 flex gap-2">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-24 rounded-lg" />)}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
                <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Document en cours d'ouverture : une feuille avec des lignes de texte */
export function DocumentSkeleton({ label, pages = 1, width }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-6" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: pages }, (_, p) => (
        <div
          key={p}
          className="w-full max-w-3xl space-y-3 rounded-md bg-card p-8 shadow-sm sm:p-12"
          style={{ aspectRatio: "1 / 1.35", ...(width ? { maxWidth: width } : {}) }}
        >
          <Skeleton className="mb-6 h-6 w-1/2" />
          {[92, 100, 96, 88, 100, 70].map((w, i) => <Skeleton key={i} className="h-3" style={{ width: `${w}%` }} />)}
          <Skeleton className="mt-6 h-32 w-full" />
          {[100, 94, 60].map((w, i) => <Skeleton key={i} className="h-3" style={{ width: `${w}%` }} />)}
        </div>
      ))}
    </div>
  );
}
