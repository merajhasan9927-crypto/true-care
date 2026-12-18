import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import AiDiagnosis from "./pages/AiDiagnosis";
import EmergencyMap from "./pages/EmergencyMap";
import Appointments from "./pages/Appointments";
import MedicalRecords from "./pages/MedicalRecords";
import Profile from "./pages/Profile";
import DoctorDashboard from "./pages/DoctorDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import PatientPayments from "./pages/PatientPayments";

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-slate-50 flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Auth />} />

              {/* Authenticated Routes (All Roles) */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />

              {/* Patient-Only Clinical & Billing Routes */}
              <Route
                path="/diagnosis"
                element={
                  <ProtectedRoute allowedRoles={["patient"]}>
                    <AiDiagnosis />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/appointments"
                element={
                  <ProtectedRoute allowedRoles={["patient"]}>
                    <Appointments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/records"
                element={
                  <ProtectedRoute allowedRoles={["patient"]}>
                    <MedicalRecords />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payments"
                element={
                  <ProtectedRoute allowedRoles={["patient"]}>
                    <PatientPayments />
                  </ProtectedRoute>
                }
              />

              {/* Emergency ER (All Authenticated Roles) */}
              <Route
                path="/emergency"
                element={
                  <ProtectedRoute allowedRoles={["patient", "doctor", "admin"]}>
                    <EmergencyMap />
                  </ProtectedRoute>
                }
              />
              {/* Redirect old /emergency-map links to /emergency */}
              <Route
                path="/emergency-map"
                element={<Navigate to="/emergency" replace />}
              />

              {/* Doctor-Only Clinical Route */}
              <Route
                path="/doctor"
                element={
                  <ProtectedRoute allowedRoles={["doctor"]}>
                    <DoctorDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Admin-Only Hospital Operations Route */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Fallback so unknown routes never show a blank page */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </Router>
    </AuthProvider>
  );
}
