import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-xl border border-emerald-200 bg-white px-6 py-4 text-sm font-medium text-emerald-800 shadow-sm">
          {t("common.loading")}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback =
      user.role === "admin"
        ? "/admin"
        : user.role === "buyer"
        ? "/buyer"
        : "/farmer";
    return <Navigate to={fallback} replace />;
  }

  return children;
}
