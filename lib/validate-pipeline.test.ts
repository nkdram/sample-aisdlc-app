/**
 * Regression tests for SAMPLE-AISDLC-APP-41: the plan stage of SAMPLE-AISDLC-APP-39
 * failed with "runner exited with code 1". The reproducible, in-repo portion of that
 * failure class is the validation pipeline exiting non-zero, so these tests execute
 * `npm run validate` (typecheck + unit tests + production build) and assert it
 * completes with exit code 0 and without a runner failure.
 *
 * `npm run validate` itself runs `npm test`, which runs this file again. The
 * NESTED_RUN_FLAG environment variable breaks that recursion: the nested run (the
 * unit stage inside the pipeline this test spawned) asserts the flag is set and
 * passes; only the outermost run spawns the pipeline and checks its exit code.
 */
import { spawn } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";

/** Marks a vitest run that happens inside the pipeline spawned by this file. */
const NESTED_RUN_FLAG = "TIP_VALIDATE_PIPELINE_TEST_NESTED";
/** Generous bound: a slow machine must not flake the test, but a hung pipeline still fails it. */
const VALIDATE_TIMEOUT_MS = 8 * 60 * 1000;
/** How much of the pipeline output to include in a failure message, so it stays readable. */
const FAILURE_OUTPUT_TAIL_CHARS = 4000;

interface PipelineResult {
  readonly exitCode: number;
  readonly output: string;
}

function runValidatePipeline(): Promise<PipelineResult> {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "validate"], {
      env: { ...process.env, [NESTED_RUN_FLAG]: "1" },
    });
    let output = "";
    const append = (chunk: Buffer | string): void => {
      output += chunk.toString();
    };
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`npm run validate did not finish within ${VALIDATE_TIMEOUT_MS} ms`));
    }, VALIDATE_TIMEOUT_MS);
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    child.once("error", (error: Error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("close", (code: number | null) => {
      clearTimeout(timeout);
      resolve({ exitCode: code ?? -1, output });
    });
  });
}

function outputTail(pipeline: PipelineResult | undefined): string {
  return pipeline ? pipeline.output.slice(-FAILURE_OUTPUT_TAIL_CHARS) : "<no output captured>";
}

describe("validation pipeline (SAMPLE-AISDLC-APP-41)", () => {
  let pipeline: PipelineResult | undefined;

  beforeAll(async () => {
    // The nested run is the unit stage of the pipeline this file spawned; spawning it
    // again would recurse forever, so only the outermost run executes the pipeline.
    if (process.env[NESTED_RUN_FLAG]) return;
    pipeline = await runValidatePipeline();
  }, VALIDATE_TIMEOUT_MS + 10_000);

  it("The failing stage passes for this ticket.", () => {
    if (process.env[NESTED_RUN_FLAG]) {
      // Reaching this assertion proves the unit stage executes inside the pipeline this
      // test spawned; the outermost run asserts that pipeline's exit code below.
      expect(process.env[NESTED_RUN_FLAG]).toBeDefined();
      return;
    }
    expect(
      pipeline?.exitCode,
      `npm run validate must pass. Output tail:\n${outputTail(pipeline)}`
    ).toBe(0);
  });

  it(
    "Given the repository is in its current state, when the validation pipeline or plan stage executes, then it completes successfully without runner exit code 1.",
    () => {
      if (process.env[NESTED_RUN_FLAG]) {
        expect(process.env[NESTED_RUN_FLAG]).toBeDefined();
        return;
      }
      expect(pipeline?.output).not.toContain("runner exited with code 1");
      expect(
        pipeline?.exitCode,
        `npm run validate must complete successfully. Output tail:\n${outputTail(pipeline)}`
      ).toBe(0);
    }
  );
});
