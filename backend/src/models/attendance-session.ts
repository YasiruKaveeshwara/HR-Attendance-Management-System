import mongoose, { type Model, type Types } from "mongoose";

export interface IAttendanceSession {
  employee: Types.ObjectId;
  checkInAt: Date;
  checkOutAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSessionSchema = new mongoose.Schema<IAttendanceSession>(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    checkInAt: {
      type: Date,
      required: true,
    },
    checkOutAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: "attendance_sessions",
  },
);

attendanceSessionSchema.pre("validate", function () {
  if (this.get("checkOutAt") === null) {
    this.invalidate("checkOutAt", "must be omitted until checkout.");
  }

  // Reject impossible session intervals before they can be stored.
  if (
    this.checkInAt instanceof Date &&
    this.checkOutAt instanceof Date &&
    this.checkOutAt < this.checkInAt
  ) {
    this.invalidate("checkOutAt", "must be at or after checkInAt.");
  }
});

attendanceSessionSchema.index({ employee: 1, checkInAt: -1 });
// MongoDB indexes null/missing checkout values, while completed sessions leave the index.
attendanceSessionSchema.index(
  { employee: 1 },
  {
    unique: true,
    partialFilterExpression: { checkOutAt: null },
  },
);

export const AttendanceSessionModel: Model<IAttendanceSession> =
  mongoose.models.AttendanceSession ??
  mongoose.model<IAttendanceSession>(
    "AttendanceSession",
    attendanceSessionSchema,
  );

export default AttendanceSessionModel;
