import { createBrowserRouter } from "react-router";
import {
  RequireRole,
  RequireSession,
} from "../features/auth/components/guards";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { lazyPage } from "./lazy-page";

// Every page except the login screen loads on its first visit (J4e), so the
// entry script stays under 500 kB. The guards and the login page stay eager.
export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/signup",
    ...lazyPage(
      () => import("../features/auth/pages/SignupPage"),
      "SignupPage",
    ),
  },
  {
    path: "/request-sent",
    ...lazyPage(
      () => import("../features/auth/pages/SignupPage"),
      "RequestSentPage",
    ),
  },
  {
    path: "/change-password",
    ...lazyPage(
      () => import("../features/auth/pages/ChangePasswordPage"),
      "ChangePasswordPage",
    ),
  },
  {
    path: "/status",
    ...lazyPage(
      () => import("../features/health/pages/HealthPage"),
      "HealthPage",
    ),
  },
  {
    element: <RequireSession />,
    children: [
      {
        index: true,
        ...lazyPage(() => import("../features/home/HomePage"), "HomePage"),
      },
      {
        path: "/profile",
        ...lazyPage(
          () => import("../features/auth/pages/ProfilePage"),
          "ProfilePage",
        ),
      },
      {
        element: <RequireRole roles={["ADMIN"]} />,
        children: [
          {
            path: "/centers",
            ...lazyPage(
              () => import("../features/accounts/pages/CentersPage"),
              "CentersPage",
            ),
          },
          {
            path: "/teachers",
            ...lazyPage(
              () => import("../features/accounts/pages/TeachersPage"),
              "TeachersPage",
            ),
          },
          {
            path: "/teachers/:id",
            ...lazyPage(
              () => import("../features/accounts/pages/TeacherProfilePage"),
              "TeacherProfilePage",
            ),
          },
          {
            path: "/menu-imports",
            ...lazyPage(
              () => import("../features/menu/pages/MenuImportsPage"),
              "MenuImportsPage",
            ),
          },
          {
            path: "/admin/students",
            ...lazyPage(
              () => import("../features/students/pages/AdminStudentsPage"),
              "AdminStudentsPage",
            ),
          },
          {
            path: "/admin/students/:id",
            ...lazyPage(
              () => import("../features/students/pages/AdminStudentRecordPage"),
              "AdminStudentRecordPage",
            ),
          },
        ],
      },
      {
        element: <RequireRole roles={["ADMIN", "TEACHER"]} />,
        children: [
          {
            path: "/calendar",
            ...lazyPage(
              () => import("../features/calendar/pages/CalendarPage"),
              "CalendarPage",
            ),
          },
          {
            path: "/reports",
            ...lazyPage(
              () => import("../features/reports/pages/ReportsPage"),
              "ReportsPage",
            ),
          },
          {
            path: "/reports/:id",
            ...lazyPage(
              () => import("../features/reports/pages/ReportDetailPage"),
              "ReportDetailPage",
            ),
          },
        ],
      },
      {
        element: <RequireRole roles={["TEACHER"]} />,
        children: [
          {
            path: "/parents",
            ...lazyPage(
              () => import("../features/accounts/pages/ParentsPage"),
              "ParentsPage",
            ),
          },
          {
            path: "/students",
            ...lazyPage(
              () => import("../features/students/pages/StudentsPage"),
              "StudentsPage",
            ),
          },
          {
            path: "/students/new",
            ...lazyPage(
              () => import("../features/students/pages/StudentFormPage"),
              "StudentFormPage",
            ),
          },
          {
            path: "/students/:id",
            ...lazyPage(
              () => import("../features/students/pages/StudentProfilePage"),
              "StudentProfilePage",
            ),
          },
          {
            path: "/students/:id/edit",
            ...lazyPage(
              () => import("../features/students/pages/StudentFormPage"),
              "StudentFormPage",
            ),
          },
          {
            path: "/child-records",
            ...lazyPage(
              () => import("../features/child-records/pages/ChildRecordsPage"),
              "ChildRecordsPage",
            ),
          },
          {
            path: "/child-records/:id",
            ...lazyPage(
              () =>
                import("../features/child-records/pages/ChildRecordDetailPage"),
              "ChildRecordDetailPage",
            ),
          },
          {
            path: "/submit-report",
            element: <ComingSoonPage title="Submit Report" />,
          },
          {
            path: "/admin-feedback",
            ...lazyPage(
              () => import("../features/reports/pages/AdminFeedbackPage"),
              "AdminFeedbackPage",
            ),
          },
        ],
      },
      {
        path: "*",
        ...lazyPage(() => import("./pages/NotFoundPage"), "NotFoundPage"),
      },
    ],
  },
]);
