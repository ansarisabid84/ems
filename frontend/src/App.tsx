import { ReactElement } from "react";
import { Navigate, Route, HashRouter as Router, Routes } from "react-router-dom";
import { Role } from "./api/types";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import Academics from "./pages/Academics";
import Admissions from "./pages/Admissions";
import Attendance from "./pages/Attendance";
import Content from "./pages/Content";
import Dashboard from "./pages/Dashboard";
import Exams from "./pages/Exams";
import Login from "./pages/Login";
import MarkAttendance from "./pages/MarkAttendance";
import Notices from "./pages/Notices";
import People from "./pages/People";
import Profile from "./pages/Profile";
import Results from "./pages/Results";
import Routine from "./pages/Routine";
import RoutineEditor from "./pages/RoutineEditor";
import Users from "./pages/Users";

const MANAGERS: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT"];
const STAFF: Role[] = [...MANAGERS, "TEACHER"];

function RequireRole({ roles, children }: { roles: Role[]; children: ReactElement }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/routine" element={<Routine />} />
        <Route
          path="/routine/manage"
          element={<RequireRole roles={MANAGERS}><RoutineEditor /></RequireRole>}
        />
        <Route
          path="/attendance"
          element={<RequireRole roles={["STUDENT", "PARENT"]}><Attendance /></RequireRole>}
        />
        <Route
          path="/attendance/mark"
          element={<RequireRole roles={STAFF}><MarkAttendance /></RequireRole>}
        />
        <Route path="/notices" element={<Notices />} />
        <Route
          path="/results"
          element={<RequireRole roles={["STUDENT", "PARENT"]}><Results /></RequireRole>}
        />
        <Route path="/content" element={<Content />} />
        <Route
          path="/exams"
          element={<RequireRole roles={STAFF}><Exams /></RequireRole>}
        />
        <Route
          path="/people"
          element={<RequireRole roles={STAFF}><People /></RequireRole>}
        />
        <Route
          path="/academics"
          element={<RequireRole roles={MANAGERS}><Academics /></RequireRole>}
        />
        <Route
          path="/admissions"
          element={<RequireRole roles={MANAGERS}><Admissions /></RequireRole>}
        />
        <Route
          path="/users"
          element={<RequireRole roles={["ADMIN", "PRINCIPAL"]}><Users /></RequireRole>}
        />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AuthProvider>
  );
}
