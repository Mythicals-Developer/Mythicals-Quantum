#!/usr/bin/env node
"use strict";
const { spawn } = require("child_process");
const path = require("path");
let electron;
try { electron = require("electron"); }
catch { console.error("Electron not found. Run `npm install` first."); process.exit(1); }
const appDir = path.join(__dirname, "..");
const child = spawn(electron, [appDir, ...process.argv.slice(2)], { stdio: "inherit", windowsHide: false });
child.on("close", (code) => process.exit(code ?? 0));
