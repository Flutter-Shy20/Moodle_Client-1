import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";
import { useAuth } from "@/hooks/useAuth";

const ROLE_LABELS = { student: "Étudiant", teacher: "Enseignant", admin: "Administrateur" };

// ─── Composant : Photo de profil ─────────────────────────────────────
function PhotoProfil({ nom, photo, onPhotoChange, t }) {
  const fileRef = useRef(null);

  const initiales = nom
    .split(" ")
    .map((w) => w[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2);

  return (
    <div className="flex gap-8">
      {/* Titre section */}
      <div className="w-48 flex-shrink-0">
        <p className="text-sm font-semibold text-gray-900">{t("profilePage.photoTitle")}</p>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          {t("profilePage.photoDesc")}
        </p>
      </div>

      {/* Contenu */}
      <div className="flex items-center gap-5">
        <Avatar className="w-16 h-16 border-2 border-indigo-200">
          {photo && <AvatarImage src={photo} alt={nom} />}
          <AvatarFallback className="bg-indigo-100 text-primary text-xl font-bold">
            {initiales}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">{t("profilePage.photoTitle")} actuelle</span>
          <button
            onClick={() => fileRef.current?.click()}
            className="text-primary text-sm font-medium hover:underline text-left"
          >
            {t("profilePage.changePhoto")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (ev) => onPhotoChange(ev.target.result);
              reader.readAsDataURL(file);
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Composant : Informations personnelles ───────────────────────────────────
function InformationsPersonnelles({ nom, email, username, role, saving, onNomChange, onSave, t }) {
  return (
    <div className="flex gap-8">
      {/* Titre section */}
      <div className="w-48 flex-shrink-0">
        <p className="text-sm font-semibold text-gray-900">{t("profilePage.personalInfo")}</p>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          {t("profilePage.personalDesc")}
        </p>
      </div>

      {/* Formulaire */}
      <div className="flex-1 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nom" className="text-sm text-gray-700">
            {t("profilePage.fullName")}
          </Label>
          <Input
            id="nom"
            value={nom}
            onChange={(e) => onNomChange(e.target.value)}
            className="rounded-lg border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" className="text-sm text-gray-700">
            {t("profilePage.email")}
          </Label>
          <Input
            id="email"
            type="email"
            value={email}
            readOnly
            disabled
            className="rounded-lg border-gray-300 bg-gray-50"
          />
          <span className="text-xs text-gray-400">
            L'adresse e-mail identifie le profil local et ne peut pas être modifiée.
          </span>
        </div>
        <div className="flex gap-4 text-sm text-gray-600">
          <span>Identifiant Moodle : <strong>{username}</strong></span>
          <span>Rôle : <strong>{ROLE_LABELS[String(role || "").toLowerCase()] ?? role}</strong></span>
        </div>
        <div className="flex justify-end mt-1">
          <Button
            onClick={onSave}
            disabled={saving}
            className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-lg"
          >
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Composant : Section Profil (photo + infos) ───────────────────────────────
function SectionProfil({ user, onSaved }) {
  const { t } = useTranslation();
  const [nom, setNom] = useState(user.name ?? "");
  const [saving, setSaving] = useState(false);
  // Photo : aperçu local uniquement (pas encore d'endpoint backend pour l'enregistrer)
  const [photo, setPhoto] = useState(null);

  async function handleSave() {
    if (!nom.trim()) {
      toast.error("Le nom ne peut pas être vide.");
      return;
    }
    setSaving(true);
    try {
      await apiClient.patch(ENDPOINTS.auth.me, { body: { name: nom.trim() } });
      await onSaved();
      toast.success("Profil enregistré. Il sera envoyé à Moodle à la prochaine synchronisation.");
    } catch (error) {
      toast.error(error?.message ?? "Impossible d'enregistrer le profil.");
    } finally {
      setSaving(false);
    }
  }

  function handlePhotoChange(src) {
    setPhoto(src);
    toast.info("Aperçu uniquement : la photo n'est pas encore enregistrée.");
  }

  return (
    <Card className="border border-gray-200 shadow-none rounded-xl">
      <CardHeader className="pb-0">
        <CardTitle className="text-lg font-bold text-gray-900">Profil</CardTitle>
        <CardDescription className="text-sm text-gray-500 leading-relaxed">
          Vos informations, issues de votre compte Moodle. Les modifications sont
          enregistrées localement puis synchronisées avec Moodle.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <Separator className="mb-6" />
        <PhotoProfil nom={nom || user.username || "?"} photo={photo} onPhotoChange={handlePhotoChange} t={t} />
        <Separator className="my-6" />
        <InformationsPersonnelles
          nom={nom}
          email={user.email ?? ""}
          username={user.username}
          role={user.role}
          saving={saving}
          onNomChange={setNom}
          onSave={handleSave}
          t={t}
        />
      </CardContent>
    </Card>
  );
}

// ─── Composant : Mot de passe ───────────────────────────────
function SectionMotDePasse() {
  const { t } = useTranslation();
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!currentPwd || !newPwd || !confirmPwd) {
      toast.error("Veuillez remplir tous les champs.");
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error("Les mots de passe ne correspondent pas.");
      return;
    }
    if (newPwd.length < 8) {
      toast.error("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    setSaving(true);
    try {
      await apiClient.patch(ENDPOINTS.auth.password, {
        body: { currentPassword: currentPwd, newPassword: newPwd },
      });
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      toast.success("Mot de passe local mis à jour.");
    } catch (error) {
      toast.error(error?.message ?? "Impossible de changer le mot de passe.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border border-gray-200 shadow-none rounded-xl">
      <CardHeader className="pb-0">
        <CardTitle className="text-lg font-bold text-gray-900">
          {t("profilePage.updatePassword")}
        </CardTitle>
        <CardDescription className="text-sm text-gray-500">
          Mot de passe LOCAL de ce client (celui de Moodle n'est pas modifié).
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <Separator className="mb-6" />
        <div className="flex flex-col gap-4 max-w-lg">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="current-pwd" className="text-sm text-gray-700">
              {t("profilePage.currentPassword")}
            </Label>
            <Input
              id="current-pwd"
              type="password"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              className="rounded-lg border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-pwd" className="text-sm text-gray-700">
              {t("profilePage.newPassword")}
            </Label>
            <Input
              id="new-pwd"
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="rounded-lg border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-pwd" className="text-sm text-gray-700">
              Confirmer le mot de passe
            </Label>
            <Input
              id="confirm-pwd"
              type="password"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="rounded-lg border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>
          <div className="mt-1">
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-lg"
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Composant : Suppression de compte ───────────────────────────────────────
function SectionSuppression() {
  // Pas encore d'endpoint backend (DELETE /auth/me est commenté) : bouton désactivé
  // plutôt qu'un faux message de succès.
  function handleDelete() {}

  return (
    <Card className="border border-red-200 shadow-none rounded-xl">
      <CardHeader className="pb-0">
        <CardTitle className="text-lg font-bold text-gray-900">
          Suppression de compte
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <Separator className="mb-5 bg-red-100" />
        <p className="text-sm text-gray-700 leading-relaxed mb-5">
          Une fois votre compte supprimé, toutes ses ressources et données seront
          définitivement supprimées. Avant de supprimer votre compte, veuillez télécharger
          toutes les données ou informations que vous souhaitez conserver.
        </p>
        <p className="text-xs text-gray-400 mb-3">Fonction pas encore disponible.</p>
        <Button
          onClick={handleDelete}
          disabled
          className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider rounded-lg border border-red-600"
        >
          Supprimer le compte
        </Button>
      </CardContent>
    </Card>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function ProfilePage() {
  const { user, refreshUser } = useAuth();

  if (!user) {
    return <div className="min-h-screen bg-gray-100 py-10 px-6 text-sm text-gray-500">Chargement du profil…</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100 py-10 px-6">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        {/* key : réinitialise le formulaire si l'utilisateur change */}
        <SectionProfil key={user.id} user={user} onSaved={refreshUser} />
        <SectionMotDePasse />
        <SectionSuppression />
      </div>
    </div>
  );
}
