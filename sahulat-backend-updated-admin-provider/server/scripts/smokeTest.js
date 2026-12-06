const { spawn } = require("child_process");
const path = require("path");
const net = require("net");

require("dotenv").config({ quiet: true });

const testMongoUri = process.env.MONGO_TEST_URI;
const configuredMongoUri = process.env.MONGO_URI;

const getMongoHost = (uri) => {
  try {
    return new URL(uri).host;
  } catch {
    return null;
  }
};

if (!testMongoUri) {
  console.log("Smoke tests skipped: configure MONGO_TEST_URI for an isolated test cluster");
  process.exit(0);
}
if (
  getMongoHost(testMongoUri) &&
  getMongoHost(testMongoUri) === getMongoHost(configuredMongoUri)
) {
  console.error("Smoke tests refused: MONGO_TEST_URI must use a separate test cluster");
  process.exit(1);
}

const getAvailablePort = () =>
  new Promise((resolve, reject) => {
    const portServer = net.createServer();
    portServer.once("error", reject);
    portServer.listen(0, "127.0.0.1", () => {
      const { port } = portServer.address();
      portServer.close((error) => (error ? reject(error) : resolve(port)));
    });
  });

const startupTimeoutMs = 60 * 1000;

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const redactStartupOutput = (value) =>
  value
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[redacted MongoDB URI]")
    .replace(/(MONGO_URI|MONGO_TEST_URI|JWT_SECRET|CLOUDINARY_API_SECRET)=\S+/gi, "$1=[redacted]");

const waitForServer = async (server, port, getExit, getOutput) => {
  const deadline = Date.now() + startupTimeoutMs;
  while (Date.now() < deadline) {
    const exit = getExit();
    if (exit) {
      throw new Error(
        `Server exited before readiness (${exit.code || exit.signal}). ${redactStartupOutput(getOutput())}`
      );
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return;
    } catch (error) {
      await wait(250);
    }
  }
  throw new Error(
    `Server did not become ready within ${startupTimeoutMs / 1000} seconds. ${redactStartupOutput(getOutput())}`
  );
};

const run = async () => {
  const port = await getAvailablePort();
  let exit;
  let startupOutput = "";
  const server = spawn(process.execPath, ["server.js"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      MONGO_URI: testMongoUri,
      PORT: String(port),
      NODE_ENV: "test"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  server.stdout.on("data", (chunk) => { startupOutput += chunk.toString(); });
  server.stderr.on("data", (chunk) => { startupOutput += chunk.toString(); });
  server.once("exit", (code, signal) => { exit = { code, signal }; });

  const failures = [];
  try {
    await waitForServer(server, port, () => exit, () => startupOutput);

    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    if (health.status !== 200) failures.push("Health endpoint did not return 200");

    const protectedResponse = await fetch(
      `http://127.0.0.1:${port}/api/customers/me`
    );
    if (protectedResponse.status !== 401) {
      failures.push("Protected endpoint did not return 401");
    }

    const services = await fetch(`http://127.0.0.1:${port}/api/services`);
    if (services.status !== 200) failures.push("Services endpoint did not return 200");

    const notFound = await fetch(`http://127.0.0.1:${port}/api/not-a-route`);
    if (notFound.status !== 404) failures.push("Unknown route did not return 404");

    if (failures.length > 0) throw new Error(failures.join("; "));
    console.log("Smoke tests passed against isolated test cluster: health, authentication, services, not-found");
  } finally {
    server.kill("SIGTERM");
  }
};

run().catch((error) => {
  console.error(`Smoke tests failed: ${error.message}`);
  server.kill("SIGTERM");
  process.exitCode = 1;
});
