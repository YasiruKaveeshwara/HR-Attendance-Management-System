import mongoose, { type Model } from "mongoose";

export const USER_ROLES = ["ADMIN", "EMPLOYEE"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface IUser {
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const USER_FIELD_LIMITS = {
  fullName: 120,
  email: 254,
  employeeCode: 32,
  phone: 32,
  department: 100,
  designation: 100,
} as const;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmployee = function (this: IUser): boolean {
  return this.role === "EMPLOYEE";
};
const removePasswordHash = (
  _document: unknown,
  value: object,
): object => {
  Reflect.deleteProperty(value, "passwordHash");
  return value;
};

const userSchema = new mongoose.Schema<IUser>(
  {
    employeeCode: {
      type: String,
      trim: true,
      maxlength: USER_FIELD_LIMITS.employeeCode,
      required: isEmployee,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: USER_FIELD_LIMITS.fullName,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: USER_FIELD_LIMITS.email,
      match: EMAIL_PATTERN,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: USER_FIELD_LIMITS.phone,
    },
    department: {
      type: String,
      trim: true,
      maxlength: USER_FIELD_LIMITS.department,
      required: isEmployee,
    },
    designation: {
      type: String,
      trim: true,
      maxlength: USER_FIELD_LIMITS.designation,
      required: isEmployee,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      minlength: 1,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  { timestamps: true },
);

userSchema.pre("validate", function () {
  if (this.role !== "ADMIN") {
    return;
  }

  // Keep employee-only fields off administrator records even when supplied directly.
  for (const field of ["employeeCode", "department", "designation"] as const) {
    if (this[field] !== undefined) {
      this.invalidate(field, "is not available for administrator accounts.");
    }
  }
});

// Keep password hashes out of default queries and document serialization.
userSchema.set("toJSON", { transform: removePasswordHash });
userSchema.set("toObject", { transform: removePasswordHash });

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { employeeCode: 1 },
  {
    unique: true,
    partialFilterExpression: { employeeCode: { $type: "string" } },
  },
);

export const UserModel: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", userSchema);

export default UserModel;
