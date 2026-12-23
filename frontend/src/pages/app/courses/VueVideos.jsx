import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { serveFile } from "@/services/files.service";

// Lecture, volume et plein écran passent par les contrôles natifs du <video>.
export default function VueVideos({ fileId, fileName, onRetour }) {
  const [videoUrl, setVideoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Remet l'état de chargement à zéro quand on change de vidéo.
  const [loadedFileId, setLoadedFileId] = useState(fileId);
  if (loadedFileId !== fileId) {
    setLoadedFileId(fileId);
    setLoading(true);
    setError(null);
    setVideoUrl(null);
  }

  useEffect(() => {
    let cancelled = false;
    let blobUrl = null;

    serveFile(fileId)
      .then((url) => {
        blobUrl = url;
        if (cancelled) {
          window.URL.revokeObjectURL(url);
          return;
        }
        setVideoUrl(url);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Erreur chargement vidéo:", err);
        setError("Impossible de charger la vidéo: " + (err.message || err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Libère l'URL blob de la vidéo (avant, elle n'était jamais libérée).
    return () => {
      cancelled = true;
      if (blobUrl) window.URL.revokeObjectURL(blobUrl);
    };
  }, [fileId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-12 h-12 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Chargement de la vidéo...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-center bg-card p-8 rounded-xl shadow-md max-w-md">
          <p className="text-red-600 font-semibold mb-4">{error}</p>
          <Button onClick={onRetour} className="bg-primary hover:bg-indigo-700 text-white">
            Retour
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={onRetour}
              className="text-gray-300 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Retour
            </Button>
            <h1 className="text-lg font-bold text-white truncate max-w-2xl">{fileName || "Vidéo"}</h1>
            <div className="w-20"></div>
          </div>
        </div>
      </div>

      {/* Video Player */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div
          className="relative w-full max-w-5xl bg-black rounded-2xl overflow-hidden shadow-2xl"
        >
          <video
            src={videoUrl}
            className="w-full aspect-video"
            controls
            autoPlay
          />
        </div>
      </div>

      {/* Controls Info */}
      <div className="bg-gray-800 border-t border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
        
            <p>Utilisez les contrôles du lecteur pour naviguer</p>
          </div>
        </div>
      </div>
    </div>
  );
}
