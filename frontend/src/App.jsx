import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import ProtectedRoute from "./components/common/ProtectedRoute";

import LandingPage from "./pages/public/LandingPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import MarketPricesPage from "./pages/public/MarketPricesPage";
import NearbyMarketsPage from "./pages/public/NearbyMarketsPage";
import TransportEstimatorPage from "./pages/public/TransportEstimatorPage";
import RecommendationsPage from "./pages/public/RecommendationsPage";
import PriceTrendsPage from "./pages/public/PriceTrendsPage";
import MarketplacePage from "./pages/public/MarketplacePage";

import FarmerDashboard from "./pages/farmer/FarmerDashboard";
import BuyerDashboard from "./pages/buyer/BuyerDashboard";
import AdminDashboard from "./pages/admin/AdminDashboard";

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/markets/prices" element={<MarketPricesPage />} />
                <Route path="/markets/nearby" element={<NearbyMarketsPage />} />
                <Route path="/markets/trends" element={<PriceTrendsPage />} />
                <Route path="/tools/transport-estimator" element={<TransportEstimatorPage />} />
                <Route path="/tools/recommendations" element={<RecommendationsPage />} />
                <Route path="/marketplace" element={<MarketplacePage />} />

                <Route
                  path="/farmer/*"
                  element={
                    <ProtectedRoute allowedRoles={["farmer"]}>
                      <FarmerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/buyer/*"
                  element={
                    <ProtectedRoute allowedRoles={["buyer"]}>
                      <BuyerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/*"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
