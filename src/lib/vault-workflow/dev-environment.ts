export function getObsidianDevEnvironment(
  env: Record<string, string | undefined> = process.env,
): NodeJS.ProcessEnv {
  return {
    ...env,
    NODE_ENV: getNodeEnv(env.NODE_ENV),
    DASHBOARD_DATA_SOURCE: "obsidian",
  };
}

function getNodeEnv(value: string | undefined) {
  if (value === "production" || value === "test") return value;

  return "development";
}
