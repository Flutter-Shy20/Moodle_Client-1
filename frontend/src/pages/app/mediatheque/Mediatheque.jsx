import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageHeader from "@/components/layout/PageHeader";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  FileText,
  Video,
  Image,
  FileArchive,
  File,
  Download,
  Eye,
  RefreshCw,
  CloudDownload,
  Loader2,
  CloudOff,
  HardDrive,
  Trash2,
} from "lucide-react";
import { getAllLocalFiles, downloadFile, removeLocalFile, isRemovableFile } from "@/services/files.service";
import { useOpenFile } from "@/hooks/useOpenFile";
import StoragePanel from "@/components/storage/StoragePanel";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { forgetDownloadedFiles, loadDownloadedFiles, saveDownloadedFiles } from "@/utils/downloads";
import { notifyError } from "@/utils/errors";
import ErrorState from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

// Helper for formatting file size
function formatBytes(bytes, decimals = 2) {
  if (!bytes) return "0 Octet";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Octets", "Ko", "Mo", "Go", "To"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

// Function to get icon and color config according to file extension/mimetype
function getFileTypeConfig(filename, mimeType) {
  const ext = filename?.split(".").pop()?.toLowerCase() || "";
  const mime = mimeType?.toLowerCase() || "";

  if (ext === "pdf" || mime.includes("pdf")) {
    return { icon: FileText, bg: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20", label: "PDF" };
  }
  if (["doc", "docx", "txt", "rtf", "odt"].includes(ext) || mime.includes("text") || mime.includes("word")) {
    return { icon: FileText, bg: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20", label: "Document" };
  }
  if (["xls", "xlsx", "csv", "ods"].includes(ext) || mime.includes("excel") || mime.includes("spreadsheet")) {
    return { icon: FileText, bg: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20", label: "Tableur" };
  }
  if (["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(ext) || mime.includes("image")) {
    return { icon: Image, bg: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20", label: "Image" };
  }
  if (["mp4", "mkv", "avi", "mov", "webm"].includes(ext) || mime.includes("video")) {
    return { icon: Video, bg: "bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/20", label: "Vidéo" };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext) || mime.includes("zip") || mime.includes("archive")) {
    return { icon: FileArchive, bg: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20", label: "Archive" };
  }

  return { icon: File, bg: "bg-muted/40 text-muted-foreground border-border", label: "Fichier" };
}

/** Choix exclusif en pastilles sur un rail gris (même style que les onglets des Devoirs) */
function SegmentedFilter({ label, value, onChange, options }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
            value === option.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function Mediatheque() {
  const { t } = useTranslation();
  const { isOnline } = useAuth();
  const openFile = useOpenFile();
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState([]);
  // ?q=… (venant de la recherche globale) pré-remplit le champ de recherche
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  useEffect(() => {
    if (urlQuery) setSearchQuery(urlQuery);
  }, [urlQuery]);
  const [activeTypeFilter, setActiveTypeFilter] = useState("all");
  const [activeOfflineFilter, setActiveOfflineFilter] = useState("all");
  const [downloadingIds, setDownloadingIds] = useState(new Set());
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Fichiers téléchargés par ce profil
  const [downloadedFiles, setDownloadedFiles] = useState(loadDownloadedFiles);

  const [loadError, setLoadError] = useState(null);
  const [storageOpen, setStorageOpen] = useState(false);
  const [removingIds, setRemovingIds] = useState(new Set());

  const loadFiles = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await getAllLocalFiles();
      setFiles(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(error);
      // Rechargement silencieux (après un téléchargement) : toast ; premier chargement : erreur dans la page
      if (silent) notifyError(error, t("mediaPage.loadError"));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  useEffect(() => {
    saveDownloadedFiles(downloadedFiles);
  }, [downloadedFiles]);

  const handleDownload = async (fileId) => {
    if (!isOnline) {
      toast.error(t("nav.offlineMode"), { description: t("nav.syncRequired") });
      return;
    }

    try {
      setDownloadingIds((prev) => new Set([...prev, fileId]));
      await downloadFile(fileId);
      setDownloadedFiles((prev) => new Set([...prev, fileId]));
      toast.success(t("mediaPage.downloaded"));
      await loadFiles(true); // reload list silently
    } catch (error) {
      notifyError(error, t("mediaPage.actionError"));
    } finally {
      setDownloadingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(fileId);
        return copy;
      });
    }
  };

  // Retire la copie hors ligne : le fichier reste listé, téléchargeable à nouveau
  const handleRemoveLocal = async (file) => {
    try {
      setRemovingIds((prev) => new Set([...prev, file.id]));
      await removeLocalFile(file.id);
      setDownloadedFiles(forgetDownloadedFiles([file.id]));
      toast.success(t("storage.removed", { name: file.filename }), { description: t("storage.redownloadHint") });
      await loadFiles(true);
    } catch (error) {
      notifyError(error, t("storage.removeError"));
    } finally {
      setRemovingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(file.id);
        return copy;
      });
    }
  };

  // Après « Libérer » dans le panneau de stockage
  const handleFreed = async () => {
    setDownloadedFiles(loadDownloadedFiles());
    await loadFiles(true);
  };

  // PDF et vidéos : lecteur intégré (reprise) ; le reste : navigateur
  const handleOpen = async (file) => {
    try {
      await openFile({ id: file.id, filename: file.filename, mimeType: file.mimeType });
    } catch (error) {
      notifyError(error, t("mediaPage.actionError"));
    }
  };

  // Download all pending files
  const handleDownloadAll = async () => {
    const pending = files.filter((f) => !f.isDownloaded && !downloadedFiles.has(f.id));
    if (pending.length === 0) {
      toast.info(t("mediaPage.allDownloaded"));
      return;
    }

    if (!isOnline) {
      toast.error(t("nav.offlineMode"), { description: t("nav.syncRequired") });
      return;
    }

    try {
      setBulkDownloading(true);
      toast.info(t("mediaPage.downloading"));
      
      let successCount = 0;
      for (const file of pending) {
        try {
          await downloadFile(file.id);
          setDownloadedFiles((prev) => new Set([...prev, file.id]));
          successCount++;
        } catch (err) {
          console.warn(`Échec téléchargement : ${file.filename}`, err);
        }
      }

      if (successCount === pending.length) {
        toast.success(t("mediaPage.allDownloaded"));
      } else {
        toast.warning(t("mediaPage.partial", { done: successCount, total: pending.length }));
      }
      await loadFiles(true);
    } catch (error) {
      notifyError(error, t("mediaPage.bulkError"));
    } finally {
      setBulkDownloading(false);
    }
  };

  // Stats calculation
  const totalFiles = files.length;
  const offlineFilesCount = files.filter((f) => f.isDownloaded || downloadedFiles.has(f.id)).length;
  const onlineOnlyCount = totalFiles - offlineFilesCount;

  // Filter application
  const filteredFiles = files.filter((file) => {
    // Search query
    const matchQuery = file.filename?.toLowerCase().includes(searchQuery.toLowerCase());
    
    // File Type grouping
    let matchType = true;
    const ext = file.filename?.split(".").pop()?.toLowerCase() || "";
    if (activeTypeFilter === "docs") {
      matchType = ["pdf", "doc", "docx", "txt", "rtf", "odt", "xls", "xlsx", "csv"].includes(ext);
    } else if (activeTypeFilter === "images") {
      matchType = ["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(ext);
    } else if (activeTypeFilter === "videos") {
      matchType = ["mp4", "mkv", "avi", "mov", "webm"].includes(ext);
    } else if (activeTypeFilter === "archives") {
      matchType = ["zip", "rar", "7z", "tar", "gz"].includes(ext);
    }

    // Cache / Offline status filtering
    let matchOffline = true;
    const isCached = file.isDownloaded || downloadedFiles.has(file.id);
    if (activeOfflineFilter === "cached") {
      matchOffline = isCached;
    } else if (activeOfflineFilter === "pending") {
      matchOffline = !isCached;
    }

    return matchQuery && matchType && matchOffline;
  });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
    <PageHeader
      variant="banner"
      overlap={false}
      width="max-w-7xl"
      title={t("mediaPage.title")}
      subtitle={t("mediaPage.subtitle")}
      actions={<>
          <Button
            onClick={() => loadFiles()}
            variant="ghost"
            size="sm"
            disabled={loading}
            className="bg-white/25 text-inherit hover:bg-white/35 hover:text-inherit border-0 h-10 w-10 rounded-lg px-0"
            title={t("mediaPage.refresh")}
            aria-label={t("mediaPage.refresh")}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>

          <Button
            onClick={handleDownloadAll}
            disabled={bulkDownloading || loading}
            size="sm"
            className="bg-card text-foreground shadow-md hover:bg-muted h-10 rounded-lg px-4 font-semibold gap-2"
          >
            {bulkDownloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t("mediaPage.downloading")}
              </>
            ) : (
              <>
                <CloudDownload className="w-4 h-4" />
                {t("mediaPage.downloadAll")}
              </>
            )}
          </Button>
      </>}
    />
    <div className="px-4 sm:px-6 lg:px-8 py-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Chiffres clés : une seule bande, trois colonnes */}
      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card">
        {[
          { label: t("mediaPage.title"), value: totalFiles, tone: "text-foreground" },
          { label: t("mediaPage.availableOffline"), value: offlineFilesCount, tone: "text-emerald-600 dark:text-emerald-400" },
          { label: t("mediaPage.onlineOnly"), value: onlineOnlyCount, tone: "text-muted-foreground" },
        ].map(({ label, value, tone }) => (
          <div key={label} className="px-3 py-3 sm:px-6 sm:py-4">
            <p className="text-xs sm:text-sm text-muted-foreground leading-tight">{label}</p>
            <p className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="-mt-2 flex justify-end sm:-mt-3">
        <Button variant="link" size="sm" className="h-auto px-0 text-muted-foreground hover:text-primary gap-1.5" onClick={() => setStorageOpen(true)}>
          <HardDrive className="h-3.5 w-3.5" aria-hidden />
          {t("storage.manage")}
        </Button>
      </div>

      <Dialog open={storageOpen} onOpenChange={setStorageOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("storage.title")}</DialogTitle>
            <DialogDescription>{t("storage.desc")}</DialogDescription>
          </DialogHeader>
          <StoragePanel onFreed={handleFreed} refreshKey={files.length + offlineFilesCount} />
        </DialogContent>
      </Dialog>

      {/* Recherche et filtres */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            placeholder={t("mediaPage.searchPlaceholder")}
            aria-label={t("mediaPage.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-11 rounded-xl bg-card"
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <SegmentedFilter
            label={t("mediaPage.availability")}
            value={activeOfflineFilter}
            onChange={setActiveOfflineFilter}
            options={[
              { id: "all", label: t("mediaPage.all") },
              { id: "cached", label: t("common.offline") },
              { id: "pending", label: t("common.online") },
            ]}
          />
          <SegmentedFilter
            label={t("mediaPage.fileType")}
            value={activeTypeFilter}
            onChange={setActiveTypeFilter}
            options={[
              { id: "all", label: t("mediaPage.all") },
              { id: "docs", label: t("mediaPage.docs", { defaultValue: "Documents" }) },
              { id: "images", label: t("mediaPage.images", { defaultValue: "Images" }) },
              { id: "videos", label: t("mediaPage.videos", { defaultValue: "Videos" }) },
              { id: "archives", label: t("mediaPage.archives", { defaultValue: "Archives" }) },
            ]}
          />
        </div>
      </div>

      {/* LISTE DES FICHIERS */}
      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border" aria-busy="true">
          <span className="sr-only">{t("pageLoader.text")}</span>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3.5 p-4">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-9 w-28 rounded-xl" />
            </div>
          ))}
        </div>
      ) : loadError && files.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <ErrorState error={loadError} title={t("mediaPage.loadError")} onRetry={() => loadFiles()} />
        </div>
      ) : filteredFiles.length === 0 ? (
        <Card className="border border-dashed border-border rounded-xl p-8 sm:p-16 text-center shadow-none bg-card/50 gap-0">
          <CloudOff className="mx-auto h-10 w-10 text-muted-foreground mb-4" aria-hidden="true" />
          {files.length === 0 ? (
            <>
              <h3 className="text-lg font-semibold text-foreground">{t("mediaPage.emptyTitle")}</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto mt-2">{t("mediaPage.emptyHint")}</p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-semibold text-foreground">{t("mediaPage.noMatchTitle")}</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto mt-2">{t("mediaPage.noMatchHint")}</p>
            </>
          )}
        </Card>
      ) : (
        <Card className="border border-border rounded-xl shadow-none bg-card overflow-hidden py-0 gap-0">
          <div className="divide-y divide-border">
            {filteredFiles.map((file) => {
              const fileIdConfig = getFileTypeConfig(file.filename, file.mimeType);
              const IconComponent = fileIdConfig.icon;
              const isLocal = file.isDownloaded || downloadedFiles.has(file.id);
              const isCurrentDownloading = downloadingIds.has(file.id);

              return (
                <div
                  key={file.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-4 hover:bg-muted/40 transition-colors gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                    <div className={`p-2.5 rounded-xl border flex-shrink-0 ${fileIdConfig.bg}`}>
                      <IconComponent className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-foreground truncate" title={file.filename}>
                        {file.filename}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-muted-foreground font-semibold text-xs">{formatBytes(file.fileSize)}</span>
                        <div className="w-1 h-1 rounded-full bg-border"></div>
                        <span className="text-muted-foreground font-semibold text-xs">{fileIdConfig.label}</span>
                        {isLocal ? (
                          <Badge variant="secondary" className="bg-success/10 text-success hover:bg-success/10 font-bold border border-success/20 text-xs h-5 py-0 px-2 rounded-md">
                            {t("common.offline")}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-muted text-muted-foreground hover:bg-muted font-bold border border-border text-xs h-5 py-0 px-2 rounded-md">
                            {t("common.online")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    {isLocal && isRemovableFile(file) && (
                      <Button
                        onClick={() => handleRemoveLocal(file)}
                        disabled={removingIds.has(file.id)}
                        size="icon"
                        variant="ghost"
                        className="h-9 w-9 text-muted-foreground hover:text-destructive"
                        title={t("storage.removeOne")}
                        aria-label={`${t("storage.removeOne")} : ${file.filename}`}
                      >
                        {removingIds.has(file.id) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </Button>
                    )}
                    {isLocal ? (
                      <Button
                        onClick={() => handleOpen(file)}
                        size="sm"
                        variant="outline"
                        className="h-9 px-3.5 gap-1.5"
                      >
                        <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        {t("common.open", { defaultValue: "Open" })}
                      </Button>
                    ) : (
                      <Button
                        onClick={() => handleDownload(file.id)}
                        disabled={isCurrentDownloading}
                        size="sm"
                        variant="outline"
                        className="h-9 px-3.5 gap-1.5 [&_svg]:text-primary"
                      >
                        {isCurrentDownloading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {t("mediaPage.downloading")}
                          </>
                        ) : (
                          <>
                            <CloudDownload className="w-4 h-4" />
                            {t("mediaPage.download")}
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
    </div>
  );
}
