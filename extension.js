// extension.js: Claude settings.json profile switcher
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const os = require('os');

const TARGET = path.join(os.homedir(), '.claude', 'settings.json');

// ---------- helpers ----------

const expand = p => p.replace(/^~(?=$|[\/\\])/, os.homedir());
const cfg = () => vscode.workspace.getConfiguration('claudeSwitcher');
const field = () => cfg().get('field') || '_profile';
const profilesDir = () => expand(cfg().get('profilesDir') || '~/.claude-profiles');

// undefined = file missing, null = unreadable/invalid JSON
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return e.code === 'ENOENT' ? undefined : null; }
}

// Write to a temp file, then rename it into place, so Claude never reads a half-written file
function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// ---------- profiles ----------

// Every *.json file in profilesDir is a profile.
// Name = its tag field, or the file name without .json
function profiles() {
  const dir = profilesDir();
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return []; }                                    // the folder doesn't exist yet

  const f = field();
  const list = entries
    .filter(d => (d.isFile() || d.isSymbolicLink()) && /\.json$/i.test(d.name))
    .map(d => path.join(dir, d.name))
    .filter(file => path.resolve(file) !== path.resolve(TARGET)) // never list the live file itself
    .sort((a, b) => a.localeCompare(b))
    .map(file => {
      const json = readJson(file);
      const tag = json && typeof json[f] === 'string' ? json[f] : undefined;
      return { file, json, name: tag ?? path.parse(file).name };
    });

  const counts = {};
  list.forEach(p => counts[p.name] = (counts[p.name] || 0) + 1);
  list.forEach(p => p.duplicate = counts[p.name] > 1);
  return list;
}

// Work out the active profile from the tag in ~/.claude/settings.json
function current() {
  const s = readJson(TARGET);
  if (s === undefined) return { label: 'none' };
  if (s === null)      return { label: 'invalid', warn: true };

  const name = s[field()];
  if (typeof name !== 'string') return { label: 'untagged', warn: true, settings: s };

  const matches = profiles().filter(p => p.name === name);
  if (matches.length !== 1) {
    return {
      label: `${name} (${matches.length ? 'ambiguous' : 'not in list'})`,
      warn: true,
      settings: s,
    };
  }
  return { label: name, profile: matches[0], settings: s };
}

// ---------- switching ----------

async function switchTo(target) {
  if (!target.json) {
    vscode.window.showErrorMessage(`Claude switcher: cannot read ${target.file}`);
    return;
  }

  try {
    const cur = current();

    if (cur.profile && cfg().get('saveBackOnSwitch')) {
      // Keep Claude's edits (permissions etc.) in the profile being left
      writeJson(cur.profile.file, cur.settings);
    } else if (!cur.profile && fs.existsSync(TARGET)) {
      // Unknown state (untagged / invalid / not in list): back it up
      fs.copyFileSync(TARGET, `${TARGET}.bak-${Date.now()}`);
    }

    // Put the tag first and drop any stale tag; it always matches the resolved name
    const f = field();
    const { [f]: _, ...rest } = target.json;
    writeJson(TARGET, { [f]: target.name, ...rest });
  } catch (e) {
    vscode.window.showErrorMessage(`Claude switcher: switch failed: ${e.message}`);
    return;
  }

  await vscode.commands.executeCommand('workbench.action.reloadWindow');
}

// ---------- activation ----------

function activate(ctx) {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  item.command = 'claudeSwitcher.pick';

  const refresh = () => {
    const cur = current();
    item.text = `$(settings-gear) Claude: ${cur.label}`;
    item.tooltip = `Switch ${TARGET}\nProfiles: ${profilesDir()}`;
    item.backgroundColor = cur.warn
      ? new vscode.ThemeColor('statusBarItem.warningBackground')
      : undefined;
    item.show();
  };

  const watch = (dir, glob) => {
    const w = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(dir), glob));
    w.onDidChange(refresh);
    w.onDidCreate(refresh);
    w.onDidDelete(refresh);
    return w;
  };

  // Live settings.json (changed by Claude or by another window)
  const targetWatcher = watch(path.dirname(TARGET), 'settings.json');

  // Profiles folder (re-created if the profilesDir setting changes)
  let dirWatcher = watch(profilesDir(), '*.json');

  ctx.subscriptions.push(
    item,
    targetWatcher,
    { dispose: () => dirWatcher.dispose() },

    vscode.commands.registerCommand('claudeSwitcher.pick', async () => {
      const list = profiles();
      if (!list.length) {
        vscode.window.showWarningMessage(
          `Claude switcher: no *.json profiles in ${profilesDir()}`);
        return;
      }

      const cur = current();
      const pick = await vscode.window.showQuickPick(
        list.map(p => ({
          label: (cur.profile?.file === p.file ? '$(check) ' : '') + p.name,
          description: path.basename(p.file),
          detail: !p.json ? '$(error) missing or invalid JSON'
                : p.duplicate ? '$(warning) duplicate name'
                : undefined,
          profile: p,
        })),
        { placeHolder: `Current: ${cur.label}` });

      if (!pick || pick.profile.file === cur.profile?.file) return;

      if (pick.profile.duplicate) {
        vscode.window.showErrorMessage(
          `Claude switcher: name "${pick.profile.name}" is used by more than one profile`);
        return;
      }

      await switchTo(pick.profile);
    }),

    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('claudeSwitcher.profilesDir')) {
        dirWatcher.dispose();
        dirWatcher = watch(profilesDir(), '*.json');
      }
      if (e.affectsConfiguration('claudeSwitcher')) refresh();
    })
  );

  refresh();
}

function deactivate() {}

module.exports = { activate, deactivate };
