import { ENDPOINTS } from "./endpoints";

export const API_CONFIG = {
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api/v1",
  timeout: 90_000,

  // Alias conservés pour le code existant — la source de vérité est config/endpoints.js
  endpoints: {
    login:    ENDPOINTS.auth.login,
    register: ENDPOINTS.auth.profiles,
    profiles: ENDPOINTS.auth.profiles,
    me:       ENDPOINTS.auth.me,
  },

  storage: {
    token: "access_token",
    moodleUser: "moodle_user",
  },

  headers: {
    "Content-Type": "application/json",
    Accept:         "application/json",
  },
};