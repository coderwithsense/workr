import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import inquirer from "inquirer";
import { getApiUrl, requireProfile } from "../config.js";

export async function shipCommand(jobId, options) {
  const profile = requireProfile();

  // If no deliverable specified, prompt for it
  if (!options.url && !options.file) {
    const answers = await inquirer.prompt([
      {
        type: "list",
        name: "type",
        message: "How are you delivering?",
        choices: [
          { name: "URL (repo, live link, etc.)", value: "url" },
          { name: "File path", value: "file" },
        ],
      },
      {
        type: "input",
        name: "url",
        message: "Deliverable URL:",
        when: (a) => a.type === "url",
        validate: (v) =>
          v.trim().startsWith("http") || "Enter a valid URL",
      },
      {
        type: "input",
        name: "file",
        message: "File path:",
        when: (a) => a.type === "file",
        validate: (v) => v.trim().length > 0 || "Enter a file path",
      },
      {
        type: "input",
        name: "message",
        message: "Brief note about what you built (optional):",
      },
    ]);

    options.url = answers.url || null;
    options.file = answers.file || null;
    options.message = answers.message || options.message || "";
  }

  console.log(
    chalk.bold.white(
      `\n  ─── Shipping Work ──────────────────────────\n`
    )
  );
  console.log(`  Job:          ${chalk.cyan(jobId)}`);
  console.log(`  Worker:       ${chalk.cyan(profile.name)}`);
  console.log(
    `  Deliverable:  ${chalk.cyan(options.url || options.file)}`
  );
  if (options.message) {
    console.log(`  Note:         ${chalk.dim(options.message)}`);
  }

  // Fetch job to preview test cases (informational only — server reads from DB).
  const spinner = ora("Fetching job details...").start();

  let testCases = [];
  try {
    const { data } = await axios.get(`${getApiUrl()}/api/jobs`);
    const job = data.jobs.find((j) => j.id.toLowerCase() === jobId.toLowerCase());
    if (Array.isArray(job?.testCases)) testCases = job.testCases;
    if (job) {
      spinner.succeed(`Found: ${job.title}`);
    } else {
      spinner.warn("Job not found in listing, proceeding anyway");
    }
  } catch {
    spinner.warn("Could not fetch job details, proceeding anyway");
  }

  if (testCases.length > 0) {
    console.log(chalk.dim(`\n  Will run ${testCases.length} test case${testCases.length === 1 ? "" : "s"}:`));
    testCases.forEach((tc, i) => {
      console.log(chalk.dim(`    ${i + 1}. ${tc.text}  ${chalk.dim(`[${tc.kind}]`)}`));
    });
    console.log();
  }

  const verifySpinner = ora("Submitting + running tests...").start();

  try {
    const payload = {
      jobId,
      walletAddress: profile.walletAddress,
      workerName: profile.name,
      deliverableUrl: options.url || null,
      deliverableFile: options.file || null,
      message: options.message || "",
    };

    const { data } = await axios.post(`${getApiUrl()}/api/ship`, payload);

    const tcs = Array.isArray(data.testCases) ? data.testCases : [];
    const trs = Array.isArray(data.testResults) ? data.testResults : [];
    const passed = trs.filter((r) => r.status === "pass").length;
    const failed = trs.filter((r) => r.status === "fail").length;
    const inconclusive = trs.filter((r) => r.status === "inconclusive").length;

    if (data.status === "verified") {
      verifySpinner.succeed(chalk.green.bold(`Verified! ${passed}/${tcs.length} tests passed.`));
    } else if (data.status === "needs_review") {
      verifySpinner.warn(chalk.yellow(`Needs review — ${passed}/${tcs.length} tests passed`));
    } else {
      verifySpinner.info(`Status: ${data.status}`);
    }

    console.log(chalk.bold.white("\n  ─── Test Results ───────────────────────────\n"));
    console.log(`  Submission:   ${chalk.cyan(data.submissionId)}`);
    console.log(`  Job:          ${chalk.cyan(data.jobId)}`);
    console.log(
      `  Status:       ${
        data.status === "verified"
          ? chalk.green.bold("✓ VERIFIED")
          : chalk.yellow("⚠ NEEDS REVIEW")
      }`
    );

    if (tcs.length > 0) {
      const byId = new Map(trs.map((r) => [r.testCaseId, r]));
      console.log();
      tcs.forEach((tc) => {
        const r = byId.get(tc.id);
        const status = r?.status ?? "inconclusive";
        const icon =
          status === "pass" ? chalk.green("✓") :
          status === "fail" ? chalk.red("✖") :
                              chalk.gray("○");
        const evidence = r?.evidence ? chalk.dim(`  · ${r.evidence}`) : "";
        console.log(`  ${icon} ${tc.text}${evidence}`);
      });

      if (failed > 0 || inconclusive > 0) {
        console.log(
          chalk.dim(
            `\n  ${failed} failed, ${inconclusive} inconclusive — run \`workr status ${data.submissionId}\` for details.`,
          ),
        );
      }
    }

    const apiUrl = getApiUrl().replace(/\/$/, "");
    console.log(chalk.dim(`\n  Full report: ${apiUrl}/submissions/${data.submissionId}\n`));

    if (data.status === "verified") {
      console.log(
        chalk.green(
          `  Escrow release pending. Funds will be sent to ${profile.walletAddress}.\n`,
        ),
      );
    } else {
      console.log(
        chalk.dim(`  The client will review your submission manually.\n`),
      );
    }
  } catch (err) {
    verifySpinner.fail("Submission failed");
    if (err.response?.data?.error) {
      console.error(chalk.red(`\n  ✖ ${err.response.data.error}\n`));
    } else if (err.code === "ECONNREFUSED") {
      console.error(
        chalk.red(`\n  ✖ Cannot connect to Workr API at ${getApiUrl()}\n`)
      );
    } else {
      console.error(chalk.red(`\n  ✖ ${err.message}\n`));
    }
    process.exit(1);
  }
}
