import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import { requireAIDiagnosisAccess } from "../middleware/paymentGateMiddleware.js";
import {
  diagnoseSymptoms,
  getDiagnosisHistory,
} from "../controllers/aiController.js";

const router = express.Router();

router.post(
  "/diagnose",
  verifyToken,
  requireAIDiagnosisAccess,
  diagnoseSymptoms,
);
router.get("/history", verifyToken, getDiagnosisHistory);

export default router;
