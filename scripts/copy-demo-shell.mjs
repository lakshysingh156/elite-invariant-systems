import { copyFileSync, existsSync } from "node:fs";

const shell = "dist/client/_shell.html";
if (!existsSync(shell)) {
  throw new Error("Demo build did not emit dist/client/_shell.html");
}
copyFileSync(shell, "dist/client/index.html");
console.log("Copied SPA shell to dist/client/index.html");
