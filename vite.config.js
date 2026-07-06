import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inputsFile = path.resolve(__dirname, "public/retirement_inputs.json");

// Dev-only API so the app can save your numbers back to
// public/retirement_inputs.json. Only runs with `npm run dev` —
// a production build (npm run build) is static and can't write files.
function saveInputsPlugin() {
  return {
    name: "save-inputs-api",
    configureServer(server) {
      server.middlewares.use("/api/save-inputs", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Method not allowed");
          return;
        }
        let body = "";
        req.on("data", (chunk) => { body += chunk; });
        req.on("end", () => {
          try {
            const data = JSON.parse(body);
            fs.writeFileSync(inputsFile, JSON.stringify(data, null, 2) + "\n", "utf-8");
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), saveInputsPlugin()],
});
