import { GoogleGenerativeAI } from "@google/generative-ai";
import Diagnosis from "../models/Diagnosis.js";

// Normalize common typos so triage keywords still match accurately
function normalizeSymptomsText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\bcheast\b|\bchst\b/g, "chest")
    .replace(/\bheadech\b|\bheadach\b|\bhedach\b/g, "headache")
    .replace(/\bsevear\b|\bsever\b|\bsvr\b/g, "severe")
    .replace(/\bbreth\b|\bbreething\b|\bbrething\b|\bshortnes\b/g, "breath")
    .replace(/\bstrk\b|\bstok\b/g, "stroke")
    .replace(/\buncounsious\b|\bunconcious\b|\bfaintd\b/g, "unconscious")
    .replace(/\bbleding\b|\bblooding\b/g, "bleeding")
    .replace(/\s+/g, " ")
    .trim();
}

function evaluateEmergencyFlags(normalizedText) {
  const hasSeverityWord =
    /\b(severe|extreme|unbearable|intense|crushing|sudden|acute|worst|worsening)\b/.test(
      normalizedText,
    );

  const hasDirectEmergencyKeyword =
    normalizedText.includes("chest pain") ||
    normalizedText.includes("chest tightness") ||
    normalizedText.includes("chest pressure") ||
    normalizedText.includes("heart attack") ||
    normalizedText.includes("cardiac") ||
    normalizedText.includes("difficulty breathing") ||
    normalizedText.includes("shortness of breath") ||
    normalizedText.includes("cannot breathe") ||
    normalizedText.includes("cant breathe") ||
    normalizedText.includes("trouble breathing") ||
    normalizedText.includes("stroke") ||
    normalizedText.includes("unconscious") ||
    normalizedText.includes("fainting") ||
    normalizedText.includes("seizure") ||
    normalizedText.includes("convulsion") ||
    normalizedText.includes("anaphylaxis") ||
    normalizedText.includes("severe bleeding") ||
    normalizedText.includes("uncontrolled bleeding") ||
    normalizedText.includes("coughing blood") ||
    normalizedText.includes("vomiting blood") ||
    normalizedText.includes("slurred speech") ||
    normalizedText.includes("face drooping");

  // High-risk symptom clusters (e.g., chest + left arm pain even without typing "severe")
  const hasChest = normalizedText.includes("chest");
  const hasArmOrJawOrSweat =
    normalizedText.includes("left arm") ||
    normalizedText.includes("arm pain") ||
    normalizedText.includes("jaw pain") ||
    normalizedText.includes("cold sweat") ||
    normalizedText.includes("sweating") ||
    normalizedText.includes("breath") ||
    normalizedText.includes("dizzy") ||
    normalizedText.includes("dizziness");

  const hasSevereNeuro =
    (normalizedText.includes("headache") || normalizedText.includes("head")) &&
    (hasSeverityWord ||
      normalizedText.includes("vision") ||
      normalizedText.includes("confused") ||
      normalizedText.includes("numbness") ||
      normalizedText.includes("weakness"));

  const isCritical =
    hasDirectEmergencyKeyword ||
    (hasChest && (hasArmOrJawOrSweat || hasSeverityWord)) ||
    hasSevereNeuro ||
    (normalizedText.includes("bleeding") && hasSeverityWord) ||
    (normalizedText.includes("breath") && hasSeverityWord);

  return { isCritical, hasSeverityWord };
}

function isMildHomeCare(normalizedText) {
  const mildTerms = [
    "cold",
    "fever",
    "mild fever",
    "runny nose",
    "sneezing",
    "sore throat",
    "cough",
    "fatigue",
    "tired",
    "headache",
    "mild headache",
    "body ache",
    "mild pain",
    "gas",
    "acidity",
  ];
  return mildTerms.some(term => normalizedText.includes(term));
}

export const analyzeSymptoms = async (req, res) => {
  try {
    const { symptoms, age, gender, medicalHistory } = req.body;

    const symptomsArray = Array.isArray(symptoms)
      ? symptoms.map(s => String(s).trim()).filter(Boolean)
      : typeof symptoms === "string"
        ? symptoms
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
        : [];

    const symptomsText = symptomsArray.join(", ");

    if (symptomsArray.length === 0) {
      return res
        .status(400)
        .json({ error: "Please provide symptoms to analyze." });
    }

    const normalizedText = normalizeSymptomsText(symptomsText);
    const { isCritical } = evaluateEmergencyFlags(normalizedText);

    let aiResult = null;

    if (process.env.GEMINI_API_KEY) {
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const candidateModels = [
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite",
      ];

      for (const modelName of candidateModels) {
        try {
          const model = genAI.getGenerativeModel({ model: modelName });
          const prompt = `You are a clinical triage AI assistant. Analyze the following patient symptoms (tolerate minor spelling mistakes like "cheast" = "chest", "headech" = "headache", "sevear" = "severe") and return ONLY valid JSON (no markdown code blocks):
Patient Symptoms: ${symptomsText}
Age: ${age || "Not specified"}
Gender: ${gender || "Not specified"}
Medical History: ${medicalHistory || "None reported"}

Triage Rules:
- Return "emergency" for chest pain, chest pain with left arm/jaw pain, breathing difficulty, stroke signs, severe bleeding, unconsciousness, or severe acute headache.
- Return "consult-doctor" for persistent, moderate, or unclear symptoms that need a doctor's evaluation.
- Return "home-care" only for mild, uncomplicated symptoms (e.g., mild cold, light fever, light cough, mild fatigue, mild headache, gas/acidity).

Return JSON with this exact structure:
{
  "recommendedAction": "emergency" | "consult-doctor" | "home-care",
  "aiAnalysis": "Detailed clinical triage assessment and actionable guidance",
  "guidanceItems": [
    "If home-care: 2-4 general OTC medicine options (e.g., paracetamol/acetaminophen for mild fever, ORS for dehydration, saline nasal spray) with a note to confirm dose/allergies with a pharmacist.",
    "If emergency: 3-4 immediate first-aid/stabilization steps to do BEFORE reaching the hospital (e.g., call emergency services immediately, sit or lie down calmly, loosen tight clothing, do not drive yourself).",
    "If consult-doctor: 2-3 safe monitoring/preparation steps before the appointment."
  ]
}`;

          const response = await model.generateContent(prompt);
          const rawText = response.response
            .text()
            .replace(/```json|```/g, "")
            .trim();
          aiResult = JSON.parse(rawText);
          if (aiResult) break;
        } catch (geminiErr) {
          console.log(`Gemini (${modelName}) fallback:`, geminiErr.message);
        }
      }
    }

    const validActions = ["emergency", "consult-doctor", "home-care"];
    let recommendedAction = aiResult?.recommendedAction;

    if (!validActions.includes(recommendedAction)) {
      recommendedAction = isCritical
        ? "emergency"
        : isMildHomeCare(normalizedText)
          ? "home-care"
          : "consult-doctor";
    }

    // Safety override: never let red-flag emergency symptoms be downgraded
    if (isCritical) {
      recommendedAction = "emergency";
    }

    const aiAnalysis =
      aiResult?.aiAnalysis ||
      aiResult?.summary ||
      (recommendedAction === "emergency"
        ? "Potentially acute cardiopulmonary, neurological, or emergency symptoms detected. Please seek immediate emergency medical care or locate the nearest Emergency ER right away."
        : recommendedAction === "home-care"
          ? `Your reported symptoms (${symptomsText}) appear mild. Rest, stay hydrated, monitor for worsening signs, and consult a doctor if symptoms persist or become severe.`
          : `Clinical evaluation recommended for reported symptoms: ${symptomsText}. Please schedule a specialist consultation and seek urgent care if symptoms worsen.`);

    const defaultGuidanceByAction = {
      emergency: [
        "Call emergency services or have someone take you to the nearest ER immediately — do not drive yourself.",
        "Stop all activity, sit upright or lie down in a comfortable position, and try to stay calm.",
        "Loosen any tight clothing around your neck, chest, or waist to help breathing.",
        "Keep note of the exact time symptoms started and bring a list of any current medications or allergies.",
      ],
      "home-care": [
        "For mild fever or aches: consider standard OTC paracetamol (acetaminophen) as labeled — confirm with a pharmacist if you have liver issues or other medications.",
        "For nasal congestion or sore throat: saline nasal spray or warm salt-water gargles.",
        "For mild dehydration: oral rehydration salts (ORS) and plenty of fluids.",
        "Rest and seek a doctor's evaluation if symptoms persist beyond a few days or worsen.",
      ],
      "consult-doctor": [
        "Track when symptoms started, how often they occur, and anything that makes them better or worse.",
        "Avoid starting new prescription medications until a doctor evaluates you.",
        "If symptoms suddenly become severe (e.g., chest pain, trouble breathing), switch to emergency care immediately.",
      ],
    };

    const guidanceLabel =
      recommendedAction === "emergency"
        ? "Immediate Steps Before Reaching the Hospital"
        : recommendedAction === "home-care"
          ? "General OTC & Home Treatment Options"
          : "While Waiting for Your Doctor Visit";

    const guidanceItems =
      Array.isArray(aiResult?.guidanceItems) &&
      aiResult.guidanceItems.length > 0
        ? aiResult.guidanceItems.map(String)
        : defaultGuidanceByAction[recommendedAction];

    const userId =
      req.user?.uid || req.user?.id || req.user?._id || "guest-user";
    const userEmail = req.user?.email || "";

    const savedRecord = await Diagnosis.create({
      userId,
      userEmail,
      symptoms: symptomsArray,
      recommendedAction,
      aiAnalysis,
      guidanceLabel,
      guidanceItems,
    });

    const recordObj = savedRecord.toObject();

    return res.status(200).json({
      ...recordObj,
      guidanceLabel,
      guidanceItems,
      diagnosis: {
        ...recordObj,
        guidanceLabel,
        guidanceItems,
      },
    });
  } catch (error) {
    console.error("AI Controller Error:", error);
    return res.status(500).json({ error: "Failed to analyze symptoms." });
  }
};

export const getDiagnosisHistory = async (req, res) => {
  try {
    const userId = req.user?.uid || req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized", history: [] });
    }

    // Strictly return only records belonging to the authenticated user
    const history = await Diagnosis.find({ userId })
      .sort({ createdAt: -1 })
      .limit(20);

    return res.status(200).json({ history });
  } catch (error) {
    console.error("Get Diagnosis History Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to fetch diagnosis history." });
  }
};
