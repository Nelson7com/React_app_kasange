import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Linda ukurasa kulingana na role. (Ulinzi wa kweli uko kwenye FastAPI: require_role)
export default function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/teacher"} replace />;
  }
  if (
    user.role === "teacher" &&
    user.mustChangePassword &&
    location.pathname !== "/teacher/account"
  ) {
    return <Navigate to="/teacher/account" replace />;
  }
  return children;
}
