import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import { getApiUrl, getProfile } from "../config.js";

export async function listCommand(options) {
  const profile = getProfile();

  if (!profile && !options.all && !options.skills) {
    console.log(
      chalk.yellow("  ⚠ No profile found. Showing all jobs.")
    );
    console.log(
      chalk.dim("  Run `workr profile setup` to filter by your skills.\n")
    );
    options.all = true;
  }

  const spinner = ora("Fetching jobs...").start();

  try {
    const skills = options.all
      ? []
      : options.skills
      ? options.skills.split(",").map((s) => s.trim())
      : profile?.skills || [];

    const params = skills.length ? { skills: skills.join(",") } : {};
    const { data } = await axios.get(`${getApiUrl()}/api/jobs`, { params });

    spinner.stop();

    if (!data.jobs || data.jobs.length === 0) {
      console.log(chalk.yellow("\n  No jobs found matching your criteria.\n"));
      console.log(chalk.dim("  Try `workr list --all` to see all open jobs."));
      console.log(chalk.dim("  Or `workr create` to post a new job.\n"));
      return;
    }

    // Raw JSON output
    if (options.json) {
      console.log(JSON.stringify(data.jobs, null, 2));
      return;
    }

    console.log(
      chalk.bold.white(
        `\n  ${data.jobs.length} open job${data.jobs.length > 1 ? "s" : ""} found\n`
      )
    );

    data.jobs.forEach((job, i) => {
      const tags = job.skills.map((s) => chalk.cyan(`#${s}`)).join(" ");
      const reward = chalk.green.bold(`${job.reward} 0G`);
      const deadline = new Date(job.deadline);
      const daysLeft = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / (1000 * 60 * 60 * 24))
      );
      const deadlineStr =
        daysLeft <= 1
          ? chalk.red("due today!")
          : daysLeft <= 3
          ? chalk.yellow(`${daysLeft}d left`)
          : chalk.dim(`${daysLeft}d left`);

      console.log(
        `  ${chalk.bold.white(job.id)}  ${chalk.bold(job.title)}  ${reward}  ${deadlineStr}`
      );
      console.log(`  ${tags}`);
      console.log(
        chalk.dim(
          `  ${job.description.length > 120 ? job.description.slice(0, 120) + "..." : job.description}`
        )
      );
      console.log(
        chalk.dim(`  client: ${job.clientName || "anonymous"}`)
      );

      if (i < data.jobs.length - 1) {
        console.log(chalk.dim("  ─────────────────────────────────────────────────"));
      }
    });

    console.log(
      chalk.dim(
        `\n  workr ship <job-id> --url <deliverable>  to submit work`
      )
    );
    console.log(
      chalk.dim(
        `  workr create                             to post a new job\n`
      )
    );
  } catch (err) {
    spinner.fail("Failed to fetch jobs");
    if (err.code === "ECONNREFUSED") {
      console.error(
        chalk.red(`\n  ✖ Cannot connect to Workr API at ${getApiUrl()}`)
      );
      console.error(
        chalk.dim(
          "  Make sure the web app is running (npm run dev in packages/web).\n"
        )
      );
    } else {
      console.error(chalk.red(`\n  ✖ ${err.message}\n`));
    }
    process.exit(1);
  }
}
