import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("sfml_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("sfml_token");
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest("/auth/me")
      .then((res) => {
        setUser(res.user);
        localStorage.setItem("sfml_user", JSON.stringify(res.user));
      })
      .catch(() => {
        localStorage.removeItem("sfml_token");
        localStorage.removeItem("sfml_user");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const persistSession = (data) => {
    localStorage.setItem("sfml_token", data.access_token);
    localStorage.setItem("sfml_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const login = async (email, password, expectedRole) => {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        expected_role: expectedRole || null,
      }),
    });
    return persistSession(data);
  };

  const registerFarmer = async (payload) => {
    const data = await apiRequest("/auth/register/farmer", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return persistSession(data);
  };

  const registerBuyer = async (payload) => {
    const data = await apiRequest("/auth/register/buyer", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return persistSession(data);
  };

  const refreshProfile = async () => {
    const res = await apiRequest("/auth/me");
    localStorage.setItem("sfml_user", JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem("sfml_token");
    localStorage.removeItem("sfml_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        registerFarmer,
        registerBuyer,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
