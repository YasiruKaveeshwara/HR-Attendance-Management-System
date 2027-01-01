import "dotenv/config";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import {
  connectDatabase,
  DatabaseConnectionError,
  DatabaseDisconnectionError,
  disconnectDatabase,
} from "./config/database.js";
import {
  EnvironmentConfigurationError,
  getEnvironment,
} from "./config/environment.js";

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
  const { apiPrefix, frontendOrigin, mongodbUri, port } = getEnvironment();
  const app = createApp({ apiPrefix, frontendOrigin });
  await connectDatabase(mongodbUri);

  const server = app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });

  process.once("SIGINT", () => shutdown(server, "SIGINT"));
  process.once("SIGTERM", () => shutdown(server, "SIGTERM"));
};

void startServer().catch((error: unknown) => {
  if (
    error instanceof DatabaseConnectionError ||
    error instanceof EnvironmentConfigurationError
  ) {
    console.error(error.message);
  } else {
    console.error("Unexpected error while starting the backend.");
  }
  process.exitCode = 1;
});
