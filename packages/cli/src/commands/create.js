import inquirer from "inquirer";
import axios from "axios";
import chalk from "chalk";
import ora from "ora";
import { getApiUrl, requireProfile } from "../config.js";

const SKILL_OPTIONS = [
  "solidity",
  "frontend",
  "backend",
  "devops",
  "smart-contract-audit",
  "subgraph",
  "technical-writing",
  "ui-ux",
  "data-analysis",
  "ai-ml",
];

export async function createCommand(options) {
  const profile = requireProfile();

  console.log(
    chalk.bold.white("\n  ─── Create a New Job ────────────────────────\n")
  );

  let jobData;

  if (options.ai) {
    jobData = await aiAssistedCreate(profile);
  } else if (options.title && options.description && options.reward) {
    // Inline mode: all flags provided
    jobData = await inlineCreate(options, profile);
  } else {
    // Interactive mode
    jobData = await interactiveCreate(profile);
  }

  if (!jobData) return;

  // Confirm before posting
  console.log(chalk.bold.white("\n  ─── Review Job Spec ────────────────────────\n"));
  console.log(`  Title:       ${chalk.cyan(jobData.title)}`);
  console.log(`  Description: ${chalk.dim(jobData.description)}`);
  console.log(`  Skills:      ${jobData.skills.map((s) => chalk.cyan(`#${s}`)).join(" ")}`);
  console.log(`  Reward:      ${chalk.green.bold(`${jobData.reward} 0G`)}`);
  console.log(`  Deadline:    ${chalk.dim(jobData.deadline)}`);
  console.log(`  Client:      ${chalk.dim(jobData.clientName)}`);
  console.log(`  Wallet:      ${chalk.dim(jobData.clientWallet)}`);

  const { confirm } = await inquirer.prompt([
    {
      type: "confirm",
      name: "confirm",
      message: "Post this job?",
      default: true,
    },
  ]);

  if (!confirm) {
    console.log(chalk.yellow("\n  Job not posted.\n"));
    return;
  }

  const spinner = ora("Posting job...").start();

  try {
    const { data } = await axios.post(`${getApiUrl()}/api/jobs`, jobData);
    spinner.succeed("Job posted!");

    console.log(chalk.bold.white("\n  ─── Job Created ────────────────────────────\n"));
    console.log(`  Job ID:      ${chalk.green.bold(data.job.id)}`);
    console.log(`  Title:       ${chalk.cyan(data.job.title)}`);
    console.log(`  Reward:      ${chalk.green(`${data.job.reward} 0G`)}`);
    if (data.job.specRootHash) {
      console.log(`  0G Hash:     ${chalk.dim(data.job.specRootHash)}`);
    }
    if (data.job.acceptanceCriteria?.length) {
      console.log(chalk.dim(`\n  Acceptance Criteria (AI-generated):`));
      data.job.acceptanceCriteria.forEach((c, i) => {
        console.log(chalk.dim(`    ${i + 1}. ${c}`));
      });
    }
    console.log(
      chalk.dim(`\n  Workers can find it via: workr list --all\n`)
    );
  } catch (err) {
    spinner.fail("Failed to post job");
    if (err.response?.data?.error) {
      console.error(chalk.red(`\n  ✖ ${err.response.data.error}\n`));
    } else {
      console.error(chalk.red(`\n  ✖ ${err.message}\n`));
    }
    process.exit(1);
  }
}

/* ─── Interactive mode ─── */

async function interactiveCreate(profile) {
  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "title",
      message: "Job title:",
      validate: (v) => v.trim().length > 0 || "Title is required",
    },
    {
      type: "editor",
      name: "description",
      message: "Job description (opens editor):",
      validate: (v) => v.trim().length > 10 || "Description must be at least 10 chars",
    },
    {
      type: "checkbox",
      name: "skills",
      message: "Required skills:",
      choices: SKILL_OPTIONS,
      validate: (v) => v.length > 0 || "Select at least one skill",
    },
    {
      type: "input",
      name: "reward",
      message: "Reward (in 0G tokens):",
      validate: (v) => {
        const n = Number(v);
        return (Number.isFinite(n) && n > 0) || "Enter a positive number";
      },
    },
    {
      type: "list",
      name: "deadlineChoice",
      message: "Deadline:",
      choices: [
        { name: "3 days", value: 3 },
        { name: "1 week", value: 7 },
        { name: "2 weeks", value: 14 },
        { name: "1 month", value: 30 },
        { name: "Custom date", value: "custom" },
      ],
    },
    {
      type: "input",
      name: "customDeadline",
      message: "Enter deadline (YYYY-MM-DD):",
      when: (a) => a.deadlineChoice === "custom",
      validate: (v) => !isNaN(Date.parse(v)) || "Enter a valid date",
    },
  ]);

  const deadline =
    answers.deadlineChoice === "custom"
      ? new Date(answers.customDeadline).toISOString()
      : new Date(Date.now() + answers.deadlineChoice * 86400000).toISOString();

  return {
    title: answers.title.trim(),
    description: answers.description.trim(),
    skills: answers.skills,
    reward: answers.reward,
    deadline,
    clientName: profile.name,
    clientWallet: profile.walletAddress,
  };
}

/* ─── Inline mode (all flags) ─── */

async function inlineCreate(options, profile) {
  const deadline = parseDeadline(options.deadline || "7 days");

  return {
    title: options.title,
    description: options.description,
    skills: SKILL_OPTIONS.filter(() => false), // will prompt below
    reward: options.reward,
    deadline,
    clientName: profile.name,
    clientWallet: profile.walletAddress,
  };
}

/* ─── AI-assisted mode ─── */

async function aiAssistedCreate(profile) {
  console.log(
    chalk.dim("  Describe the job in plain English and AI will draft the spec.\n")
  );

  const { prompt } = await inquirer.prompt([
    {
      type: "input",
      name: "prompt",
      message: "What do you need built?",
      validate: (v) => v.trim().length > 5 || "Describe the job in more detail",
    },
  ]);

  const spinner = ora("AI is drafting the job spec...").start();

  try {
    // Use the web API's chat endpoint via a simple POST to jobs with AI flag
    // For now, we'll construct a reasonable spec from the description
    const { data } = await axios.post(`${getApiUrl()}/api/jobs/draft`, {
      prompt: prompt.trim(),
      clientName: profile.name,
      clientWallet: profile.walletAddress,
    });

    spinner.succeed("Draft ready!");

    const draft = data.draft;

    // Let user review and edit
    const answers = await inquirer.prompt([
      {
        type: "input",
        name: "title",
        message: "Title:",
        default: draft.title,
      },
      {
        type: "input",
        name: "description",
        message: "Description:",
        default: draft.description,
      },
      {
        type: "checkbox",
        name: "skills",
        message: "Skills:",
        choices: SKILL_OPTIONS,
        default: draft.skills || [],
      },
      {
        type: "input",
        name: "reward",
        message: "Reward (0G):",
        default: draft.reward || "100",
      },
      {
        type: "list",
        name: "deadlineChoice",
        message: "Deadline:",
        choices: [
          { name: "3 days", value: 3 },
          { name: "1 week", value: 7 },
          { name: "2 weeks", value: 14 },
          { name: "1 month", value: 30 },
        ],
        default: 1,
      },
    ]);

    const deadline = new Date(
      Date.now() + answers.deadlineChoice * 86400000
    ).toISOString();

    return {
      title: answers.title,
      description: answers.description,
      skills: answers.skills,
      reward: answers.reward,
      deadline,
      clientName: profile.name,
      clientWallet: profile.walletAddress,
    };
  } catch (err) {
    spinner.fail("AI drafting failed");
    if (err.response?.status === 404) {
      console.log(chalk.yellow("\n  AI draft endpoint not available. Falling back to manual mode.\n"));
      return interactiveCreate(profile);
    }
    console.error(chalk.red(`\n  ✖ ${err.message}`));
    console.log(chalk.dim("  Falling back to manual mode.\n"));
    return interactiveCreate(profile);
  }
}

/* ─── helpers ─── */

function parseDeadline(str) {
  // Handle relative dates like "3 days", "1 week", "2 weeks", "1 month"
  const match = str.match(/^(\d+)\s*(day|week|month)/i);
  if (match) {
    const n = parseInt(match[1]);
    const unit = match[2].toLowerCase();
    const ms =
      unit.startsWith("day") ? n * 86400000 :
      unit.startsWith("week") ? n * 7 * 86400000 :
      n * 30 * 86400000;
    return new Date(Date.now() + ms).toISOString();
  }
  // Try parsing as ISO date
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d.toISOString();
  // Default: 7 days
  return new Date(Date.now() + 7 * 86400000).toISOString();
}
