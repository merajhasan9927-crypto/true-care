import Appointment from "../models/Appointment.js";

// POST /api/appointments (Patient only)
export const createAppointment = async (req, res) => {
  try {
    const {
      patientName,
      department,
      doctorName,
      date,
      time,
      reason,
      consultationType,
    } = req.body;

    const appointment = await Appointment.create({
      patientUid: req.user.uid,
      patientEmail: req.user.email,
      patientName: patientName || req.user.name || req.user.email.split("@")[0],
      department: department || "General Medicine",
      doctorName: doctorName || "Assigned Specialist",
      date,
      time,
      reason,
      consultationType: consultationType || "In-Person",
      status: "scheduled",
    });

    res.status(201).json({
      message: "Appointment scheduled successfully",
      appointment,
    });
  } catch (error) {
    console.error("Create Appointment Error:", error.message);
    res.status(500).json({ message: "Failed to book appointment" });
  }
};

// GET /api/appointments/my (Patient only)
export const getMyAppointments = async (req, res) => {
  try {
    const appointments = await Appointment.find({
      $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
    }).sort({ createdAt: -1 });

    res.status(200).json({ appointments });
  } catch (error) {
    console.error("Get My Appointments Error:", error.message);
    res.status(500).json({ message: "Failed to fetch appointments" });
  }
};

// GET /api/appointments/doctor/queue (Doctor only)
export const getDoctorAppointments = async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ appointments });
  } catch (error) {
    console.error("Doctor Queue Error:", error.message);
    res.status(500).json({ message: "Failed to load clinical queue" });
  }
};

// PUT /api/appointments/:id/prescribe (Doctor only)
export const completeConsultation = async (req, res) => {
  try {
    const { diagnosis, prescription, doctorNotes } = req.body;
    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: "completed",
          diagnosis: diagnosis || "",
          prescription: prescription || "",
          doctorNotes: doctorNotes || "",
          reviewedBy: req.user.name || req.user.email,
        },
      },
      { new: true },
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    res.status(200).json({
      message: "Consultation completed and prescription saved",
      appointment,
    });
  } catch (error) {
    console.error("Complete Consultation Error:", error.message);
    res.status(500).json({ message: "Failed to save prescription" });
  }
};
