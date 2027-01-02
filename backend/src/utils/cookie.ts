import type { CookieOptions, Response } from "express";

export interface AuthCookieOptions {
  name: string;
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  lifetimeSeconds: number;
}

export const getAuthCookieOptions = (
  options: AuthCookieOptions,
): CookieOptions => ({
  httpOnly: true,
  secure: options.secure,
  sameSite: options.sameSite,
  path: "/",
  maxAge: options.lifetimeSeconds * 1000,
});

export const setAuthCookie = (
  response: Response,
  token: string,
  options: AuthCookieOptions,
): void => {
  // The token is written only as a cookie; it is never included in response JSON.
  response.cookie(options.name, token, getAuthCookieOptions(options));
};

export const clearAuthCookie = (
  response: Response,
  options: AuthCookieOptions,
): void => {
  response.clearCookie(options.name, {
    httpOnly: true,
    secure: options.secure,
    sameSite: options.sameSite,
    path: "/",
  });
};
