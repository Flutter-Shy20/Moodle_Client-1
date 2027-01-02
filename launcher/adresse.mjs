#!/usr/bin/env node
// Change les adresses de Moodle Client sans toucher au code (Linux, Windows, macOS).
//
//   node launcher/adresse.mjs                 pose les questions une par une
//   node launcher/adresse.mjs --aide          liste des options
//
// Le script n'écrit que dans backend/.env et frontend/.env (et dans le config.php de Moodle
// si on le demande avec --moodle-config). Aucune dépendance : Node.js 18 ou plus suffit.

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { discoverMoodle } from "./lan-discovery.mjs";

const LAUNCHER = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(LAUNCHER, "..");
const BACK_ENV = path.join(ROOT, "backend", ".env");
const FRONT_ENV = path.join(ROOT, "frontend", ".env");

const DEFAULT_API_PORT = "5000";
const DEFAULT_CLIENT = "http://localhost:5173";
const LOOPBACK = ["localhost", "127.0.0.1"];

const HELP = `Usage : node launcher/adresse.mjs [options]

Sans option, le script pose les questions une par une.

  --client <adresse>       Adresse où l'application s'ouvre dans le navigateur :
                             local            cet ordinateur seulement (http://localhost:5173)
                             auto             adresse de cet ordinateur sur le réseau local,
                                              recalculée à chaque démarrage du lanceur
                             192.168.1.20     adresse IP ou nom choisi (port 5173)
                             192.168.1.20:8080  avec un autre port
  --moodle <url>           Adresse du serveur Moodle, ex. http://192.168.1.10/moodle
  --decouvrir-moodle       Recherche Moodle sur le réseau local et configure son adresse
  --annoncer-moodle        Annonce cette instance Moodle aux clients du réseau (PC serveur)
  --moodle-config <fichier>  À lancer sur l'ordinateur qui héberge Moodle : écrit l'adresse
                           Moodle dans $CFG->wwwroot de ce config.php
  --voir                   Affiche les adresses actuelles
  --tester                 Vérifie que Moodle répond bien à l'adresse configurée
  --relancer               Arrête puis relance l'application (Linux)
  --aide                   Affiche cette aide`;

class UserError extends Error {}

// ─── Fichiers .env ───────────────────────────────────────────

const readFile = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");

const lineOf = (key) => new RegExp(`^[ \\t]*(?:export[ \\t]+)?${key}[ \\t]*=[^\\r\\n]*`, "gm");

/** Valeur active d'une variable (la dernière gagne, comme avec dotenv) */
const getVar = (text, key) => {
  const last = [...text.matchAll(lineOf(key))].at(-1);
  if (!last) return "";
  const raw = last[0].slice(last[0].indexOf("=") + 1).trim();
  const quoted = /^(["'])(.*?)\1/.exec(raw);
  return quoted ? quoted[2] : raw.replace(/\s+#.*$/, "");
};

/** Remplace la variable sur place, supprime ses doublons, l'ajoute à la fin si elle manque */
const setVar = (text, key, value) => {
  let done = false;
  const line = `${key}=${value}`;
  const next = text.replace(new RegExp(`${lineOf(key).source}(\\r?\\n|$)`, "gm"), (_all, eol) => {
    if (done) return "";
    done = true;
    return line + eol;
  });
  if (done) return next;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return next + (next && !next.endsWith("\n") ? eol : "") + line + eol;
};

/** Crée les .env absents, avec des secrets propres à cette machine */
const loadEnvFiles = () => {
  let back = readFile(BACK_ENV);
  let created = false;
  if (!back) {
    created = true;
    back = readFile(`${BACK_ENV}.example`);
    if (!back) throw new UserError("backend/.env.example introuvable : lance le script depuis le projet complet.");
    back = setVar(back, "JWT_SECRET", crypto.randomBytes(48).toString("hex"));
    back = setVar(back, "ENCRYPTION_KEYS", `v1:${crypto.randomBytes(32).toString("base64")}`);
    back = setVar(back, "ACTIVE_KEY_ID", "v1");
  }
  return { back, front: readFile(FRONT_ENV) || readFile(`${FRONT_ENV}.example`), created };
};

const save = (file, text) => {
  if (readFile(file) === text) return;
  // 0600 à la création : backend/.env contient les clés de chiffrement
  fs.writeFileSync(file, text, { mode: 0o600 });
};

// ─── Adresses ────────────────────────────────────────────────

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vbox|tun|tap|tailscale|zt|wg)|vethernet|virtualbox|vmware|wsl/i;

/** Adresses IPv4 de cet ordinateur, la plus probable pour le réseau local en premier */
const networkAddresses = () => {
  const score = (a) => (VIRTUAL.test(a.name) ? 2 : 0) + (isPrivate(a.ip) ? 0 : 1);
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, nets]) => (nets ?? []).map((n) => ({ name, ip: n.address, v4: n.family === "IPv4", internal: n.internal })))
    .filter((a) => a.v4 && !a.internal && !a.ip.startsWith("169.254."))
    .sort((a, b) => score(a) - score(b));
};

const checkHost = (host) => {
  const ipLike = /^[\d.]+$/.test(host);
  const validIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) && host.split(".").every((n) => Number(n) <= 255);
  if (ipLike ? !validIp : !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host)) {
    throw new UserError(`Adresse invalide : "${host}". Exemples : 192.168.1.20 ou pc-prof.local`);
  }
  if (host === "0.0.0.0") throw new UserError("0.0.0.0 n'est pas une adresse à ouvrir. Utilise « auto » ou l'IP de cet ordinateur.");
};

/** "192.168.1.20", "pc-prof.local:8080", "http://…" → origine complète */
const parseClient = (input, currentPort, apiPort) => {
  if (/^https:/i.test(input)) throw new UserError("L'application est servie en http. Écris l'adresse sans https.");
  const m = /^(?:http:\/\/)?([^/:\s]+)(?::(\d+))?\/?$/i.exec(input);
  if (!m) throw new UserError(`Adresse du client invalide : "${input}". Exemple : 192.168.1.20 ou 192.168.1.20:8080`);
  const host = m[1].toLowerCase();
  const port = Number(m[2] ?? currentPort);
  checkHost(host);
  if (port < 1 || port > 65535) throw new UserError(`Port invalide : ${port}`);
  if (String(port) === apiPort) throw new UserError(`Le port ${port} est déjà celui de l'API. Choisis-en un autre.`);
  return `http://${host}:${port}`;
};

const parseMoodle = (input) => {
  let url;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(input) ? input : `http://${input}`);
  } catch {
    throw new UserError(`Adresse Moodle invalide : "${input}". Exemple : http://192.168.1.10/moodle`);
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new UserError("L'adresse Moodle doit ressembler à http://192.168.1.10/moodle, sans identifiant ni paramètre.");
  }
  // On accepte l'adresse copiée depuis la page de connexion de Moodle
  const pathname = url.pathname.replace(/\/(login\/)?(index\.php)?$/, "").replace(/\/+$/, "");
  if (/['"\\$`]/.test(pathname)) throw new UserError("Caractère interdit dans l'adresse Moodle.");
  return url.origin + pathname;
};

const hostOf = (address) => new URL(address).hostname;
const portOf = (address) => new URL(address).port || "80";

/** Un profil = une base à côté de master.db. Les bases sont chiffrées : on regarde seulement les noms */
const hasProfiles = (back) => {
  const dir = path.resolve(ROOT, "backend", getVar(back, "DATABASE_DIR") || "./data");
  return fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith(".db") && f !== "master.db");
};

/** Lecture de l'état actuel */
const current = ({ back, front }) => ({
  client: getVar(front, "CLIENT_ADDRESS") || DEFAULT_CLIENT,
  auto: getVar(front, "CLIENT_ADDRESS_AUTO") === "true",
  moodle: getVar(back, "MOODLE_URL"),
  apiPort: getVar(back, "CLIENT_PORT") || DEFAULT_API_PORT,
});

/** Origines CORS : la nouvelle adresse + localhost ; l'ancienne adresse n'est plus autorisée */
const corsFor = (raw, previous, next) => {
  const kept = raw.split(",").map((o) => o.trim()).filter((o) => {
    if (!o || o === previous) return false;
    try {
      return !LOOPBACK.includes(new URL(o).hostname);
    } catch {
      return false; // "*" ou valeur illisible
    }
  });
  const port = portOf(next);
  // new URL().origin retire le port 80, comme le navigateur
  const own = [next, ...LOOPBACK.map((h) => `http://${h}:${port}`)].map((o) => new URL(o).origin);
  return [...new Set([...own, ...kept])].join(",");
};

const applyClient = (files, choice) => {
  const before = current(files);
  const port = portOf(before.client);
  let address;
  if (choice === "auto") {
    const [best] = networkAddresses();
    address = `http://${best?.ip ?? "localhost"}:${port}`;
    if (!best) console.warn("⚠ Aucun réseau détecté : l'application restera sur cet ordinateur jusqu'au prochain démarrage.");
  } else {
    address = choice === "local" ? `http://localhost:${port}` : parseClient(choice, port, before.apiPort);
  }

  files.front = setVar(files.front, "CLIENT_ADDRESS", address);
  files.front = setVar(files.front, "CLIENT_ADDRESS_AUTO", String(choice === "auto"));
  files.front = setVar(files.front, "API_TARGET", `http://127.0.0.1:${before.apiPort}`);
  files.back = setVar(files.back, "CORS_ORIGIN", corsFor(getVar(files.back, "CORS_ORIGIN"), new URL(before.client).origin, address));

  // Une adresse d'API fixe empêcherait les autres ordinateurs de joindre l'API
  const fixedApi = getVar(files.front, "VITE_API_URL");
  if (fixedApi) {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(fixedApi)) files.front = setVar(files.front, "VITE_API_URL", "");
    else console.warn(`⚠ VITE_API_URL=${fixedApi} est gardé : l'application appellera cette API-là.`);
  }

  const host = hostOf(address);
  const mine = networkAddresses().map((a) => a.ip);
  if (/^[\d.]+$/.test(host) && !LOOPBACK.includes(host) && !mine.includes(host)) {
    console.warn(`⚠ ${host} n'est pas une adresse de cet ordinateur (ici : ${mine.join(", ") || "aucun réseau"}).`);
    console.warn("  Pour indiquer l'ordinateur qui héberge Moodle, utilise --moodle.");
  }
};

// ─── config.php de Moodle ────────────────────────────────────

const updateMoodleConfig = (file, moodleUrl) => {
  if (LOOPBACK.includes(hostOf(moodleUrl))) {
    console.warn("⚠ Avec localhost, Moodle ne répondra qu'à cet ordinateur.");
  }
  if (!fs.existsSync(file)) throw new UserError(`Fichier introuvable : ${file}`);
  const text = readFile(file);
  const pattern = /^([ \t]*\$CFG->wwwroot[ \t]*=[ \t]*)(['"])(.*?)\2([ \t]*;)/m;
  const found = pattern.exec(text);
  if (!found) throw new UserError(`Ligne $CFG->wwwroot introuvable dans ${file}. Est-ce bien le config.php de Moodle ?`);
  if (found[3] === moodleUrl) return console.log(`wwwroot déjà à jour : ${moodleUrl}`);
  try {
    fs.writeFileSync(file, text.replace(pattern, (_all, start, _q, _old, end) => `${start}'${moodleUrl}'${end}`));
  } catch (err) {
    if (err.code === "EACCES" || err.code === "EPERM") throw new UserError(`Pas le droit d'écrire dans ${file} : relance cette commande avec sudo.`);
    throw err;
  }
  console.log(`wwwroot : ${found[3]} → ${moodleUrl}`);
};

// ─── Test de Moodle ──────────────────────────────────────────

const testMoodle = async (moodleUrl) => {
  const fail = (msg) => {
    console.log(`✗ Moodle : ${msg}`);
    return false;
  };
  let res, text;
  try {
    // Le même contrôle que l'application mobile Moodle : aucun identifiant n'est envoyé
    res = await fetch(`${moodleUrl}/login/token.php?appsitecheck=1`, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    text = await res.text();
  } catch (err) {
    return fail(`${moodleUrl} ne répond pas (${err.cause?.code ?? err.name}). Vérifie l'adresse, le réseau et le pare-feu de l'ordinateur qui l'héberge.`);
  }
  if (res.status >= 300 && res.status < 400) return fail(`redirige vers ${res.headers.get("location")}. Utilise cette adresse-là.`);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(`pas de Moodle à ${moodleUrl} (HTTP ${res.status}). Il manque peut-être /moodle à la fin.`);
  }
  if (body.appsitecheck === "ok") {
    console.log(`✓ Moodle répond à ${moodleUrl}`);
    return true;
  }
  if (body.errorcode === "requirecorrectaccess") {
    return fail(`il répond, mais son $CFG->wwwroot contient une autre adresse. Sur l'ordinateur qui l'héberge :
    sudo node launcher/adresse.mjs --moodle ${moodleUrl} --moodle-config /chemin/vers/moodle/config.php`);
  }
  if (body.errorcode === "enablewsdescription") return fail("il répond, mais les services web ne sont pas activés (voir README).");
  return fail(body.error ?? "réponse inattendue");
};

// ─── Affichage et questions ──────────────────────────────────

const show = (state) => {
  console.log(`Application : ${state.client}${state.auto ? "  (automatique)" : ""}`);
  console.log(`Moodle      : ${state.moodle || "(non défini)"}`);
};

const ask = async (state) => {
  if (!process.stdin.isTTY) throw new UserError("Pas de terminal pour poser les questions : utilise --client et --moodle (voir --aide).");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    show(state);
    const ips = networkAddresses().map((a) => `${a.ip} (${a.name})`).join(", ");
    console.log(`Cet ordinateur sur le réseau : ${ips || "aucun réseau"}\n`);
    let moodle;
    const discovered = await discoverMoodle();
    if (discovered.length === 1) {
      console.log(`Moodle détecté sur le réseau : ${discovered[0]}`);
      const useIt = (await rl.question("Utiliser cette adresse ? [O/n] : ")).trim().toLowerCase();
      if (!["n", "non"].includes(useIt)) moodle = discovered[0];
    } else if (discovered.length > 1) {
      console.log("Plusieurs serveurs Moodle ont été détectés :");
      discovered.forEach((url, index) => console.log(`  ${index + 1}) ${url}`));
      const choice = (await rl.question("Numéro du serveur (ou Entrée pour saisir l'adresse) : ")).trim();
      const selected = Number(choice);
      if (Number.isInteger(selected) && selected >= 1 && selected <= discovered.length) {
        moodle = discovered[selected - 1];
      }
    } else {
      console.log("Aucun Moodle annoncé. Vérifie que le PC serveur a activé l'annonce réseau.");
    }
    if (!moodle) {
      console.log("Entrée = garder la valeur actuelle.");
      moodle = (await rl.question("Adresse de Moodle (ex. http://192.168.1.10/moodle) : ")).trim() || undefined;
    }
    const client = (await rl.question("Adresse de l'application (local, auto, ou une IP) : ")).trim();
    return { moodle, client: client || undefined };
  } finally {
    rl.close();
  }
};

const restart = () => {
  if (process.platform !== "linux") throw new UserError("--relancer ne marche que sous Linux. Arrête puis relance les deux « npm run dev ».");
  for (const script of ["stop-moodle-client.sh", "start-moodle-client.sh"]) {
    const { status } = spawnSync("bash", [path.join(LAUNCHER, script)], { stdio: "inherit" });
    if (status) throw new UserError(`${script} a échoué.`);
  }
};

// ─── Programme ───────────────────────────────────────────────

const main = async () => {
  let opts;
  try {
    opts = parseArgs({
      options: {
        client: { type: "string" },
        moodle: { type: "string" },
        "moodle-config": { type: "string" },
        "decouvrir-moodle": { type: "boolean" },
        "annoncer-moodle": { type: "boolean" },
        voir: { type: "boolean" },
        tester: { type: "boolean" },
        relancer: { type: "boolean" },
        preparer: { type: "boolean" }, // appelé par start-moodle-client.sh
        aide: { type: "boolean", short: "h" },
      },
    }).values;
  } catch (err) {
    throw new UserError(`${err.message}\n\n${HELP}`);
  }
  if (opts.aide) return console.log(HELP);

  const files = loadEnvFiles();
  const before = current(files);

  if (opts["decouvrir-moodle"]) {
    const discovered = await discoverMoodle();
    if (discovered.length === 0) {
      throw new UserError("Aucun Moodle détecté. Active LAN_DISCOVERY_ADVERTISE sur le PC serveur et autorise UDP 43291 sur le réseau local.");
    }
    if (discovered.length > 1) {
      throw new UserError(`Plusieurs Moodle détectés : ${discovered.join(", ")}. Relance le script sans option pour en choisir un.`);
    }
    if (!process.stdin.isTTY) {
      throw new UserError(`Moodle détecté à ${discovered[0]}. Relance depuis un terminal pour confirmer, ou configure explicitement --moodle.`);
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const confirmation = (await rl.question(`Moodle détecté : ${discovered[0]}\nUtiliser cette adresse ? [o/N] : `)).trim().toLowerCase();
    rl.close();
    if (!["o", "oui", "y", "yes"].includes(confirmation)) {
      throw new UserError("Adresse non appliquée. Configure --moodle avec l'adresse vérifiée.");
    }
    opts.moodle = discovered[0];
  }

  if (opts["moodle-config"]) {
    const target = opts.moodle ? parseMoodle(opts.moodle) : before.moodle;
    if (!target) throw new UserError("Ajoute l'adresse : --moodle http://…");
    // Lancé avec sudo : ne touche pas aux .env, qui deviendraient la propriété de root
    updateMoodleConfig(opts["moodle-config"], target);
    if (opts.tester) {
      await new Promise((resolve) => setTimeout(resolve, 3000)); // PHP garde l'ancien fichier en cache 2 s
      process.exitCode = (await testMoodle(target)) ? 0 : 1;
    }
    return;
  }

  if (opts.voir) show(before);
  else if (opts.preparer) {
    if (before.auto) applyClient(files, "auto");
    save(BACK_ENV, files.back);
    save(FRONT_ENV, files.front);
    return;
  } else {
    let { client, moodle } = opts;
    const interactive = Object.keys(opts).length === 0;
    if (interactive) ({ client, moodle } = await ask(before));
    if (moodle !== undefined) files.back = setVar(files.back, "MOODLE_URL", parseMoodle(moodle));
    if (client !== undefined) applyClient(files, client.toLowerCase());
    if (opts["annoncer-moodle"]) {
      const target = parseMoodle(moodle ?? before.moodle);
      const targetHost = hostOf(target).replace(/^\[|\]$/g, "").toLowerCase();
      if (LOOPBACK.includes(targetHost) || targetHost === "::1" || targetHost.startsWith("127.") || targetHost.endsWith(".localhost")) {
        throw new UserError("Moodle doit avoir une adresse accessible depuis les autres ordinateurs, pas localhost.");
      }
      files.back = setVar(files.back, "LAN_DISCOVERY_ADVERTISE", "true");
    }
    if (moodle !== undefined || client !== undefined || opts["annoncer-moodle"]) {
      save(BACK_ENV, files.back);
      save(FRONT_ENV, files.front);
      if (files.created) console.log("backend/.env créé, avec des clés propres à cet ordinateur.");
      const after = current(files);
      show(after);
      if (opts["annoncer-moodle"]) {
        console.log("Annonce Moodle activée sur UDP 43291. Redémarre le backend et autorise ce port sur le pare-feu local.");
      }
      if (!LOOPBACK.includes(hostOf(after.client))) {
        console.log(`Les autres ordinateurs du réseau ouvrent ${after.client}`);
        console.log("⚠ Ils verront la liste des profils de cet ordinateur (noms, dernière connexion).");
        if (process.platform !== "linux") console.log("Lance le frontend avec « npm run reseau », pas « npm run dev ».");
      }
      if (hasProfiles(files.back) && after.moodle !== before.moodle) {
        console.log("Garde le même Moodle : pour un autre serveur, il faut recréer les profils.");
      }
      if (!opts.relancer) console.log("Redémarre l'application pour appliquer le changement.");
      if (interactive) opts.tester = true;
    }
  }
  if (opts.tester && !(await testMoodle(current(files).moodle))) process.exitCode = 1;
  if (opts.relancer) restart();
};

main().catch((err) => {
  console.error(err instanceof UserError ? `Erreur : ${err.message}` : err);
  process.exitCode = 1;
});
