/** @file Runs the real app as a child process for the integration tests. */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import path from "node:path";

/** Project root directory. */
export const root = path.join(import.meta.dirname, "../..");

/**
 * Asks the operating system for an unused port (port 0 means "any").
 *
 * @returns The port number
 */
export function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Starts the app and waits until it listens and has its database.
 *
 * @param port - Port for the app
 * @param database - MongoDB connection string for the app
 * @param env - Extra environment variables
 * @returns The running process; the caller must `kill()` it
 * @throws If the app is not ready within 10 seconds
 */
export function startServer(
  port: number,
  database: string,
  env: NodeJS.ProcessEnv = {}
): Promise<ChildProcess> {
  const child = spawn(process.execPath, ["src/app.ts"], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      MONGO_URI: database,
      SESSION_SECRET: "test-secret",
      // The tests register and fail logins far more often than real visitors
      LOGIN_RATE_LIMIT: "1000",
      REGISTER_RATE_LIMIT: "1000",
      ...env,
    },
  });
  let output = "";
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server did not start:\n${output}`));
    }, 10_000);
    // Watch the app's output for its two "ready" messages
    const collect = (chunk: Buffer) => {
      output += chunk;
      if (
        output.includes("Server started") &&
        output.includes("Connected to MongoDB")
      ) {
        clearTimeout(timer);
        resolve(child);
      }
    };
    child.stdout!.on("data", collect);
    child.stderr!.on("data", collect);
  });
}
