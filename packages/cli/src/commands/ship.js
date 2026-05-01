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

  // Fetch job to get acceptance criteria
  const spinner = ora("Fetching job details...").start();

  let acceptanceCriteria = [];
  try {
    const { data } = await axios.get(`${getApiUrl()}/api/jobs`);
    const job = data.jobs.find(
      (j) => j.id.toLowerCase() === jobId.toLowerCase()
    );
    if (job?.acceptanceCriteria) {
      acceptanceCriteria = job.acceptanceCriteria;
    }
    if (job) {
      spinner.succeed(`Found: ${job.title}`);
    } else {
      spinner.warn("Job not found in listing, proceeding anyway");
    }
  } catch {
    spinner.warn("Could not fetch job details, proceeding anyway");
  }

  if (acceptanceCriteria.length > 0) {
    console.log(
      chalk.dim(`\n  AI will verify against ${acceptanceCriteria.length} criteria:`)
    );
    acceptanceCriteria.forEach((c, i) => {
      console.log(chalk.dim(`    ${i + 1}. ${c}`));
    });
    console.log();
  }

  const verifySpinner = ora(
    "Submitting + running AI verification..."
  ).start();

  try {
    const payload = {
      jobId,
      walletAddress: profile.walletAddress,
      workerName: profile.name,
      deliverableUrl: options.url || null,
      deliverableFile: options.file || null,
      message: options.message || "",
      acceptanceCriteria,
    };

    const { data } = await axios.post(`${getApiUrl()}/api/ship`, payload);

    if (data.status === "verified") {
      verifySpinner.succeed(chalk.green.bold("Verified! All criteria passed."));
    } else if (data.status === "needs_review") {
      verifySpinner.warn(
        chalk.yellow("Needs review - some criteria not met")
      );
    } else {
      verifySpinner.info(`Status: ${data.status}`);
    }

    console.log(
      chalk.bold.white(
        "\n  ─── Verification Report ────────────────────\n"
      )
    );
    console.log(`  Submission:   ${chalk.cyan(data.submissionId)}`);
    console.log(`  Job:          ${chalk.cyan(data.jobId)}`);
    console.log(
      `  Status:       ${
        data.status === "verified"
          ? chalk.green.bold("✓ VERIFIED")
          : chalk.yellow("⚠ NEEDS REVIEW")
      }`
    );

    if (data.verification?.results?.length) {
      console.log();
      data.verification.results.forEach((r) => {
        const icon = r.pass ? chalk.green("✓") : chalk.red("✖");
        const note = r.note ? chalk.dim(` (${r.note})`) : "";
        console.log(`  ${icon} ${r.criterion}${note}`);
      });
    }

    if (data.submissionRootHash) {
      console.log(
        chalk.dim(`\n  Submission hash: ${data.submissionRootHash}`)
      );
    }
    if (data.reportRootHash) {
      console.log(
        chalk.dim(`  Report hash:     ${data.reportRootHash}`)
      );
    }

    if (data.status === "verified") {
      console.log(
        chalk.green(
          `\n  Escrow release pending. Funds will be sent to ${profile.walletAddress}.\n`
        )
      );
    } else {
      console.log(
        chalk.dim(
          `\n  The client will review your submission manually.\n`
        )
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
