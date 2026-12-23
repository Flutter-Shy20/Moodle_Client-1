import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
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
  CheckCircle2,
  RefreshCw,
  FolderLock,
  CloudDownload,
  Loader2,
  Info,
  Server,
  CloudOff,
  Cloud,
} from "lucide-react";
import { getAllLocalFiles, downloadFile, serveFile } from "@/services/files.service";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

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
    return { icon: FileText, bg: "bg-red-50 text-red-600 border-red-100", label: "PDF" };
  }
  if (["doc", "docx", "txt", "rtf", "odt"].includes(ext) || mime.includes("text") || mime.includes("word")) {
    return { icon: FileText, bg: "bg-blue-50 text-blue-600 border-blue-100", label: "Document" };
  }
  if (["xls", "xlsx", "csv", "ods"].includes(ext) || mime.includes("excel") || mime.includes("spreadsheet")) {
    return { icon: FileText, bg: "bg-emerald-50 text-emerald-600 border-emerald-100", label: "Tableur" };
  }
  if (["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(ext) || mime.includes("image")) {
    return { icon: Image, bg: "bg-purple-50 text-purple-600 border-purple-100", label: "Image" };
  }
  if (["mp4", "mkv", "avi", "mov", "webm"].includes(ext) || mime.includes("video")) {
    return { icon: Video, bg: "bg-pink-50 text-pink-600 border-pink-100", label: "Vidéo" };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext) || mime.includes("zip") || mime.includes("archive")) {
    return { icon: FileArchive, bg: "bg-amber-50 text-amber-600 border-amber-100", label: "Archive" };
  }

  return { icon: File, bg: "bg-muted/40 text-muted-foreground border-slate-100", label: "Fichier" };
}

export default function Mediatheque() {
  const { t } = useTranslation();
  const { isOnline } = useAuth();
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTypeFilter, setActiveTypeFilter] = useState("all");
  const [activeOfflineFilter, setActiveOfflineFilter] = useState("all");
  const [downloadingIds, setDownloadingIds] = useState(new Set());
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Sync set with localStorage
  const [downloadedFiles, setDownloadedFiles] = useState(() => {
    const stored = localStorage.getItem("downloadedFiles");
    return stored ? new Set(JSON.parse(stored)) : new Set();
  });

  const loadFiles = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await getAllLocalFiles();
      setFiles(data);
    } catch (error) {
      console.error("Erreur réceptacle médiathèque:", error);
      toast.error(t("common.error"));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  useEffect(() => {
    localStorage.setItem("downloadedFiles", JSON.stringify([...downloadedFiles]));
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
      toast.success(t("commonExtra.saveSuccess"));
      await loadFiles(true); // reload list silently
    } catch (error) {
      toast.error(t("common.error"), { description: error.message || t("common.error") });
    } finally {
      setDownloadingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(fileId);
        return copy;
      });
    }
  };

  const handleOpen = async (fileId) => {
    try {
      const blobUrl = await serveFile(fileId);
      window.open(blobUrl, "_blank");
      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (error) {
      toast.error(t("common.error"), { description: error.message || t("common.error") });
    }
  };

  // Download all pending files
  const handleDownloadAll = async () => {
    const pending = files.filter((f) => !f.isDownloaded && !downloadedFiles.has(f.id));
    if (pending.length === 0) {
      toast.info(t("commonExtra.saveSuccess"));
      return;
    }

    if (!isOnline) {
      toast.error(t("nav.offlineMode"), { description: t("nav.syncRequired") });
      return;
    }

    try {
      setBulkDownloading(true);
      toast.info(t("pageLoader.text") + "...");
      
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
        toast.success(t("commonExtra.saveSuccess"));
      } else {
        toast.warning(`${successCount}/${pending.length} fichiers téléchargés`);
      }
      await loadFiles(true);
    } catch {
      toast.error("Erreur lors de l'export sélectif");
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
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
            {t("mediaPage.title")}
          </h1>
          <p className="mt-1 text-muted-foreground font-medium">
            {t("mediaPage.subtitle")}
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            onClick={() => loadFiles()}
            variant="outline"
            size="sm"
            disabled={loading}
            className="border-border text-foreground/90 h-10 px-4 rounded-xl"
            title={t("nav.sync")}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>

          <Button
            onClick={handleDownloadAll}
            disabled={bulkDownloading || loading}
            size="sm"
            className="bg-primary hover:bg-primary/95 text-white h-10 px-4 rounded-xl font-bold gap-2 shadow-sm"
          >
            {bulkDownloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t("pageLoader.text")}...
              </>
            ) : (
              <>
                <CloudDownload className="w-4 h-4" />
                {t("nav.sync")}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* STATS DE LA MÉDIATHÈQUE */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/60 rounded-3xl shadow-sm bg-card overflow-hidden p-6 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{t("mediaPage.title")}</p>
            <h3 className="text-3xl font-black text-foreground mt-2">{totalFiles}</h3>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
            <Server className="w-6 h-6" />
          </div>
        </Card>

        <Card className="border border-border/60 rounded-3xl shadow-sm bg-card overflow-hidden p-6 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Dispo hors-ligne</p>
            <h3 className="text-3xl font-black text-emerald-600 mt-2">{offlineFilesCount}</h3>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </Card>

        <Card className="border border-border/60 rounded-3xl shadow-sm bg-card overflow-hidden p-6 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">En ligne seulement</p>
            <h3 className="text-3xl font-black text-muted-foreground mt-2">{onlineOnlyCount}</h3>
          </div>
          <div className="p-3 bg-muted/40 text-muted-foreground rounded-2xl">
            <Cloud className="w-6 h-6" />
          </div>
        </Card>
      </div>

      {/* RECHERCHE ET FILTRES */}
      <Card className="border border-border/60 rounded-3xl shadow-sm bg-card p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder={t("mediaPage.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 border-border focus-visible:ring-primary focus-visible:ring-offset-0 rounded-xl"
            />
          </div>

          <div className="flex gap-2 shrink-0 overflow-x-auto pb-1 md:pb-0">
            <button
              onClick={() => setActiveOfflineFilter("all")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all border ${
                activeOfflineFilter === "all"
                  ? "bg-primary border-primary text-primary-foreground"
                  : "bg-card hover:bg-muted text-muted-foreground border-border"
              }`}
            >
              {t("common.all", { defaultValue: "Tous" })}
            </button>
            <button
              onClick={() => setActiveOfflineFilter("cached")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all border ${
                activeOfflineFilter === "cached"
                  ? "bg-success border-success text-success-foreground"
                  : "bg-card hover:bg-muted text-muted-foreground border-border"
              }`}
            >
              {t("common.offline")}
            </button>
            <button
              onClick={() => setActiveOfflineFilter("pending")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all border ${
                activeOfflineFilter === "pending"
                  ? "bg-secondary border-border text-secondary-foreground"
                  : "bg-card hover:bg-muted text-muted-foreground border-border"
              }`}
            >
              {t("common.online")}
            </button>
          </div>
        </div>

        <Separator className="bg-muted" />

        {/* Type Filter pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mr-2">{t("mediaPage.extensions", { defaultValue: "Extensions" })}:</span>
          {[
            { id: "all", label: t("common.all", { defaultValue: "All" }) },
            { id: "docs", label: t("mediaPage.docs", { defaultValue: "Documents" }) },
            { id: "images", label: t("mediaPage.images", { defaultValue: "Images" }) },
            { id: "videos", label: t("mediaPage.videos", { defaultValue: "Videos" }) },
            { id: "archives", label: t("mediaPage.archives", { defaultValue: "Archives" }) },
          ].map((type) => (
            <button
              key={type.id}
              onClick={() => setActiveTypeFilter(type.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all border ${
                activeTypeFilter === type.id
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-transparent text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>
      </Card>

      {/* LISTE DES FICHIERS */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm font-semibold text-muted-foreground">{t("pageLoader.text")}...</p>
        </div>
      ) : filteredFiles.length === 0 ? (
        <Card className="border border-dashed border-border rounded-3xl p-16 text-center shadow-none bg-muted/30">
          <CloudOff className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-bold text-foreground">{t("mediaPage.empty")}</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mt-2">
            {t("common.noResults")}
          </p>
        </Card>
      ) : (
        <Card className="border border-border/60 rounded-3xl shadow-sm bg-card overflow-hidden">
          <div className="divide-y divide-border">
            {filteredFiles.map((file) => {
              const fileIdConfig = getFileTypeConfig(file.filename, file.mimeType);
              const IconComponent = fileIdConfig.icon;
              const isLocal = file.isDownloaded || downloadedFiles.has(file.id);
              const isCurrentDownloading = downloadingIds.has(file.id);

              return (
                <div
                  key={file.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 hover:bg-muted/40 transition-colors gap-3"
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
                          <Badge variant="secondary" className="bg-success/10 text-success hover:bg-success/10 font-bold border border-success/20 text-[10px] h-5 py-0 px-2 rounded-full">
                            {t("common.offline")}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-muted text-muted-foreground hover:bg-muted font-bold border border-border text-[10px] h-5 py-0 px-2 rounded-full">
                            {t("common.online")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    {isLocal ? (
                      <Button
                        onClick={() => handleOpen(file.id)}
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 rounded-xl border-border text-foreground/90 font-bold hover:bg-muted gap-1.5"
                      >
                        <Eye className="w-4 h-4 text-emerald-500" />
                        {t("common.open", { defaultValue: "Open" })}
                      </Button>
                    ) : (
                      <Button
                        onClick={() => handleDownload(file.id)}
                        disabled={isCurrentDownloading}
                        size="sm"
                        className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/95 text-white font-bold gap-1.5"
                      >
                        {isCurrentDownloading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {t("pageLoader.text")}...
                          </>
                        ) : (
                          <>
                            <CloudDownload className="w-4 h-4" />
                            {t("common.save")}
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
  );
}
