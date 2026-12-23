// src/components/courses/CourseGradebook.jsx
// Carnet de notes Moodle d'un cours (onglet "Notes" de CourseDetail).
//
// Données : GET /courses/:id/grades → une ligne par item de notation ET par élève
//   { server_id, itemName, itemType, grade, maxGrade, percentage, moodleUserId, studentName }
// - itemType "course" = total du cours (itemName "Total")
// - grade null = pas encore noté
//
// Enseignant : tableau élèves × devoirs + total
// Étudiant   : ses notes, total mis en avant

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GraduationCap } from "lucide-react";

const isTotal = (g) => g.itemType === "course";

const formatNumber = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value);

/** "16 / 20", ou null si pas de note */
const formatGrade = (g) => {
  if (!g || g.grade === null || g.grade === undefined) return null;
  return g.maxGrade ? `${formatNumber(g.grade)} / ${formatNumber(g.maxGrade)}` : formatNumber(g.grade);
};

/** Pourcentage fourni par Moodle, sinon calculé */
const percentOf = (g) => {
  if (!g || g.grade === null || g.grade === undefined) return null;
  if (g.percentage !== null && g.percentage !== undefined) return g.percentage;
  return g.maxGrade ? (g.grade / g.maxGrade) * 100 : null;
};

/** Couleur selon la réussite : ≥ 50 % vert, sinon orange */
const scoreClass = (percent) =>
  percent === null ? "text-muted-foreground" : percent >= 50 ? "text-emerald-600 dark:text-emerald-400" : "text-orange-600 dark:text-orange-400";

/** Items de notation distincts (hors total), dans l'ordre d'arrivée de Moodle */
const getItems = (grades) => {
  const items = new Map();
  for (const g of grades) {
    if (!isTotal(g) && !items.has(g.server_id)) {
      items.set(g.server_id, { id: g.server_id, name: g.itemName, maxGrade: g.maxGrade });
    }
  }
  return [...items.values()];
};

/** Regroupe les lignes par élève : Map(moodleUserId → { name, byItem, total }) */
const groupByStudent = (grades) => {
  const students = new Map();
  for (const g of grades) {
    const key = g.moodleUserId ?? "inconnu";
    if (!students.has(key)) {
      students.set(key, { id: key, name: g.studentName || `Élève #${key}`, byItem: new Map(), total: null });
    }
    const student = students.get(key);
    if (isTotal(g)) student.total = g;
    else student.byItem.set(g.server_id, g);
  }
  return [...students.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
};

function GradeCell({ grade }) {
  const text = formatGrade(grade);
  if (!text) return <span className="text-muted-foreground/50">—</span>;
  return <span className={`font-semibold ${scoreClass(percentOf(grade))}`}>{text}</span>;
}

function EmptyGrades() {
  return (
    <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
      <CardContent className="p-6 sm:p-10 flex flex-col items-center text-center gap-3">
        <GraduationCap className="w-10 h-10 text-muted-foreground/50" />
        <p className="text-sm font-medium text-foreground/90">Aucune note disponible.</p>
        <p className="text-xs text-muted-foreground">
          Les notes apparaissent ici après une synchronisation avec Moodle.
        </p>
      </CardContent>
    </Card>
  );
}

function TeacherGradebook({ grades }) {
  const items = getItems(grades);
  const students = groupByStudent(grades);
  const gradedCount = grades.filter((g) => !isTotal(g) && g.grade !== null).length;

  return (
    <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
      <CardContent className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-lg font-bold text-foreground">Carnet de notes</h3>
          <Badge variant="secondary">
            {students.length} élève{students.length > 1 ? "s" : ""} · {gradedCount} note
            {gradedCount > 1 ? "s" : ""}
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm font-sans">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium sticky left-0 bg-card">Élève</th>
                {items.map((item) => (
                  <th key={item.id} className="py-2 px-3 font-medium whitespace-nowrap text-center">
                    {item.name}
                  </th>
                ))}
                <th className="py-2 pl-3 font-semibold text-foreground text-center">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((student) => (
                <tr key={student.id} className="hover:bg-muted/40">
                  <td className="py-3 pr-4 font-medium text-foreground whitespace-nowrap sticky left-0 bg-card">
                    {student.name}
                  </td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-3 text-center whitespace-nowrap">
                      <GradeCell grade={student.byItem.get(item.id)} />
                    </td>
                  ))}
                  <td className="py-3 pl-3 text-center whitespace-nowrap">
                    <GradeCell grade={student.total} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function StudentGradebook({ grades }) {
  const total = grades.find(isTotal);
  const items = grades.filter((g) => !isTotal(g));
  const totalPercent = percentOf(total);

  return (
    <div className="space-y-4">
      <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
        <CardContent className="p-4 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Total du cours</p>
            <p className={`text-2xl font-bold ${scoreClass(totalPercent)}`}>
              {formatGrade(total) ?? "Pas encore noté"}
            </p>
          </div>
          {totalPercent !== null && (
            <Badge variant="outline" className="text-sm">
              {formatNumber(totalPercent)} %
            </Badge>
          )}
        </CardContent>
      </Card>

      <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
        <CardContent className="p-4 sm:p-6">
          <h3 className="text-lg font-bold text-foreground mb-4">Détail des notes</h3>
          <ul className="divide-y divide-border">
            {items.map((g) => {
              const percent = percentOf(g);
              return (
                <li key={g.id} className="py-3 flex items-center gap-4">
                  <span className="flex-1 text-sm font-medium text-foreground">{g.itemName}</span>
                  {percent !== null && (
                    <div className="hidden sm:block w-32 h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full ${percent >= 50 ? "bg-emerald-500" : "bg-orange-500"}`}
                        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                      />
                    </div>
                  )}
                  <span className="shrink-0 text-right text-sm">
                    {formatGrade(g) ? (
                      <span className={`font-semibold ${scoreClass(percent)}`}>{formatGrade(g)}</span>
                    ) : (
                      <span className="text-muted-foreground">Non noté</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CourseGradebook({ grades = [], isTeacher = false }) {
  if (grades.length === 0) return <EmptyGrades />;
  return isTeacher ? <TeacherGradebook grades={grades} /> : <StudentGradebook grades={grades} />;
}
