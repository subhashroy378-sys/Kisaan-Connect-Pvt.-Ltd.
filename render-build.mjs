// Render's existing build command is npm ci. Keep local installs lightweight.
if (process.env.RENDER === "true" || process.env.NODE_ENV === "production") {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, [process.env.npm_execpath, "run", "build"], {
    stdio: "inherit",
  });
}
