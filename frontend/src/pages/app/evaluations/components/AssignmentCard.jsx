import { useState } from "react";
import { Calendar, ArrowLeft } from "lucide-react";
import { stripHtml } from "@/services/assignments.service";
import { isStaffRole } from "@/services/user.service";

export function AssignmentCard({ assignment, onClick, role }) {
  const isTeacher = isStaffRole(role);
  // Heure figée au montage : le rendu doit rester pur (pas de Date.now() à chaque rendu).
  const [now] = useState(() => Date.now() / 1000);
  const isLate =
    assignment.dueDate &&
    now > assignment.dueDate &&
    (!assignment.submission ||
      assignment.submission.state === "DRAFT" ||
      !assignment.submission.state);

  const introPreview =
    stripHtml(assignment.intro || assignment.activity) ||
    "Aucune description fournie pour cette évaluation.";

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex flex-col text-left w-full bg-card rounded-2xl border border-border/60 shadow-sm hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring outline-none transition-all duration-300 cursor-pointer overflow-hidden p-5 sm:p-6 md:p-8"
    >
      <div className="flex justify-between items-start mb-4 gap-4">
        <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-md uppercase tracking-widest shrink-0">
          {assignment.course?.shortName || "Cours"}
        </span>
        {isTeacher && (
          <span className="inline-flex items-center px-3 py-1 rounded-md text-xs font-extrabold bg-primary/10 text-primary uppercase tracking-widest ring-1 ring-inset ring-primary/20">
            {assignment.submittedCount || 0}/{assignment.totalCount || 0} Remis
          </span>
        )}
      </div>

      <h3 className="text-lg sm:text-xl font-extrabold text-foreground group-hover:text-primary transition-colors mb-2 line-clamp-2">
        {assignment.name}
      </h3>

      <p className="text-sm font-medium text-muted-foreground line-clamp-2 mb-6 leading-relaxed">
        {introPreview}
      </p>

      <div className="mt-auto pt-5 border-t border-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Calendar className={`w-4 h-4 ${!isTeacher && isLate ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`} />
          <span className={`text-xs font-bold uppercase tracking-wide ${!isTeacher && isLate ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
            Échéance : {assignment.dueDate ? new Date(assignment.dueDate * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Aucune date'}
          </span>
        </div>

        <div className="w-8 h-8 rounded-full bg-muted/40 flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground text-muted-foreground transition-colors">
          <ArrowLeft className="w-4 h-4 rotate-180" />
        </div>
      </div>
    </button>
  );
}
