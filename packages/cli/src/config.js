import Conf from "conf";

export const config = new Conf({
  projectName: "workr",
  defaults: {
    apiUrl: process.env.WORKR_API_URL || "http://localhost:3000",
    profile: null,
  },
});

export function getProfile() {
  return config.get("profile");
}

export function setProfile(profile) {
  config.set("profile", profile);
}

export function getApiUrl() {
  return config.get("apiUrl");
}

export function requireProfile() {
  const profile = getProfile();
  if (!profile) {
    console.error(
      "\n❌ No profile found. Run \`workr profile setup\` first.\n"
    );
    process.exit(1);
  }
  return profile;
}
