import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import { getApiUrl, requireProfile } from "../config.js";

export async function listCommand(options) {
  const profile = requireProfile();
  const spinner = ora("Fetching jobs...").start();

  try {
    const skills = options.all
      ? []
      : options.skills
      ? options.skills.split(",").map((s) => s.trim())
      : profile.skills || [];

    const params = skills.length ? { skills: skills.join(",") } : {};
    const { data } = await axios.get(`${getApiUrl()}/api/jobs`, { params });

    spinner.stop();

    if (!data.jobs || data.jobs.length === 0) {
      console.log(chalk.yellow("\n  No jobs found matching your skills.\n"));
      console.log(
        chalk.dim("  Try `workr list --all` to see all open jobs.\n")
      );
      return;
    }

    console.log(
      chalk.bold.white(`\n  ${data.jobs.length} open job${data.jobs.length > 1 ? "s" : ""} found\n`)
    );

    data.jobs.forEach((job, i) => {
      const tags = job.skills.map((s) => chalk.cyan(`#${s}`)).join(" ");
      const reward = chalk.green(`${job.reward} 0G`);
      const deadline = chalk.dim(new Date(job.deadline).toLocaleDateString());

      console.log(
        chalk.bold(`  [${job.id}] ${job.title}`) + "  " + reward
      );
      console.log(`  ${tags}  ${chalk.dim("·")}  deadline: ${deadline}`);
      console.log(chalk.dim(`  ${job.description.slice(0, 100)}...`));

      if (i < data.jobs.length - 1) {
        console.log(chalk.dim("  ─────────────────────────────────────────────────"));
      }
    });

    console.log(
      chalk.dim(`\n  Run \`workr ship <job-id>\` to submit your work.\n`)
    );
  } catch (err) {
    spinner.fail("Failed to fetch jobs");
    if (err.code === "ECONNREFUSED") {
      console.error(chalk.red(`\n  ❌ Cannot connect to Workr API at ${getApiUrl()}`));
      console.error(chalk.dim("  Make sure the web app is running.\n"));
    } else {
      console.error(chalk.red(`\n  ❌ ${err.message}\n`));
    }
    process.exit(1);
  }
}
