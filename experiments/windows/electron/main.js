/* global process, Response, URL */
/**
 * Electron shell around the built game (issue #191). The game is served from the program
 * itself under its own scheme, without a web server; `file://` would not load ES modules.
 */
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { app, BrowserWindow, Menu, protocol, session } from "electron";

const GAME_FOLDER = join(import.meta.dirname, "dist");
const MEDIA_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

protocol.registerSchemesAsPrivileged([
  { scheme: "game", privileges: { standard: true, secure: true } },
]);

async function serveGameFile(request) {
  const { pathname } = new URL(request.url);
  const file = normalize(join(GAME_FOLDER, pathname === "/" ? "index.html" : pathname));
  if (!file.startsWith(GAME_FOLDER + sep)) {
    return new Response(null, { status: 403 });
  }
  try {
    const type = MEDIA_TYPES[extname(file)] ?? "application/octet-stream";
    return new Response(await readFile(file), { headers: { "content-type": type } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function openWindow() {
  protocol.handle("game", serveGameFile);
  Menu.setApplicationMenu(null);
  // Without languages Chromium does not download a dictionary from Google (ADR 0019);
  // switching the spell checker off is not enough.
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setSpellCheckerEnabled(false);
  const window = new BrowserWindow({
    width: 1280,
    height: 900,
    title: "Tennis Manager (Electron)",
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      additionalArguments: [`--started-at=${process.getCreationTime()}`],
      spellcheck: false,
    },
  });
  return window.loadURL("game://tennis-manager/");
}

app.on("window-all-closed", () => app.quit());
// No top-level `await`: Electron is only ready after this module has been evaluated.
app.whenReady().then(openWindow);
