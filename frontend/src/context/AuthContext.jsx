/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { auth } from "../firebase";
import axios from "axios";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [dbUser, setDbUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Sign up with Email & Password (verifies optional staff access code on server)
  const signup = async (email, password, additionalData = {}) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);

    try {
      const token = await cred.user.getIdToken();
      const res = await axios.put(
        "https://true-care-i4or.onrender.com/api/auth/profile",
        {
          name: additionalData.name || "",
          accessCode: additionalData.accessCode || "",
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setDbUser(res.data.user);
    } catch (e) {
      console.warn("Could not sync profile to DB:", e.message);
      setDbUser({
        uid: cred.user.uid,
        email: cred.user.email,
        name:
          additionalData.name || cred.user.email?.split("@")[0] || "Patient",
        role: "patient",
      });
    }
    return cred;
  };

  // Sign in
  const login = (email, password) => {
    return signInWithEmailAndPassword(auth, email, password);
  };

  // Google sign in
  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    return signInWithPopup(auth, provider);
  };

  // Logout
  const logout = () => {
    setDbUser(null);
    return signOut(auth);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setCurrentUser(user);

      if (user) {
        localStorage.removeItem(`truecare_role_${user.uid}`);

        try {
          const token = await user.getIdToken();
          const res = await axios.get(
            "https://true-care-i4or.onrender.com/api/auth/profile",
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
          const fetchedUser = res.data.user || {};

          setDbUser({
            ...fetchedUser,
            email: fetchedUser.email || user.email,
            name:
              fetchedUser.name ||
              user.displayName ||
              user.email?.split("@")[0] ||
              "Patient",
            role: fetchedUser.role || "patient",
          });
        } catch {
          setDbUser({
            uid: user.uid,
            email: user.email,
            name: user.displayName || user.email?.split("@")[0] || "Patient",
            role: "patient",
          });
        }
      } else {
        setDbUser(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const value = {
    currentUser,
    dbUser,
    setDbUser,
    loading,
    signup,
    login,
    loginWithGoogle,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      currentUser: null,
      dbUser: null,
      setDbUser: () => {},
      loading: false,
      login: async () => {},
      signup: async () => {},
      logout: async () => {},
      loginWithGoogle: async () => {},
    };
  }
  return context;
};

export default AuthProvider;
