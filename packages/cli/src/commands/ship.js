import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import { getApiUrl, requireProfile } from "../config.js";

export async function shipCommand(jobId, options) {
  const profile = requireProfile();

  if (!options.url && !options.file) {
    console.error(chalk.red("\n  ❌ Provide a deliverable via --url or --file\n"));
    console.error(chalk.dim("  Example: workr ship JOB123 --url https://github.com/you/repo\n"));
    process.exit(1);
  }

  console.log(chalk.bold.white(`\n  Shipping work for job ${chalk.cyan(jobId)}...\n`));

  const spinner = ora("Submitting deliverable...").start();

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

    spinner.succeed("Deliverable submitted!");

    console.log(chalk.bold.white("\n  ─── Submission Status ───────────────────────\n"));
    console.log(`  Job ID:       ${chalk.cyan(data.jobId)}`);
    console.log(`  Submission:   ${chalk.cyan(data.submissionId)}`);
    console.log(`  Status:       ${chalk.yellow("Pending AI Verification")}`);
    console.log(
      `\n  ${chalk.dim("AI is now verifying your work against acceptance criteria.")}`
    );
    console.log(
      `  ${chalk.dim("You'll be notified once verification completes.")}\n`
    );
    console.log(
      chalk.dim(`  Track status: ${getApiUrl()}/jobs/${data.jobId}\n`)
    );
  } catch (err) {
    spinner.fail("Submission failed");
    if (err.response?.data?.error) {
      console.error(chalk.red(`\n  ❌ ${err.response.data.error}\n`));
    } else if (err.code === "ECONNREFUSED") {
      console.error(chalk.red(`\n  ❌ Cannot connect to Workr API at ${getApiUrl()}\n`));
    } else {
      console.error(chalk.red(`\n  ❌ ${err.message}\n`));
    }
    process.exit(1);
  }
}
