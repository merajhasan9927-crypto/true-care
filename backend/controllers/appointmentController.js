import * as appointmentModel from "../models/Appointment.js";

const Appointment =
  appointmentModel.Appointment ||
  appointmentModel.default ||
  appointmentModel.AppointmentModel;

export const createAppointment = async (req, res) => {
  try {
    const userId =
      req.user?.uid ||
      req.user?.id ||
      req.user?._id?.toString() ||
      req.user?.email;

    const doctorName =
      req.body.doctorName ||
      req.body.doctor ||
      req.body.specialist ||
      "Specialist Doctor";

    const date =
      req.body.date ||
      req.body.appointmentDate ||
      req.body.preferredDate ||
      new Date().toISOString().split("T")[0];

    const timeSlot =
      req.body.timeSlot || req.body.time || req.body.slot || "09:30 AM";

    const symptoms =
      req.body.symptoms ||
      req.body.reason ||
      req.body.chiefComplaint ||
      "General Consultation";

    const docData = {
      userId,
      patientUid: req.user?.uid || userId,
      patientEmail: req.user?.email || "",
      patientName:
        req.user?.name ||
        (req.user?.email ? req.user.email.split("@")[0] : "Patient"),
      doctorName,
      doctor: doctorName,
      date,
      timeSlot,
      symptoms,
      reason: symptoms,
    };

    if (req.body.status) {
      docData.status = req.body.status;
    }

    const appointment = await Appointment.create(docData);

    return res.status(201).json({
      message: "Appointment booked successfully.",
      appointment,
    });
  } catch (error) {
    console.error("Create Appointment Error:", error.message);
    return res.status(400).json({
      message: error.message || "Failed to book appointment.",
    });
  }
};

export const getMyAppointments = async (req, res) => {
  try {
    const userId =
      req.user?.uid ||
      req.user?.id ||
      req.user?._id?.toString() ||
      req.user?.email;

    const appointments = await Appointment.find({
      $or: [
        { userId },
        ...(req.user?.uid ? [{ patientUid: req.user.uid }] : []),
        ...(req.user?.email ? [{ patientEmail: req.user.email }] : []),
      ],
    }).sort({ createdAt: -1 });

    return res.status(200).json({ appointments });
  } catch (error) {
    console.error("Get My Appointments Error:", error.message);
    return res.status(500).json({ message: "Failed to load appointments." });
  }
};

export const getAllAppointments = async (req, res) => {
  try {
    const appointments = await Appointment.find().sort({ createdAt: -1 });
    return res.status(200).json({ appointments });
  } catch (error) {
    console.error("Get All Appointments Error:", error.message);
    return res.status(500).json({ message: "Failed to load appointments." });
  }
};

export const updateAppointmentStatus = async (req, res) => {
  try {
    const updated = await Appointment.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true },
    );
    if (!updated) {
      return res.status(404).json({ message: "Appointment not found." });
    }
    return res.status(200).json({ appointment: updated });
  } catch (error) {
    console.error("Update Appointment Error:", error.message);
    return res.status(400).json({ message: error.message });
  }
};
