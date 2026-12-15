import { useAuth } from "@/hooks/useAuth";
import { isStaffRole } from "@/services/user.service";

/**
 * Hook pour vérifier le rôle de l'utilisateur
 * Utile pour les permissions dans les composants
 */
export function useUserRole() {
  const { user } = useAuth();
  const normalizedRole = String(user?.role || "").toLowerCase();

  return {
    isStudent: normalizedRole === "student",
    // Admin = droits enseignant (+ éventuellement plus)
    isTeacher: isStaffRole(normalizedRole),
    isStaff: isStaffRole(normalizedRole),
    isAdmin: normalizedRole === "admin",
    role: normalizedRole,
    user,
  };
}
