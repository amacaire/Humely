#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AGENT_VERSION, runOnce } from './agent.mjs';
import { collectorFor } from './collector.mjs';
import { configPath, embeddedDeploymentSummary, install, loadConfig, requestCollection, status, tick, uninstall, update } from './commands.mjs';
import { installerArgs, readEmbeddedDeployment } from './installer.mjs';
import { isElevated, relaunchElevated } from './windows.mjs';
import { diagnose } from './diagnose.mjs';
import { AgentError, codeOf, describe, EXIT } from './errors.mjs';
import { clientFor, enroll, rotate } from './identity.mjs';
import { createLogger } from './logger.mjs';
import { machineIdentity } from './machine.mjs';
import { dataFiles, windowsLayout } from './paths.mjs';
import { configureTrust } from './tls.mjs';

const USAGE = `Humely Sentinel — agent Active Directory ${AGENT_VERSION}
Lecture seule de l'annuaire, envoi HTTPS sortant uniquement. Aucune commande ne peut être reçue de Humely.

Installation et exploitation (console administrateur, ou SYSTEM via GPO / Intune / ConfigMgr / PDQ) :
  install [--deployment <humely-deployment.json>] [--wait <s>] [--reenroll] [--no-prompt]
                     Installe ou répare l'agent, crée la tâche planifiée, enrôle la machine et attend la confirmation de Humely.
                     Configuration : celle intégrée à l'installateur HumelySentinelSetup.exe, ou humely-deployment.json à côté ;
                     sinon le jeton est demandé en saisie masquée (ou lu dans HUMELY_ENROLLMENT_TOKEN).
  /quiet             Installateur HumelySentinelSetup.exe : installation silencieuse (GPO, Intune, ConfigMgr, PDQ). Sans argument : installation
                     guidée, avec demande d'élévation.
  info               Installateur : organisation, connexion, adresse de Humely, validité et compte d'exécution intégrés (jamais le jeton).
  status [--json]    État : installation, identité, dernière collecte, tâche planifiée.
  diagnose [--output <fichier.json>]
                     Contrôles (installation, réseau, DNS, certificat, horloge, identité, annuaire) sans aucune donnée secrète.
  collect            Demande une collecte immédiate à la tâche planifiée et attend son résultat.
  update --package <dossier>
                     Installe une version plus récente, uniquement si elle est signée par Humely (pas de retour arrière).
  uninstall [--keep-data]
                     Révoque l'identité de l'agent dans Humely, supprime la tâche, les données et le programme.
  version            Affiche la version.

Commandes exécutées par la tâche planifiée, sous l'identité de l'agent :
  tick               Enrôlement en attente, signe de vie, rotation de clé et collecte quand elle est due.
  run                Collecte immédiate.
  heartbeat          Vérifie que Humely accepte cet agent.
  enroll             Enrôle avec le jeton de HUMELY_ENROLLMENT_TOKEN (ou saisi), sans installer.
  rotate-key         Remplace la clé de l'agent.
Option commune : --config <config.json> (par défaut C:\\ProgramData\\HumelySentinel\\config.json).
Codes de sortie : 0 succès ; voir la documentation pour les autres (10-16 enrôlement, 20-24 réseau, 30-32 annuaire, 40-41 identité, 50 mise à jour, 60-61 tâche).`;

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const args = { command: command ?? 'help' };
  const flags = { '--json': 'json', '--reenroll': 'reenroll', '--keep-data': 'keepData', '--no-prompt': 'noPrompt', '--pause': 'pause' };
  const values = { '--config': 'config', '--deployment': 'deployment', '--wait': 'wait', '--output': 'output', '--package': 'package', '--api-url': 'apiUrl' };
  for (let i = 0; i < rest.length; i += 1) {
    if (flags[rest[i]]) args[flags[rest[i]]] = true;
    else if (values[rest[i]] && rest[i + 1] !== undefined) args[values[rest[i]]] = rest[(i += 1)];
    else throw new AgentError('USAGE', `unknown argument ${rest[i]}`);
  }
  if (args.noPrompt) args.interactive = false;
  return args;
}

function loggerFor(configFile, quiet = false) {
  if (!configFile) return createLogger({ quiet });
  return createLogger({ dir: dataFiles(configFile).logsDir, quiet });
}

function print(result, json) {
  if (json) return console.log(JSON.stringify(result, null, 2));
  return undefined;
}

function printStatus(report) {
  const line = (label, value) => console.log(`${label.padEnd(26)} ${value ?? '—'}`);
  line('Version', `${report.version}${report.installedVersion && report.installedVersion !== report.version ? ` (installée : ${report.installedVersion})` : ''}`);
  line('Configuration', report.configured ? 'présente' : 'absente');
  if (report.task) line('Tâche planifiée', report.task.present ? `${report.task.state}, compte ${report.task.userId}, dernier résultat ${report.task.lastTaskResult}` : 'absente');
  line('Identité', report.enrolled ? `enrôlé (${report.agentId ?? 'id inconnu'})` : report.pendingEnrollment ? 'enrôlement en attente' : 'non enrôlé');
  line('Dernier signe de vie', report.lastHeartbeatAt ? `${report.lastHeartbeatAt} (${report.lastHeartbeatOk ? 'accepté' : report.lastHeartbeatError})` : null);
  line('Dernière collecte réussie', report.lastSuccessAt);
  if (report.lastErrorCode) line('Dernière erreur', `${report.lastErrorCode} — ${describe(report.lastErrorCode).message}`);
  if (report.lastTickError?.code) line('Dernier arrêt de la tâche', `${report.lastTickError.at} : ${report.lastTickError.code} — ${describe(report.lastTickError.code).message}`);
  line('Journaux', report.logsDir);
  console.log(report.code === 'OK' ? '\nÉtat : OK' : `\nÉtat : ${report.code} — ${describe(report.code).message}`);
}

/** Keeps the console window of a double-clicked installer open until the person has read the outcome. */
async function pauseIfAsked(args) {
  if (!args.pause || !process.stdin.isTTY) return;
  console.log('\nAppuyez sur Entrée pour fermer cette fenêtre.');
  await new Promise((done) => {
    process.stdin.resume();
    process.stdin.once('data', () => {
      process.stdin.pause();
      done();
    });
  });
}

/** A double-click on the single-file installer: no argument, a deployment inside. Elevated already: install here; otherwise ask Windows (UAC). */
async function installerDoubleClick() {
  if (process.platform !== 'win32') throw new AgentError('UNSUPPORTED_PLATFORM');
  if (await isElevated()) return main(['install', '--pause']);
  const summary = embeddedDeploymentSummary();
  console.log(`Humely Sentinel ${AGENT_VERSION} : installation de l'agent Active Directory pour ${summary.organization ?? 'votre organisation'} (${summary.connection ?? 'connexion Active Directory'}).`);
  console.log('Windows va demander l’autorisation d’un administrateur ; l’installation se poursuit dans une nouvelle fenêtre.');
  if (!(await relaunchElevated({ exe: process.execPath, dir: dirname(process.execPath) }))) {
    await pauseIfAsked({ pause: true });
    throw new AgentError('ELEVATION_REFUSED');
  }
  return EXIT.OK;
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.length === 0 && readEmbeddedDeployment()) return installerDoubleClick();
  const silent = installerArgs(argv);
  const args = parseArgs(silent ?? argv);
  const configFile = configPath({ arg: args.config });
  switch (args.command) {
    case 'version':
    case '--version':
      console.log(AGENT_VERSION);
      return EXIT.OK;
    case 'help':
    case '--help':
    case '/?':
      console.log(USAGE);
      return EXIT.OK;
    case 'install': {
      configureTrust(null);
      const log = loggerFor(windowsLayout().configFile);
      try {
        if (args.pause) console.log(`Humely Sentinel ${AGENT_VERSION} : installation de l'agent Active Directory. Elle peut prendre jusqu'à 3 minutes (confirmation par Humely).\n`);
        const result = await install({ args, log });
        log.info('install_done', result);
        console.log(result.alreadyInstalled
          ? `L'agent est déjà installé, à jour et en contact avec Humely${result.agentId ? ` (agent ${result.agentId})` : ''} : rien à faire.`
          : result.pending ? 'Installation terminée ; l’enrôlement sera confirmé par la tâche planifiée.' : `Installation terminée et confirmée par Humely${result.agentId ? ` (agent ${result.agentId})` : ''}. La machine apparaît dans Sentinel > Connexions.`);
        await pauseIfAsked(args);
        return result.exitCode;
      } catch (error) {
        const code = codeOf(error);
        console.error(`ERREUR [${code}] ${describe(code).message}${error instanceof AgentError && error.detail ? ` (${error.detail})` : ''}`);
        await pauseIfAsked(args);
        return describe(code).exitCode;
      }
    }
    case 'info': {
      const summary = embeddedDeploymentSummary();
      if (!summary) {
        console.log(`Agent ${AGENT_VERSION}, sans configuration de déploiement intégrée (ce n'est pas un installateur HumelySentinelSetup.exe).`);
        return EXIT.OK;
      }
      if (args.json) return print(summary, true) ?? EXIT.OK;
      const line = (label, value) => console.log(`${label.padEnd(22)} ${value ?? '—'}`);
      line('Version', AGENT_VERSION);
      line('Organisation', summary.organization);
      line('Connexion', summary.connection);
      line('Adresse de Humely', summary.apiUrl);
      line('Jeton valable jusqu’au', summary.expiresAt);
      line('Machines au plus', summary.maxMachines);
      line('Compte d’exécution', summary.runAs.mode === 'gMSA' ? summary.runAs.account : 'NETWORK SERVICE (compte ordinateur)');
      return EXIT.OK;
    }
    case 'uninstall': {
      const result = await uninstall({ args, log: createLogger() });
      console.log(`Agent désinstallé${result.deregistered ? ' et révoqué dans Humely' : ' (révocation dans Humely non confirmée : révoquez-le depuis la page Connexions)'}.`);
      return result.exitCode;
    }
    case 'update': {
      const result = await update({ args, log: createLogger() });
      console.log(`Mise à jour installée : ${result.from} → ${result.to}.`);
      return result.exitCode;
    }
    case 'collect': {
      const result = await requestCollection({ log: createLogger() });
      console.log(`Collecte terminée${result.lastRun ? ` : ${result.lastRun.users} comptes, ${result.lastRun.groups} groupes` : ''}.`);
      return result.exitCode;
    }
    case 'status': {
      const report = await status({ configFile });
      if (args.json) print(report, true);
      else printStatus(report);
      return report.exitCode;
    }
    case 'diagnose': {
      const config = (() => { try { return loadConfig(configFile); } catch { return null; } })();
      configureTrust(config);
      const report = await diagnose({ configFile });
      if (args.output) writeFileSync(args.output, `${JSON.stringify(report, null, 2)}\n`);
      if (args.json) print(report, true);
      else {
        for (const item of report.checks) console.log(`[${item.status.toUpperCase().padEnd(4)}] ${item.id.padEnd(20)} ${item.message}`);
        console.log(`\nRésultat : ${report.summary}${args.output ? ` — rapport écrit dans ${args.output}` : ''}`);
      }
      return report.summary === 'FAIL' ? EXIT.FAILURE : EXIT.OK;
    }
    case 'tick': {
      const config = loadConfig(configFile);
      configureTrust(config);
      const log = loggerFor(configFile, true);
      const result = await tick({ configFile, log });
      return result.exitCode;
    }
    case 'run': {
      const config = loadConfig(configFile);
      configureTrust(config);
      const log = loggerFor(configFile);
      const { client } = await clientFor(config);
      await runOnce({ client, collect: collectorFor(config), log: (message) => log.info('collection', { message }) });
      return EXIT.OK;
    }
    case 'heartbeat': {
      const config = loadConfig(configFile);
      configureTrust(config);
      const { client, agentId } = await clientFor(config);
      await client.heartbeat({ agentVersion: AGENT_VERSION });
      console.log(`Agent ${agentId} accepté par Humely.`);
      return EXIT.OK;
    }
    case 'enroll': {
      const config = loadConfig(configFile);
      configureTrust(config);
      // Through the environment (or typed, hidden), never an argument: a command line is visible to every process on the machine and often logged.
      const token = process.env.HUMELY_ENROLLMENT_TOKEN;
      if (!token) throw new AgentError('NO_TOKEN', 'set HUMELY_ENROLLMENT_TOKEN');
      const { agentId, protection } = await enroll({ config, token, version: AGENT_VERSION, machine: await machineIdentity() });
      loggerFor(configFile).info('enrolled', { agentId, protection });
      return EXIT.OK;
    }
    case 'rotate-key': {
      const config = loadConfig(configFile);
      configureTrust(config);
      const { client, agentId } = await clientFor(config);
      await rotate({ config, client, agentId });
      loggerFor(configFile).info('key_rotated', { agentId });
      return EXIT.OK;
    }
    default:
      throw new AgentError('USAGE', `unknown command ${args.command}`);
  }
}

const invokedDirectly = (() => {
  try {
    return process.getBuiltinModule?.('node:sea')?.isSea?.() || import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('cli.mjs');
  } catch {
    return true;
  }
})();

/** Ends the process once the console has its last line: a forgotten handle must never keep a scheduled run alive (the task ignores new runs meanwhile). */
function finish(code) {
  process.exitCode = code;
  process.stdout.write('', () => process.stderr.write('', () => process.exit(code)));
}

if (invokedDirectly) {
  main().then(
    (code) => finish(code ?? 0),
    (error) => {
      // The code and its sentence; the detail only if it is ours. Never the error object, which could carry a request and its headers.
      const code = codeOf(error);
      const { message, exitCode } = describe(code);
      console.error(`ERREUR [${code}] ${message}${error instanceof AgentError && error.detail ? ` (${error.detail})` : ''}`);
      if (code === 'UNKNOWN' && process.env.HUMELY_SENTINEL_DEBUG === '1') console.error(error?.stack);
      finish(exitCode);
    },
  );
}
