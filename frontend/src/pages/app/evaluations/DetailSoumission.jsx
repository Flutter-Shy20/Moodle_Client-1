import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft,
  Plus,
  BookOpen,
  Calendar,
  FileText,
  User,
  CheckCircle,
} from "lucide-react";

export default function DetailSoumission({ soumission, devoir, onRetour, onSauvegarder }) {
  const [note, setNote] = useState(soumission.grade ?? "");
  const [commentaire, setCommentaire] = useState(soumission.feedback ?? "");

  function handleSave() {
    onSauvegarder({ ...soumission, grade: Number(note), feedback: commentaire, state: "GRADED" });
  }

  return (
    <div className="min-h-screen bg-muted p-6">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              {soumission.studentName}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {devoir.name} · {devoir.course.shortName}
            </p>
          </div>
          <Button
            variant="outline"
            className="border-border text-foreground/90 h-9 rounded-lg gap-1.5 text-sm"
            onClick={onRetour}
          >
            <ArrowLeft className="w-4 h-4" />
            Retour
          </Button>
        </div>

        {/* Infos soumission */}
        <Card className="border border-border shadow-none rounded-xl bg-card mb-4">
          <CardContent className="p-5">
            {/* Statut + date */}
            <div className="flex items-center gap-3 mb-5">
              <StatutBadge state={soumission.state} />
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Envoyé le {soumission.submittedAt ? new Date(soumission.submittedAt * 1000).toLocaleDateString('fr-FR') : 'Non définie'}
              </span>
            </div>

            <Separator className="mb-4" />

            <div className="flex flex-col gap-4">
              {/* Étudiant */}
              <div className="flex items-center gap-3">
                <User className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Étudiant
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {soumission.studentName}
                  </p>
                </div>
              </div>

              {/* Devoir */}
              <div className="flex items-center gap-3">
                <BookOpen className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Devoir
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {devoir.name}
                  </p>
                </div>
              </div>

              {/* Fichier */}
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Fichier
                  </p>
                  <p className="text-sm font-medium text-foreground/90 underline underline-offset-2 cursor-pointer">
                    {soumission.fileName}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Correction */}
        <Card className="border border-border shadow-none rounded-xl bg-card">
          <CardContent className="p-5">
            <p className="text-sm font-semibold text-foreground mb-5">
              Correction
            </p>

            {/* Note */}
            <div className="mb-5">
              <Label className="text-sm text-muted-foreground mb-2 block">
                Note attribuée
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  min={0}
                  max={20}
                  className="w-20 h-10 text-base font-medium border-border rounded-lg focus:border-slate-800 focus:ring-slate-800"
                />
                <span className="text-sm text-muted-foreground font-medium">
                  / 20
                </span>
              </div>
            </div>

            {/* Commentaire */}
            <div className="mb-6">
              <Label className="text-sm text-muted-foreground mb-2 block">
                Commentaire
              </Label>
              <Textarea
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
                className="min-h-[90px] border-border rounded-lg text-sm focus:border-slate-800 focus:ring-slate-800"
                placeholder="Ajouter un commentaire..."
              />
            </div>

            {/* Bouton */}
            <div className="flex justify-end">
              <Button
                onClick={handleSave}
                className="bg-foreground hover:bg-foreground/90 text-background h-10 rounded-lg gap-2 text-sm"
              >
                <CheckCircle className="w-4 h-4" />
                Enregistrer la correction
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}