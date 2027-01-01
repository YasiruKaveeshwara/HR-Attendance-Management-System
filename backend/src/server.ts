import "dotenv/config";
import type { Server } from "node:http";
import app from "./app.js";
import {
  connectDatabase,
  DatabaseConnectionError,
  DatabaseDisconnectionError,
  disconnectDatabase,
} from "./config/database.js";
import { getEnvironment } from "./config/environment.js";

const { mongodbUri, port } = getEnvironment();

let shuttingDown = false;

const shutdown = (server: Server, signal: NodeJS.Signals): void => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log(`Received ${signal}; shutting down.`);

  server.close((serverError) => {
    if (serverError) {
      console.error("HTTP server shutdown failed.");
      process.exitCode = 1;
    }

    void disconnectDatabase().catch((error: unknown) => {
      console.error(
        error instanceof DatabaseDisconnectionError
          ? error.message
          : "Unexpected error while disconnecting from MongoDB.",
      );
      process.exitCode = 1;
    });
  });
};

const startServer = async (): Promise<void> => {
  await connectDatabase(mongodbUri);

  const server = app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });

  process.once("SIGINT", () => shutdown(server, "SIGINT"));
  process.once("SIGTERM", () => shutdown(server, "SIGTERM"));
};

void startServer().catch((error: unknown) => {
  console.error(
    error instanceof DatabaseConnectionError
      ? error.message
      : "Unexpected error while starting the backend.",
  );
  process.exitCode = 1;
});
