import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel, type UserRole } from "../models/user.js";
import {
  AuthTokenError,
  verifyAuthToken,
  type AuthTokenOptions,
} from "../utils/token.js";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  fullName: string;
  email: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
}

export interface AuthenticatedRequest {
  authUser?: AuthenticatedUser;
}

export interface AuthenticationOptions {
  token: AuthTokenOptions;
  cookieName: string;
}

export const authenticate =
  (options: AuthenticationOptions): RequestHandler =>
  async (request, _response, next) => {
    try {
      const token = request.cookies?.[options.cookieName];
      if (typeof token !== "string" || token.length === 0) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      let claims;
      try {
        claims = verifyAuthToken(token, options.token);
      } catch (error) {
        if (error instanceof AuthTokenError) {
          throw new AppError(
            401,
            ERROR_CODES.unauthorized,
            "Authentication is required.",
          );
        }
        throw error;
      }

      if (!mongoose.Types.ObjectId.isValid(claims.sub)) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      // Current database state is authoritative; JWT role/state claims are not used for authorization.
      const user = await UserModel.findById(claims.sub)
        .select(
          "_id fullName email role isActive mustChangePassword employeeCode department designation",
        )
        .lean();

      if (user === null || user.isActive !== true) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      Object.assign(request, {
        authUser: {
          id: String(user._id),
          role: user.role,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          fullName: user.fullName,
          email: user.email,
          employeeCode: user.employeeCode,
          department: user.department,
          designation: user.designation,
        } satisfies AuthenticatedUser,
      });

      next();
    } catch (error) {
      next(error);
    }
  };
