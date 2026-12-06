import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import PortalLayout from "./components/PortalLayout";

import TeacherDashboard from "./pages/teacher/Dashboard";
import TeacherStudents from "./pages/teacher/Students";
import AddResults from "./pages/teacher/AddResults";
import MyResults from "./pages/teacher/MyResults";
import AccountSettings from "./pages/AccountSettings";

import AdminDashboard from "./pages/admin/Dashboard";
import Teachers from "./pages/admin/Teachers";
import AdminStudents from "./pages/admin/Students";
import AllResults from "./pages/admin/Results";
import Reports from "./pages/admin/Reports";
import Academics from "./pages/admin/Academics";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/teacher"
        element={
          <ProtectedRoute role="teacher">
            <PortalLayout portal="Teacher Portal" />
          </ProtectedRoute>
        }
      >
        <Route index element={<TeacherDashboard />} />
        <Route path="account" element={<AccountSettings />} />
        <Route path="students" element={<TeacherStudents />} />
        <Route path="add-results" element={<AddResults />} />
        <Route path="my-results" element={<MyResults />} />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin">
            <PortalLayout portal="Admin Portal" />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="account" element={<AccountSettings />} />
        <Route path="teachers" element={<Teachers />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="results" element={<AllResults />} />
        <Route path="reports" element={<Reports />} />
        <Route path="academics" element={<Academics />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
