const fs   = require('fs');
const path = require('path');
const os   = require('os');
const chalk = require('chalk');
const { getMasterDir } = require('./add');

function getInstalledSkills() {
  const masterDir = getMasterDir();
  const reg = path.join(masterDir, 'registry.json');
  if (fs.existsSync(reg)) {
    try { return Object.values(JSON.parse(fs.readFileSync(reg, 'utf8'))); } catch {}
  }
  // fallback: scan master dir
  if (!fs.existsSync(masterDir)) return [];
  return fs.readdirSync(masterDir)
    .filter(f => {
      const p = path.join(masterDir, f);
      return fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'SKILL.md'));
    })
    .map(name => ({ name, masterPath: path.join(masterDir, name), source: 'unknown' }));
}

function listSkills() {
  const skills = getInstalledSkills();
  if (!skills.length) {
    console.log(chalk.gray('\n  No skills installed yet.\n'));
    console.log(chalk.gray(`  Try: ${chalk.cyan('npx @deployonfriday/skilldock add DeployOnFriday/seo')}\n`));
    return;
  }
  console.log(chalk.bold(`\n  Installed skills (${skills.length})\n`));
  for (const s of skills) {
    const src  = s.source && s.source !== 'unknown' ? chalk.gray(` ← ${s.source}`) : '';
    const date = s.installedAt ? chalk.gray(` (${new Date(s.installedAt).toLocaleDateString()})`) : '';
    const scope  = s.scope  ? chalk.gray(` [${s.scope}]`)  : '';
    const method = s.method ? chalk.gray(` via ${s.method}`) : '';
    console.log(`  ${chalk.green('✓')} ${chalk.bold(s.name)}${src}${scope}${method}${date}`);
    if (s.masterPath) console.log(chalk.gray(`    ${s.masterPath}`));
    if (s.agents?.length) console.log(chalk.gray(`    agents: ${s.agents.slice(0, 5).join(', ')}${s.agents.length > 5 ? ` +${s.agents.length - 5} more` : ''}`));
  }
  console.log();
}

module.exports = { listSkills, getInstalledSkills };
