import { PATHS } from "./paths";

// Lazy loading : les pages ne sont chargées que si la zone est visitée
import { lazy } from "react";
const Home      = lazy(() => import("@/pages/public/Home"));

const Login     = lazy(() => import("@/pages/auth/Login"));

const Assignment = lazy(() => import("@/pages/app/evaluations/Assignment"));
const Dashboard = lazy(() => import("@/pages/app/Dashboard"));
const Profile   = lazy(() => import("@/pages/app/Profile"));
const Settings  = lazy(() => import("@/pages/app/Settings"));
const SyncHistory = lazy(() => import("@/pages/app/SyncHistory"));
const Activity = lazy(() => import("@/pages/app/Activity"));
const Notes = lazy(() => import("@/pages/app/Notes"));
const Reader = lazy(() => import("@/pages/app/Reader"));
const Forum = lazy(() => import("@/pages/app/forums/Forum"));
const ForumDiscussion = lazy(() => import("@/pages/app/forums/ForumDiscussion"));
const Course = lazy(() => import("@/pages/app/courses/Course"));
const Mediatheque = lazy(() => import("@/pages/app/mediatheque/Mediatheque"));
// const UserList  = lazy(() => import("@/pages/app/users/UserList"));
// const UserDetail= lazy(() => import("@/pages/app/users/UserDetail"));

export const publicRoutes = [
  { path: PATHS.public.home,     element: <Home />     },
];

export const authRoutes = [
  { path: PATHS.auth.login,    element: <Login />    },
];

export const appRoutes = [
  { path: `${PATHS.app.assignment}/:assignmentId?`, element: <Assignment /> },
  { path: PATHS.app.dashboard,    element: <Dashboard />  },
  { path: PATHS.app.profile,      element: <Profile />    },
  { path: PATHS.app.settings,     element: <Settings />   },
  { path: PATHS.app.sync,         element: <SyncHistory /> },
  { path: PATHS.app.activity,     element: <Activity /> },
  { path: PATHS.app.notes,        element: <Notes /> },
  { path: "/app/read/:fileId",     element: <Reader /> },
  { path: "/app/forums/discussions/:discussionId", element: <ForumDiscussion /> },
  { path: "/app/forums/:forumId",  element: <Forum /> },
  { path: `${PATHS.app.course}/:courseId?`, element: <Course />     },
  { path: `${PATHS.app.course}/catalogue/:serverId`, element: <Course /> },
  { path: PATHS.app.mediatheque,   element: <Mediatheque /> },
  //{ path: PATHS.app.users.list,   element: <UserList />   },
  // { path: PATHS.app.users.detail, element: <UserDetail /> },
];