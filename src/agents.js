// All known agent skill directories

const UNIVERSAL_AGENTS = [
  { name: 'Amp',            dir: '.agents/skills' },
  { name: 'Cline',          dir: '.agents/skills' },
  { name: 'Codex',          dir: '.agents/skills' },
  { name: 'Cursor',         dir: '.agents/skills' },
  { name: 'Gemini CLI',     dir: '.agents/skills' },
  { name: 'GitHub Copilot', dir: '.agents/skills' },
  { name: 'Kimi Code CLI',  dir: '.agents/skills' },
  { name: 'OpenCode',       dir: '.agents/skills' },
  { name: 'Warp',           dir: '.agents/skills' },
];

const ADDITIONAL_AGENTS = [
  { name: 'Antigravity',    dir: '.antigravity/skills' },
  { name: 'Augment',        dir: '.augment/skills' },
  { name: 'Claude Code',    dir: '.claude/skills' },
  { name: 'OpenClaw',       dir: 'skills' },
  { name: 'CodeBuddy',      dir: '.codebuddy/skills' },
  { name: 'Command Code',   dir: '.commandcode/skills' },
  { name: 'Continue',       dir: '.continue/skills' },
  { name: 'Cortex Code',    dir: '.cortex/skills' },
  { name: 'Double',         dir: '.double/skills' },
  { name: 'Greptile',       dir: '.greptile/skills' },
  { name: 'JetBrains AI',   dir: '.jetbrains/skills' },
  { name: 'Kilo Code',      dir: '.kilocode/skills' },
  { name: 'Melty',          dir: '.melty/skills' },
  { name: 'Plandex',        dir: '.plandex/skills' },
  { name: 'Qodo',           dir: '.qodo/skills' },
  { name: 'Relay',          dir: '.relay/skills' },
  { name: 'Roo Code',       dir: '.roo/skills' },
  { name: 'SWE-agent',      dir: '.sweagent/skills' },
  { name: 'Tabby',          dir: '.tabby/skills' },
  { name: 'Void',           dir: '.void/skills' },
  { name: 'Windsurf',       dir: '.windsurf/skills' },
  { name: 'Zed AI',         dir: '.zed/skills' },
  { name: 'Sketch',         dir: '.sketch/skills' },
  { name: 'Lemon',          dir: '.lemon/skills' },
  { name: 'Davinchi Code',  dir: '.davinchi/skills' },
];

module.exports = { UNIVERSAL_AGENTS, ADDITIONAL_AGENTS };
