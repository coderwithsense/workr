#!/usr/bin/env node
import { program } from "commander";
import { listCommand } from "./commands/list.js";
import { shipCommand } from "./commands/ship.js";
import { profileCommand } from "./commands/profile.js";

program
  .name("workr")
  .description("AI-verified work marketplace — list jobs, ship work, get paid.")
  .version("0.1.0");

program
  .command("list")
  .description("Browse open jobs matching your skills")
  .option("-s, --skills <skills>", "Filter by skills (comma separated)")
  .option("-a, --all", "Show all jobs regardless of your profile skills")
  .action(listCommand);

program
  .command("ship")
  .description("Submit your deliverable for AI verification")
  .argument("<job-id>", "The job ID to submit work for")
  .option("-u, --url <url>", "URL of your deliverable (repo, live link, etc.)")
  .option("-f, --file <file>", "Path to deliverable file")
  .option("-m, --message <message>", "Short message to the client")
  .action(shipCommand);

program
  .command("profile")
  .description("Manage your Workr profile")
  .addCommand(
    (() => {
      const sub = program.createCommand("setup").description("Setup your profile").action(() => profileCommand("setup"));
      return sub;
    })()
  )
  .addCommand(
    (() => {
      const sub = program.createCommand("view").description("View your current profile").action(() => profileCommand("view"));
      return sub;
    })()
  )
  .addCommand(
    (() => {
      const sub = program.createCommand("update").description("Update your profile").action(() => profileCommand("update"));
      return sub;
    })()
  );

program.parse();
