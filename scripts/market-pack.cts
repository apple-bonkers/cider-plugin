import AdmZip from "adm-zip";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

(async () => {
  const { identifier } = (await import("../src/plugin.config")).default;

  if (!/^[a-z0-9.-]+$/.test(identifier)) {
    throw new Error(`Invalid identifier: ${identifier}`);
  }

  execSync("npm run build", { stdio: "inherit" });

  const publishDir = path.resolve(__dirname, "../publish");
  if (fs.existsSync(publishDir)) {
    fs.rmSync(publishDir, { recursive: true });
  }
  fs.mkdirSync(publishDir, { recursive: true });

  const distDir = path.resolve(__dirname, "../dist");
  const zip = new AdmZip();
  zip.addLocalFolder(distDir);
  zip.writeZip(path.resolve(publishDir, `${identifier}.zip`));
  console.log(`Packaged plugin to publish/${identifier}.zip`);
})();
