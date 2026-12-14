import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImagePlus, CheckCircle2 } from "lucide-react";
import { FileUploadZone } from "@/components/upload/FileUploadZone";
import { CreateCourse } from "@/services/courses.service";

/**
 * Formulaire pour créer/éditer un cours
 * Réutilisable pour création ET édition
 */
export function CourseForm({ initialData, onSubmit, isLoading: propIsLoading, isEditing = false }) {
  const [localIsLoading, setLocalIsLoading] = useState(false);
  const isLoading = propIsLoading || localIsLoading;
  const [formData, setFormData] = useState(
    initialData || {
      title: "",
      description: "",
      category: "",
      image: null,
      startDate: "",
      endDate: "",
    }
  );

  const [errors, setErrors] = useState({});

  // --- Validation ---
  const validateForm = () => {
    const newErrors = {};

    if (!formData.title.trim()) {
      newErrors.title = "Le titre est requis";
    }

    if (formData.startDate && formData.endDate) {
      if (new Date(formData.startDate) > new Date(formData.endDate)) {
        newErrors.endDate = "La date de fin doit être après la date de début";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // --- Handlers ---
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (onSubmit) {
      onSubmit(formData);
    } else {
      setLocalIsLoading(true);
      try {
        await CreateCourse(formData);
        alert("Cours créé avec succès !");
        window.history.back();
      } catch (error) {
        console.error("Erreur lors de la création du cours:", error);
        alert("Erreur lors de la création du cours.");
      } finally {
        setLocalIsLoading(false);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      
      {/* Upload d'image (Zone stylisée) */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-semibold text-foreground">
          Image de couverture
        </label>
        <FileUploadZone
          accept="image/*"
          title="Cliquez ou glissez pour importer une image"
          hint="PNG, JPG ou WEBP (Max. 5 Mo)"
          onFilesSelected={(files) => {
            const file = files[0];
            if (file) {
              setFormData((prev) => ({ ...prev, image: file }));
            }
          }}
          className={formData.image ? "border-primary bg-primary/10/50" : ""}
        >
          {formData.image ? (
            <div className="flex items-center justify-center gap-3 text-foreground font-medium">
              <CheckCircle2 className="w-6 h-6 text-primary" />
              <span>{formData.image.name || "Image sélectionnée"}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-muted-foreground">
              <div className="w-12 h-12 mb-3 rounded-full bg-card shadow-[0_2px_8px_rgb(0,0,0,0.05)] border border-slate-100 flex items-center justify-center text-muted-foreground">
                <ImagePlus className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium">Cliquez ou glissez pour importer une image</p>
              <p className="text-xs text-muted-foreground mt-1">PNG, JPG ou WEBP (Max. 5Mo)</p>
            </div>
          )}
        </FileUploadZone>
      </div>

      <div className="space-y-6">
        {/* Titre */}
        <div className="group">
          <label htmlFor="title" className="block text-sm font-semibold text-foreground mb-2">
            Nom du cours <span className="text-red-500">*</span>
          </label>
          <Input
            id="title"
            name="title"
            type="text"
            value={formData.title}
            onChange={handleInputChange}
            placeholder="Ex: Architecture logicielle avancée"
            className={`w-full px-4 py-3 bg-muted/40 border ${errors.title ? "border-red-500 focus:ring-red-500/20" : "border-border focus:bg-card focus:border-primary focus:ring-indigo-900/20"} rounded-xl transition-all shadow-sm outline-none font-medium placeholder:font-normal placeholder:text-muted-foreground`}
          />
          {errors.title && <p className="text-red-500 text-sm mt-1.5 font-medium">{errors.title}</p>}
        </div>

        {/* Catégorie */}
        <div>
          <label htmlFor="category" className="block text-sm font-semibold text-foreground mb-2">
            Domaine & Catégorie
          </label>
          <div className="relative">
            <select
              id="category"
              name="category"
              value={formData.category}
              onChange={handleInputChange}
              className="w-full px-4 py-3 bg-muted/40 border border-border rounded-xl focus:bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-indigo-900/20 transition-all shadow-sm appearance-none font-medium text-foreground"
            >
              <option value="" className="text-muted-foreground">Choisir une catégorie...</option>
              <option value="Developpement">Développement logiciel</option>
              <option value="Design">Design & UI/UX</option>
              <option value="Data Science">Data Science</option>
              <option value="Marketing">Marketing Digital</option>
              <option value="Business">Management & Business</option>
            </select>
            {/* Custom arrow for select */}
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-muted-foreground">
              <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" /></svg>
            </div>
          </div>
        </div>

        {/* Description / Résumé */}
        <div>
          <label htmlFor="description" className="block text-sm font-semibold text-foreground mb-2">
            Description détaillée <span className="text-muted-foreground font-normal ml-1">(Optionnel)</span>
          </label>
          <Textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            placeholder="Ce cours permettra aux étudiants de..."
            rows={5}
            className="w-full px-4 py-3 bg-muted/40 border border-border rounded-xl focus:bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-indigo-900/20 transition-all shadow-sm resize-y placeholder:text-muted-foreground"
          />
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="startDate" className="block text-sm font-semibold text-foreground mb-2">
              Lancement prévu <span className="text-muted-foreground font-normal ml-1">(Optionnel)</span>
            </label>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              value={formData.startDate}
              onChange={handleInputChange}
              className="w-full px-4 py-3 bg-muted/40 border border-border rounded-xl focus:bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-indigo-900/20 transition-all shadow-sm"
            />
          </div>
          <div>
            <label htmlFor="endDate" className="block text-sm font-semibold text-foreground mb-2">
              Clôture estimée <span className="text-muted-foreground font-normal ml-1">(Optionnel)</span>
            </label>
            <Input
              id="endDate"
              name="endDate"
              type="date"
              value={formData.endDate}
              onChange={handleInputChange}
              className={`w-full px-4 py-3 bg-muted/40 border ${errors.endDate ? "border-red-500 focus:ring-red-500/20" : "border-border focus:bg-card focus:border-primary focus:ring-indigo-900/20"} rounded-xl transition-all shadow-sm outline-none`}
            />
            {errors.endDate && <p className="text-red-500 text-sm mt-1.5 font-medium">{errors.endDate}</p>}
          </div>
        </div>
      </div>

      {/* Boutons d'action en bas */}
      <div className="flex flex-col sm:flex-row gap-4 pt-8 mt-4 border-t border-primary/20">
        <button 
          type="button" 
          onClick={() => window.history.back()}
          className="order-2 sm:order-1 px-6 py-3.5 bg-card border border-border text-foreground/90 font-medium rounded-xl hover:bg-muted/40 focus:ring-2 focus:ring-border transition-all shadow-sm w-full sm:w-auto"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="order-1 sm:order-2 px-8 py-3.5 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5 focus:ring-2 focus:ring-indigo-900/40 ring-offset-2 disabled:opacity-70 disabled:hover:translate-y-0 w-full flex-1 flex justify-center items-center"
        >
          {isLoading ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
          ) : isEditing ? (
            "Enregistrer les modifications"
          ) : (
            "Publier ce nouveau cours"
          )}
        </button>
      </div>
    </form>
  );
}
