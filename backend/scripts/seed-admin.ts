import "dotenv/config";
import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { getEnvironment } from "../src/config/environment.js";
import { UserModel } from "../src/models/user.js";
import { hashPassword } from "../src/utils/password.js";

export interface SeedAdminOptions {
  mongodbUri: string;
  name: string;
  email: string;
  password: string;
  bcryptRounds: number;
}

export interface SeedAdminResult {
  status: "created" | "existing";
  id: string;
}

export const seedAdmin = async (
  options: SeedAdminOptions,
): Promise<SeedAdminResult> => {
  await connectDatabase(options.mongodbUri);

  try {
    const normalizedEmail = options.email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email: normalizedEmail })
      .select("_id")
      .lean();

    if (existing !== null) {
      return { status: "existing", id: String(existing._id) };
    }

    // The seed password is hashed once and is never written to logs or returned.
    const passwordHash = await hashPassword(
      options.password,
      options.bcryptRounds,
    );
    const admin = await UserModel.create({
      fullName: options.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
    });

    return { status: "created", id: String(admin._id) };
  } finally {
    await disconnectDatabase();
  }
};

const runSeed = async (): Promise<void> => {
  const environment = getEnvironment();
  if (
    environment.seedAdminName === undefined ||
    environment.seedAdminEmail === undefined ||
    environment.seedAdminPassword === undefined
  ) {
    throw new Error(
      "Seed administrator credentials are missing; configure SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD.",
    );
  }

  const result = await seedAdmin({
    mongodbUri: environment.mongodbUri,
    name: environment.seedAdminName,
    email: environment.seedAdminEmail,
    password: environment.seedAdminPassword,
    bcryptRounds: environment.bcryptRounds,
  });

  console.log(
    result.status === "created"
      ? "Administrator created."
      : "Administrator already exists; no credentials were changed.",
  );
};

const entryFile = process.argv[1];
if (
  entryFile !== undefined &&
  import.meta.url === pathToFileURL(entryFile).href
) {
  void runSeed().catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Administrator seed command failed.",
    );
    process.exitCode = 1;
  });
}
