import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import { getApiUrl, getProfile } from "../config.js";

export async function statusCommand(jobId, options) {
  const spinner = ora("Fetching status...").start();

  try {
    if (jobId) {
      // Show submissions for a specific job
      const { data } = await axios.get(`${getApiUrl()}/api/ship`, {
        params: { jobId },
      });

      spinner.stop();

      if (!data.submissions?.length) {
        console.log(
          chalk.yellow(`\n  No submissions found for ${jobId}.\n`)
        );
        return;
      }

      console.log(
        chalk.bold.white(
          `\n  ─── Submissions for ${jobId} ───────────────────\n`
        )
      );

      data.submissions.forEach((s) => {
        const statusIcon =
          s.status === "verified"
            ? chalk.green("✓ verified")
            : s.status === "needs_review"
            ? chalk.yellow("⚠ needs review")
            : chalk.dim("pending");

        console.log(`  ${chalk.cyan(s.submissionId)}  ${statusIcon}`);
        console.log(
          `  worker: ${chalk.dim(s.workerName || s.walletAddress)}`
        );
        console.log(
          `  deliverable: ${chalk.dim(s.deliverableUrl || s.deliverableFile || "—")}`
        );
        if (s.submittedAt) {
          console.log(
            `  submitted: ${chalk.dim(new Date(s.submittedAt).toLocaleString())}`
          );
        }
        console.log(
          chalk.dim(
            "  ─────────────────────────────────────────────────"
          )
        );
      });
    } else {
      // Show all submissions for current wallet
      const profile = getProfile();
      const wallet = options.wallet || profile?.walletAddress;

      if (!wallet) {
        spinner.stop();
        console.log(
          chalk.yellow(
            "\n  Provide --wallet or set up a profile first.\n"
          )
        );
        return;
      }

      const { data } = await axios.get(`${getApiUrl()}/api/ship`, {
        params: { wallet },
      });

      spinner.stop();

      if (!data.submissions?.length) {
        console.log(
          chalk.yellow("\n  No submissions found for your wallet.\n")
        );
        console.log(
          chalk.dim("  Submit work with: workr ship <job-id> --url <url>\n")
        );
        return;
      }

      console.log(
        chalk.bold.white(
          `\n  ─── Your Submissions ───────────────────────\n`
        )
      );

      data.submissions.forEach((s) => {
        const statusIcon =
          s.status === "verified"
            ? chalk.green("✓")
            : s.status === "needs_review"
            ? chalk.yellow("⚠")
            : chalk.dim("⧖");

        console.log(
          `  ${statusIcon}  ${chalk.cyan(s.jobId)}  ${chalk.dim(s.submissionId)}  ${chalk.dim(new Date(s.submittedAt).toLocaleDateString())}`
        );
      });

      console.log();
    }
  } catch (err) {
    spinner.fail("Failed to fetch status");
    if (err.code === "ECONNREFUSED") {
      console.error(
        chalk.red(`\n  ✖ Cannot connect to Workr API at ${getApiUrl()}\n`)
      );
    } else {
      console.error(chalk.red(`\n  ✖ ${err.message}\n`));
    }
    process.exit(1);
  }
}
