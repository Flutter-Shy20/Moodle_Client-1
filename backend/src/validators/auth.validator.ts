// src/validators/auth.validator.ts
// Validation vanilla — pas de dépendance externe (Zod, Joi...)
// Chaque fonction retourne { errors: string[] }
// Les entrées viennent de req.body : typées unknown et vérifiées ici.

export interface ValidationResult {
  errors: string[];
}

const isBlank = (value: unknown): boolean =>
  typeof value !== "string" || !value.trim();

const isMissing = (value: unknown): boolean => !value;

export const validateCreateProfile = ({
  email,
  username,
  serverPassword,
  clientPassword,
}: {
  email?: unknown;
  username?: unknown;
  serverPassword?: unknown;
  clientPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];

  if (isBlank(email)) {
    errors.push("email is required");
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email as string).trim())) {
    errors.push("email must be a valid email address");
  }

  if (isBlank(username)) errors.push("username is required");
  if (isMissing(serverPassword)) errors.push("serverPassword is required");

  if (isMissing(clientPassword)) {
    errors.push("clientPassword is required");
  } else if (typeof clientPassword !== "string" || clientPassword.length < 8) {
    errors.push("clientPassword must be at least 8 characters");
  }

  return { errors };
};

export const validateLogin = ({
  username,
  email,
  clientPassword,
}: {
  username?: unknown;
  email?: unknown;
  clientPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isBlank(username) && isBlank(email)) errors.push("username (or email) is required");
  if (isMissing(clientPassword)) errors.push("clientPassword is required");
  return { errors };
};

export const validateUpdateMe = ({ name }: { name?: unknown }): ValidationResult => {
  const errors: string[] = [];
  if (name !== undefined && isBlank(name)) errors.push("name cannot be empty");
  return { errors };
};

export const validateRefreshToken = ({
  serverPassword,
}: {
  serverPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isMissing(serverPassword)) errors.push("serverPassword is required");
  return { errors };
};

export const validateChangePassword = ({
  currentPassword,
  newPassword,
}: {
  currentPassword?: unknown;
  newPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isMissing(currentPassword)) errors.push("currentPassword is required");
  if (isMissing(newPassword)) {
    errors.push("newPassword is required");
  } else if (typeof newPassword !== "string" || newPassword.length < 8) {
    errors.push("newPassword must be at least 8 characters");
  }
  return { errors };
};
