import admin from "firebase-admin";
import fs from "fs";
import path from "path";
import User from "../models/User.js";

// Ensure Firebase Admin is initialized once
if (!admin.apps.length) {
  try {
    const serviceAccountPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      path.resolve("firebase-service-account.json");

    if (fs.existsSync(serviceAccountPath)) {
      const serviceAccount = JSON.parse(
        fs.readFileSync(serviceAccountPath, "utf-8"),
      );
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      admin.initializeApp({
        credential: admin.credential.cert(
          JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
        ),
      });
    } else {
      admin.initializeApp();
    }
  } catch (initErr) {
    console.error("Firebase Admin Init Error:", initErr.message);
  }
}

export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ message: "Unauthorized: No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await admin.auth().verifyIdToken(token);

    const uid = decodedToken.uid || decodedToken.user_id || decodedToken.sub;
    if (!uid) {
      return res.status(401).json({ message: "Unauthorized: Invalid token" });
    }

    const email = decodedToken.email || `${uid}@truecare.local`;
    const name = decodedToken.name || (email ? email.split("@")[0] : "Patient");

    let userRole = "patient";
    let dbUser = null;

    try {
      dbUser = await User.findOne({
        $or: [{ uid }, { firebaseUid: uid }, { email }],
      });

      if (dbUser && dbUser.role) {
        userRole = dbUser.role;
      }
    } catch (dbErr) {
      console.error("DB lookup error in authMiddleware:", dbErr.message);
      return res
        .status(500)
        .json({ message: "Server error verifying user permissions" });
    }

    req.user = {
      uid,
      email: dbUser?.email || email,
      name: dbUser?.name || name,
      role: userRole,
    };

    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);
    return res
      .status(401)
      .json({ message: "Unauthorized: Token verification failed" });
  }
};

// Role-Based Access Control (RBAC) Guard
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const userRole = req.user.role || "patient";
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        message: `Access denied. Requires [${allowedRoles.join(" or ")}] privileges.`,
      });
    }

    next();
  };
};

export const protect = verifyToken;
export default verifyToken;
