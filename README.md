# Claude Settings Switcher

A small VS Code extension for switching `~/.claude/settings.json` between profiles from the status bar.

Use it to keep separate Claude Code setups (work and personal, API and Bedrock, strict and relaxed permissions) and switch between them in two clicks.

## Features

- **Status bar item** that shows the active profile: `⚙ Claude: work`
- **Profile picker.** Click the item, pick a profile, and the window reloads.
- **Folder-based profiles.** Every `*.json` file in the profiles folder is a profile. You don't need to configure anything else.
- **Keeps Claude's edits.** Changes Claude Code makes to the live file (for example, "always allow" permissions) are saved back to the active profile before switching.
- **Warnings.** The status bar turns yellow when the live file is untagged, invalid, or doesn't match a known profile.
- **Automatic backups.** If the live file isn't a known profile, it's backed up before being replaced.

## Installation

This extension isn't on the VS Code Marketplace. Install it from GitHub Releases.

**macOS / Linux:**

```sh
curl -LO https://github.com/ojuuji/claude-settings-switcher/releases/latest/download/claude-settings-switcher.vsix
code --install-extension claude-settings-switcher.vsix
```

**Windows (PowerShell):**

```powershell
curl.exe -LO https://github.com/ojuuji/claude-settings-switcher/releases/latest/download/claude-settings-switcher.vsix
code --install-extension claude-settings-switcher.vsix
```

**Without a terminal:** download `claude-settings-switcher.vsix` from the [latest release](https://github.com/ojuuji/claude-settings-switcher/releases/latest), then in VS Code run **Extensions: Install from VSIX...** and select the file.

**Updating:** run the same commands again. Extensions installed from a `.vsix` don't update automatically.

If `code` isn't found, open VS Code and run **Shell Command: Install 'code' command in PATH** (macOS), or use the "Without a terminal" steps.

## Quick start

1. Create the profiles folder and add one file per profile:

   ```text
   ~/.claude-profiles/
   ├─ work.json
   └─ personal.json
   ```

   The easiest way to start is to copy your current settings:

   ```sh
   mkdir -p ~/.claude-profiles
   cp ~/.claude/settings.json ~/.claude-profiles/work.json
   ```

   On Windows (PowerShell):

   ```powershell
   mkdir $HOME\.claude\profiles -Force
   copy $HOME\.claude\settings.json $HOME\.claude\profiles\work.json
   ```

2. Click **Claude: …** in the status bar (or run **Claude: Switch settings.json** from the Command Palette) and pick a profile.

3. The window reloads with the new settings.

On the first run, the status bar shows `untagged` because your existing `settings.json` doesn't have a tag yet. Pick a profile once: the old file is backed up and everything works from then on.

## How it works

### Profile names

Each profile's name is taken from:

1. its `_profile` field, if it has one, or
2. its file name (`work.json` → `work`).

```json
{
  "_profile": "work",
  "env": {
    "CLAUDE_CODE_USE_BEDROCK": "1",
    "AWS_REGION": "us-east-1"
  },
  "permissions": {
    "allow": ["Bash(npm run test:*)"]
  }
}
```

You don't need to add `_profile` yourself. The extension writes it when needed.

### Switching

When you pick a profile, the extension:

1. **Saves back** the live `~/.claude/settings.json` to the active profile's file, so edits Claude made there are kept.
   If there's no known active profile, it backs up the live file to `settings.json.bak-<timestamp>` instead.
2. **Copies** the chosen profile to `~/.claude/settings.json` and sets `"_profile": "<name>"` at the top.
3. **Reloads** the VS Code window so the Claude Code extension picks up the new settings.

### Detecting the active profile

The active profile is read from the `_profile` field in `~/.claude/settings.json`, not by comparing file contents. Claude Code edits that file but keeps unknown keys, so the tag survives those edits.

## Status bar states

| Label | Meaning |
| --- | --- |
| `work` | Active profile is `work` |
| `none` | `~/.claude/settings.json` doesn't exist |
| `untagged` ⚠ | The file has no `_profile` field (e.g. first run, or it was replaced by hand) |
| `invalid` ⚠ | The file isn't valid JSON |
| `work (not in list)` ⚠ | Tagged with a name that doesn't match any profile in the folder |
| `work (ambiguous)` ⚠ | More than one profile has this name |

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `claudeSwitcher.profilesDir` | `~/.claude-profiles` | Folder with the profile `*.json` files |
| `claudeSwitcher.field` | `_profile` | The key used to tag the active profile |
| `claudeSwitcher.saveBackOnSwitch` | `true` | Save the live file back to the active profile before switching. Set to `false` to keep profile files read-only; edits Claude makes are then lost when you switch. |

Paths may start with `~`. On Windows, use forward slashes (`C:/Users/me/profiles`) or doubled backslashes.

## Notes and limitations

- **Use a folder just for profiles.** Every `*.json` file in it is listed as a profile. To hide one, rename it, e.g. `old.json.off`.
- **Renaming a profile:** after a profile has been used once, its file contains `_profile`, which takes priority over the file name. Edit that field to rename it.
- **Duplicate names** are flagged in the picker, and switching to them is blocked, so save-back can never write to the wrong file.
- **Formatting:** files are rewritten as JSON with 2-space indentation.
- **Symlinks:** if `~/.claude/settings.json` is a symlink, it's replaced by a regular file on the first switch.
- **Terminal sessions:** the window reload restarts the Claude Code extension. `claude` sessions already running in terminals may need to be restarted.
- **Remote windows (WSL / SSH / Dev Containers):** the extension runs on the remote side and manages the remote `~/.claude`, so it must be installed there and the profiles must be on the remote machine.
- **Profiles folder created after startup:** the picker still finds new files, but live status bar updates start only after a window reload.

## Development

```sh
git clone https://github.com/ojuuji/claude-settings-switcher
cd claude-settings-switcher
code .
```

Press **F5** to open a test window with the extension loaded from source.

Build a `.vsix` locally:

```sh
npm run package
```

### Releasing

```sh
npm version patch        # or minor / major: bumps the version, commits, and tags vX.Y.Z
git push --follow-tags
```

A GitHub Actions workflow builds the `.vsix` and attaches it to a new GitHub Release. The workflow fails if the tag doesn't match the `package.json` version.
