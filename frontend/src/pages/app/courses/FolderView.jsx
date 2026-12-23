import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Download,
  Eye,
} from "lucide-react";
import { getFileIcon, formatFileSize } from "@/utils/file.utils.js";
import { downloadFile, serveFile } from "@/services/files.service.js";

// ─── Élément de fichier ───────────────────────────────────────────────────
function FileItem({ file, onDownload, onOpen, isDownloaded }) {
  const filename = file.filename || file.name || "Fichier inconnu";
  const filesize = file.fileSize ? formatFileSize(file.fileSize) : "Taille inconnue";
  const { icon: IconComponent, color } = getFileIcon(filename);
  
  return (
    <div className="flex items-center justify-between gap-2 p-3 border border-border rounded-lg bg-card hover:bg-muted/40 transition-colors">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className={`w-5 h-5 flex-shrink-0 ${color}`}>
          <IconComponent className="w-full h-full" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">
            {filename}
          </p>
          <p className="text-xs text-muted-foreground">{filesize}</p>
        </div>
      </div>
      
      <Button
        onClick={() => isDownloaded ? onOpen(file) : onDownload(file)}
        size="sm"
        variant={isDownloaded ? "outline" : "default"}
        className="flex-shrink-0"
        aria-label={isDownloaded ? `Ouvrir ${filename}` : `Télécharger ${filename}`}
      >
        {/* Sur petit écran, l'icône seule laisse la place au nom du fichier */}
        {isDownloaded ? (
          <>
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden min-[420px]:inline">Ouvrir</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5" />
            <span className="hidden min-[420px]:inline">Télécharger</span>
          </>
        )}
      </Button>
    </div>
  );
}

// ─── Vue principale des dossiers ──────────────────────────────────────────
export default function FolderView({ folder, onRetour, downloadedFiles = new Set() }) {
  const [localDownloadedFiles, setLocalDownloadedFiles] = useState(() => {
    // Charger les fichiers téléchargés depuis localStorage
    const stored = localStorage.getItem('downloadedFiles');
    const storedSet = stored ? new Set(JSON.parse(stored)) : new Set();
    return new Set([...downloadedFiles, ...storedSet]);
  });
  
  const files = folder.files || [];
  
  // Sauvegarder dans localStorage quand les fichiers téléchargés changent
  useEffect(() => {
    localStorage.setItem('downloadedFiles', JSON.stringify([...localDownloadedFiles]));
  }, [localDownloadedFiles]);
  
  const handleDownload = async (file) => {
    try {
      // Utiliser le fileId pour télécharger le fichier
      // Essayer plusieurs sources possibles pour l'ID
      const fileId = file.id || file.fileId || file.fileData?.id;
      
      if (!fileId) {
        console.error("ID du fichier manquant:", file);
        toast.error("Fichier introuvable : resynchronisez le cours.");
        return;
      }
      
      await downloadFile(fileId);
      
      // Marquer le fichier comme téléchargé
      setLocalDownloadedFiles(prev => new Set([...prev, fileId]));
      toast.success("Fichier disponible hors ligne");
    } catch (error) {
      console.error("Erreur lors du téléchargement:", error);
      toast.error(`Erreur lors du téléchargement : ${error.message || error}`);
    }
  };
  
  const handleOpen = async (file) => {
    try {
      // Utiliser le fileId pour servir le fichier
      const fileId = file.id || file.fileId || file.fileData?.id;
      
      if (!fileId) {
        console.error("ID du fichier manquant:", file);
        toast.error("Fichier introuvable : resynchronisez le cours.");
        return;
      }
      
      const blobUrl = await serveFile(fileId);
      
      // Ouvrir le fichier dans un nouvel onglet
      window.open(blobUrl, '_blank');
      
      // Nettoyer l'URL blob après un court délai
      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (error) {
      console.error("Erreur lors de l'ouverture:", error);
      toast.error(`Erreur lors de l'ouverture : ${error.message || error}`);
    }
  };
  
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={onRetour}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour au cours
        </button>
        
        <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
          <CardContent className="p-4 sm:p-6">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2 break-words">
              {folder.nom || "Dossier"}
            </h1>
            {folder.detail && (
              <p className="text-sm text-muted-foreground">
                {folder.detail}
              </p>
            )}
            <p className="text-xs text-muted-foreground mt-2">
              {files.length} fichier{files.length > 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>
      </div>
      
      <Separator />
      
      {/* Liste des fichiers */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-3">
          Fichiers
        </h2>
        
        {files.length > 0 ? (
          <div className="space-y-2">
            {files.map((file, index) => {
              const fileId = file.id || file.fileId || file.fileData?.id;
              return (
                <FileItem
                  key={index}
                  file={file}
                  onDownload={handleDownload}
                  onOpen={handleOpen}
                  isDownloaded={localDownloadedFiles.has(fileId)}
                />
              );
            })}
          </div>
        ) : (
          <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
            <CardContent className="p-6 text-center">
              <p className="text-sm text-muted-foreground">
                Ce dossier ne contient aucun fichier.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
