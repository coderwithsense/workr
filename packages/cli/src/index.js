#!/usr/bin/env node
import { program } from "commander";
import chalk from "chalk";
import { listCommand } from "./commands/list.js";
import { shipCommand } from "./commands/ship.js";
import { profileCommand } from "./commands/profile.js";
import { createCommand } from "./commands/create.js";
import { statusCommand } from "./commands/status.js";
import { getApiUrl } from "./config.js";

const banner = chalk.green(`
  ██╗    ██╗ ██████╗ ██████╗ ██╗  ██╗██████╗
  ██║    ██║██╔═══██╗██╔══██╗██║ ██╔╝██╔══██╗
  ██║ █╗ ██║██║   ██║██████╔╝█████╔╝ ██████╔╝
  ██║███╗██║██║   ██║██╔══██╗██╔═██╗ ██╔══██╗
  ╚███╔███╔╝╚██████╔╝██║  ██║██║  ██╗██║  ██║
   ╚══╝╚══╝  ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝
`) + chalk.dim("  AI-verified work marketplace on 0G\n");

program
  .name("workr")
  .description("AI-verified work marketplace — list jobs, ship work, get paid.")
  .version("0.1.0")
  .addHelpText("beforeAll", banner)
  .hook("preAction", () => {
    // Show API URL on all commands for transparency
    console.log(chalk.dim(`  api: ${getApiUrl()}\n`));
  });

program
  .command("list")
  .alias("ls")
  .description("Browse open jobs matching your skills")
  .option("-s, --skills <skills>", "Filter by skills (comma separated)")
  .option("-a, --all", "Show all jobs regardless of your profile skills")
  .option("-j, --json", "Output raw JSON")
  .action(listCommand);

program
  .command("create")
  .alias("new")
  .description("Create a new job posting (interactive or AI-assisted)")
  .option("--ai", "Use AI to help draft the job spec from a description")
  .option("-t, --title <title>", "Job title")
  .option("-d, --description <desc>", "Job description")
  .option("-r, --reward <amount>", "Reward in 0G tokens")
  .option("--deadline <date>", "Deadline (e.g. '7 days', '2026-05-10')")
  .action(createCommand);

program
  .command("ship")
  .description("Submit your deliverable for AI verification")
  .argument("<job-id>", "The job ID to submit work for")
  .option("-u, --url <url>", "URL of your deliverable (repo, live link, etc.)")
  .option("-f, --file <file>", "Path to deliverable file")
  .option("-m, --message <message>", "Short message describing what you built")
  .action(shipCommand);

program
  .command("status")
  .description("Check the status of a job or your submissions")
  .argument("[job-id]", "Optional job ID to check")
  .option("-w, --wallet <wallet>", "Filter submissions by wallet")
  .action(statusCommand);

program
  .command("profile")
  .description("Manage your Workr profile")
  .addCommand(
    (() => {
      const sub = program
        .createCommand("setup")
        .description("Setup your worker profile")
        .action(() => profileCommand("setup"));
      return sub;
    })()
  )
  .addCommand(
    (() => {
      const sub = program
        .createCommand("view")
        .description("View your current profile")
        .action(() => profileCommand("view"));
      return sub;
    })()
  )
  .addCommand(
    (() => {
      const sub = program
        .createCommand("update")
        .description("Update your profile")
        .action(() => profileCommand("update"));
      return sub;
    })()
  );

program
  .command("config")
  .description("Show or set CLI configuration")
  .option("--api <url>", "Set the API URL")
  .action(async (options) => {
    const { config } = await import("./config.js");
    if (options.api) {
      config.set("apiUrl", options.api);
      console.log(chalk.green(`  ✓ API URL set to ${options.api}\n`));
    } else {
      console.log(chalk.bold.white("\n  ─── Workr Config ───────────────────────────\n"));
      console.log(`  API URL:    ${chalk.cyan(getApiUrl())}`);
      console.log(`  Profile:    ${chalk.cyan(config.get("profile") ? "configured" : "not set")}`);
      console.log(chalk.dim(`\n  Config file: ${config.path}\n`));
    }
  });

program.parse();
