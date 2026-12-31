import { BookOpen, ChevronRight, Calendar, ClipboardList } from "lucide-react";

export function StudentCourseList({ courseGroups, onSelectCourse }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {courseGroups.map(({ course, assignments }, index) => {
        const nextDue = assignments
          .filter((a) => a.dueDate)
          .sort((a, b) => a.dueDate - b.dueDate)[0];

        return (
          <button
            key={course.id}
            type="button"
            onClick={() => onSelectCourse({ course, assignments })}
            className="group text-left flex flex-col rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow-md hover:border-primary/30 hover:-translate-y-0.5 transition-all duration-300 animate-in fade-in slide-in-from-bottom-2"
            style={{ animationDelay: `${index * 60}ms`, animationFillMode: "backwards" }}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/15 transition-colors">
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-md">
                <ClipboardList className="w-3 h-3" />
                {assignments.length} devoir{assignments.length > 1 ? "s" : ""}
              </span>
            </div>

            <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2 mb-1">
              {course.title}
            </h3>
            {course.shortName && (
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                {course.shortName}
              </p>
            )}

            {nextDue && (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-auto pt-3 border-t border-border">
                <Calendar className="w-3.5 h-3.5" />
                Prochaine échéance :{" "}
                {new Date(nextDue.dueDate * 1000).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "short",
                })}
              </p>
            )}

            <div className="flex items-center justify-end mt-3 text-primary sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100 transition-opacity">
              <span className="text-xs font-semibold mr-1">Voir les devoirs</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
