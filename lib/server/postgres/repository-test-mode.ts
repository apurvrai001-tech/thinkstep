export function repositoryTestMode(env: Readonly<Record<string, string | undefined>>) {
  const mode = env.THINKSTEP_REPOSITORY_TEST;
  const contract002 = env.THINKSTEP_CONTRACT_002 === "1";
  if (env.THINKSTEP_HOSTED_RUNNER === "1" && (mode !== "hosted002" || !contract002)) {
    throw new Error("Hosted runner requires hosted002 mode and contract 002 in the Vitest worker");
  }
  if (mode !== undefined && mode !== "native" && mode !== "wasm" && mode !== "hosted" && mode !== "hosted002") {
    throw new Error("Invalid THINKSTEP_REPOSITORY_TEST mode");
  }
  if (mode === "hosted002" && !contract002) {
    throw new Error("hosted002 requires THINKSTEP_CONTRACT_002=1");
  }
  return { mode, contract002 };
}
