const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const rawBase = "https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/";
const errors = [];

function readJson(relativePath) {
  const file = path.join(root, relativePath);
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    errors.push(`${relativePath}: ${error.message}`);
    return null;
  }
}

function localPathFromRaw(url) {
  if (typeof url !== "string" || !url.startsWith(rawBase)) return null;
  return url.slice(rawBase.length);
}

const repo = readJson("repo.json");
if (!repo) process.exit(1);

if (repo.name !== "LuNa Provider") errors.push("repo.json: name must be LuNa Provider");
if (repo.url !== rawBase + "repo.json") errors.push("repo.json: repository URL does not match this repo");
if (!Array.isArray(repo.addons)) errors.push("repo.json: addons must be an array");
if (repo.count !== repo.addons.length) errors.push("repo.json: count does not match addons.length");

const seenSlugs = new Set();
const seenIds = new Set();

for (const addon of repo.addons || []) {
  if (!addon.slug || seenSlugs.has(addon.slug)) errors.push(`Duplicate or missing addon slug: ${addon.slug}`);
  seenSlugs.add(addon.slug);

  if (!addon.id || seenIds.has(addon.id)) errors.push(`Duplicate or missing addon id: ${addon.id}`);
  seenIds.add(addon.id);

  const manifestPath = `addons/${addon.slug}/manifest.json`;
  const manifest = readJson(manifestPath);
  if (!manifest) continue;

  if (addon.manifestUrl !== rawBase + manifestPath) {
    errors.push(`${addon.slug}: manifestUrl must point to ${manifestPath}`);
  }
  if (manifest.id !== addon.id) errors.push(`${addon.slug}: repo id and manifest id differ`);
  if (manifest.ecosystem !== "aperture") errors.push(`${addon.slug}: ecosystem must be aperture for LuNa compatibility`);

  const logoPath = localPathFromRaw(addon.logoUrl);
  if (!logoPath || !fs.existsSync(path.join(root, logoPath))) {
    errors.push(`${addon.slug}: logoUrl must point to an existing file in this repo`);
  }

  if (manifest.logoUrl) {
    const manifestLogo = localPathFromRaw(manifest.logoUrl);
    if (!manifestLogo || !fs.existsSync(path.join(root, manifestLogo))) {
      errors.push(`${addon.slug}: manifest logoUrl is not hosted in this repo`);
    }
  }

  if (manifest.type === "PROVIDER_REPO") {
    if (!Array.isArray(manifest.providers) || manifest.providers.length === 0) {
      errors.push(`${addon.slug}: PROVIDER_REPO must declare at least one provider`);
      continue;
    }
    const providerUrls = manifest.providers.map((provider) => provider.url);
    if (addon.providerUrl !== providerUrls[0]) {
      errors.push(`${addon.slug}: repo providerUrl must match the first provider URL`);
    }
    for (const provider of manifest.providers) {
      if (provider.format !== "js" || provider.scriptFormat !== "zangetsu") {
        errors.push(`${addon.slug}/${provider.id}: unsupported provider script format`);
      }
      const providerPath = localPathFromRaw(provider.url);
      if (!providerPath || !fs.existsSync(path.join(root, providerPath))) {
        errors.push(`${addon.slug}/${provider.id}: provider script is missing or hosted elsewhere`);
      }
      const providerLogo = localPathFromRaw(provider.logo);
      if (!providerLogo || !fs.existsSync(path.join(root, providerLogo))) {
        errors.push(`${addon.slug}/${provider.id}: provider logo is missing or hosted elsewhere`);
      }
    }
  } else if (addon.providerUrl !== null) {
    errors.push(`${addon.slug}: non-provider addon must use providerUrl=null`);
  }
}

if (errors.length) {
  console.error("LuNa Provider validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}

console.log(`LuNa Provider validation passed: ${repo.addons.length} addons checked.`);
