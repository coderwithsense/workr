import inquirer from "inquirer";
import chalk from "chalk";
import ora from "ora";
import axios from "axios";
import { getProfile, setProfile, getApiUrl } from "../config.js";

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

export async function profileCommand(action) {
  if (action === "view") {
    return viewProfile();
  }
  if (action === "setup" || action === "update") {
    return setupProfile(action);
  }
}

function viewProfile() {
  const profile = getProfile();

  if (!profile) {
    console.log(
      chalk.yellow(
        "\n  No profile found. Run `workr profile setup` to get started.\n"
      )
    );
    return;
  }

  console.log(
    chalk.bold.white("\n  ─── Your Workr Profile ──────────────────────\n")
  );
  console.log(`  Name:          ${chalk.cyan(profile.name)}`);
  console.log(`  Wallet:        ${chalk.cyan(profile.walletAddress)}`);
  console.log(
    `  Telegram:      ${chalk.cyan(profile.telegram || "—")}`
  );
  console.log(
    `  Skills:        ${profile.skills.map((s) => chalk.cyan(`#${s}`)).join(" ")}`
  );
  console.log(`  API URL:       ${chalk.dim(getApiUrl())}`);

  // Check if profile exists on server
  const spinner = ora("Checking server...").start();
  axios
    .get(`${getApiUrl()}/api/profile?wallet=${profile.walletAddress}`)
    .then((res) => {
      spinner.succeed("Profile synced with server");
      if (res.data?.profile?.updatedAt) {
        console.log(
          chalk.dim(
            `  Last synced:   ${new Date(res.data.profile.updatedAt).toLocaleString()}`
          )
        );
      }
    })
    .catch(() => {
      spinner.info("Profile is local only (not synced to server)");
    })
    .finally(() => {
      console.log();
    });
}

async function setupProfile(action) {
  const existing = getProfile();
  const isUpdate = action === "update" && existing;

  console.log(
    chalk.bold.white(
      `\n  ─── ${isUpdate ? "Update" : "Setup"} Workr Profile ──────────────────\n`
    )
  );

  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "name",
      message: "Your name or handle:",
      default: existing?.name || "",
      validate: (v) => v.trim().length > 0 || "Name is required",
    },
    {
      type: "input",
      name: "walletAddress",
      message: "Your wallet address (for payments):",
      default: existing?.walletAddress || "",
      validate: (v) =>
        /^0x[a-fA-F0-9]{40}$/.test(v.trim()) ||
        "Enter a valid EVM wallet address",
    },
    {
      type: "input",
      name: "telegram",
      message: "Telegram handle (optional, for client comms):",
      default: existing?.telegram || "",
    },
    {
      type: "checkbox",
      name: "skills",
      message: "Select your skills:",
      choices: SKILL_OPTIONS,
      default: existing?.skills || [],
      validate: (v) => v.length > 0 || "Select at least one skill",
    },
  ]);

  const spinner = ora("Saving profile...").start();

  try {
    // Save locally
    const profile = {
      name: answers.name.trim(),
      walletAddress: answers.walletAddress.trim(),
      telegram: answers.telegram.trim(),
      skills: answers.skills,
      updatedAt: new Date().toISOString(),
    };

    setProfile(profile);

    // Sync with backend cache (fire-and-forget)
    await axios
      .post(`${getApiUrl()}/api/profile/cache`, {
        profile: {
          ...profile,
          iNFTTokenId: null,
          completedJobs: 0,
        },
        txHash: null,
      })
      .catch(() => {
        // Non-fatal
      });

    spinner.succeed("Profile saved!");

    console.log(
      chalk.bold.white(
        "\n  ─── Profile Summary ─────────────────────────\n"
      )
    );
    console.log(`  Name:     ${chalk.cyan(profile.name)}`);
    console.log(`  Wallet:   ${chalk.cyan(profile.walletAddress)}`);
    console.log(
      `  Skills:   ${profile.skills.map((s) => chalk.cyan(`#${s}`)).join(" ")}`
    );
    console.log(
      chalk.dim("\n  Run `workr list` to browse open jobs.\n")
    );
  } catch (err) {
    spinner.fail("Failed to save profile");
    console.error(chalk.red(`\n  ✖ ${err.message}\n`));
    process.exit(1);
  }
}
