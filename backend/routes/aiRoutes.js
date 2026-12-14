import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import { requireAIDiagnosisAccess } from "../middleware/paymentGateMiddleware.js";
import * as aiController from "../controllers/aiController.js";

const router = express.Router();

const handleDiagnose =
  aiController.diagnoseSymptoms ||
  aiController.analyzeSymptoms ||
  aiController.runDiagnosis ||
  aiController.createDiagnosis;

const handleHistory =
  aiController.getDiagnosisHistory ||
  aiController.getHistory ||
  aiController.getMyDiagnoses;

router.post("/diagnose", verifyToken, requireAIDiagnosisAccess, handleDiagnose);
router.get("/history", verifyToken, handleHistory);

export default router;
