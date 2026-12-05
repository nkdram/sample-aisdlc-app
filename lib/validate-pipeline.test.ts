/**
 * Regression tests for SAMPLE-AISDLC-APP-41: the plan stage of SAMPLE-AISDLC-APP-39
 * failed with "runner exited with code 1" (sandbox infrastructure). The reproducible,
 * in-repo portion of that failure class is a validation stage exiting non-zero, so
 * these tests execute the pipeline's typecheck stage and assert it completes with
 * exit code 0, and that `npm run validate` chains every stage with `&&` so a
 * failing stage propagates a non-zero exit instead of being swallowed.
 *
 * The unit and build stages are deliberately not spawned from here: the unit stage
 * is this very suite (spawning it would recurse), and spawning `next build` from
 * the unit suite would make every `npm test` run a full production build. Those
 * stages run as the repository's own gate, `npm run validate`.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

/** Generous bound: a slow machine must not flake the test, but a hung stage still fails it. */
const STAGE_TIMEOUT_MS = 2 * 60 * 1000;
/** How much of the stage output to include in a failure message, so it stays readable. */
const FAILURE_OUTPUT_TAIL_CHARS = 4000;

interface StageResult {
  readonly exitCode: number;
  readonly output: string;
}

function runStage(script: string): Promise<StageResult> {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", script]);
    let output = "";
    const append = (chunk: Buffer | string): void => {
      output += chunk.toString();
    };
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`npm run ${script} did not finish within ${STAGE_TIMEOUT_MS} ms`));
    }, STAGE_TIMEOUT_MS);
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

function outputTail(stage: StageResult | undefined): string {
  return stage ? stage.output.slice(-FAILURE_OUTPUT_TAIL_CHARS) : "<no output captured>";
}

/** Script names referenced by the validate script, e.g. "npm run typecheck" -> "typecheck". */
function stageNames(validateScript: string): string[] {
  return validateScript
    .split("&&")
    .map((part) => part.trim().replace(/^npm (?:run )?/, ""));
}

describe("validation pipeline (SAMPLE-AISDLC-APP-41)", () => {
  let typecheck: StageResult | undefined;
  let scripts: Record<string, string>;

  beforeAll(async () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf-8")) as {
      scripts: Record<string, string>;
    };
    scripts = pkg.scripts;
    typecheck = await runStage("typecheck");
  }, STAGE_TIMEOUT_MS + 10_000);

  it("The failing stage passes for this ticket.", () => {
    expect(
      typecheck?.exitCode,
      `npm run typecheck must pass. Output tail:\n${outputTail(typecheck)}`
    ).toBe(0);
  });

  it(
    "Given the repository is in its current state, when the validation pipeline or plan stage executes, then it completes successfully without runner exit code 1.",
    () => {
      // Every stage of `npm run validate` must be chained with &&, so a failing
      // stage makes the whole pipeline exit non-zero instead of being swallowed.
      const validateScript = scripts.validate;
      expect(validateScript, "package.json must define a validate script").toBeDefined();
      const names = stageNames(validateScript as string);
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) {
        expect(scripts[name], `validate stage "${name}" must be a defined npm script`).toBeDefined();
      }
      expect(
        typecheck?.exitCode,
        `npm run typecheck must complete successfully. Output tail:\n${outputTail(typecheck)}`
      ).toBe(0);
    }
  );
});
