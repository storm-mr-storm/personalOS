import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export async function writeGeneratedState(
  outputPath: string,
  state: unknown,
) {
  const directory = path.dirname(outputPath);
  const basename = path.basename(outputPath);
  const tempPath = path.join(
    directory,
    `.${basename}.${process.pid}.${Date.now()}.tmp`,
  );

  await mkdir(directory, { recursive: true });

  try {
    await writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    await rename(tempPath, outputPath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}
