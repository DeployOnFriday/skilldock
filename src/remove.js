const fs   = require('fs');
const path = require('path');
const os   = require('os');
const chalk = require('chalk');
const { getMasterDir } = require('./add');
const { getInstalledSkills } = require('./list');

async function removeSkill(name) {
  const masterDir = getMasterDir();
  const skill = getInstalledSkills().find(s => s.name === name);

  if (!skill) {
    console.log(chalk.red(`\n  Skill "${name}" is not installed.\n`));
    process.exit(1);
  }

  // Remove master
  const masterPath = path.join(masterDir, name);
  if (fs.existsSync(masterPath)) fs.rmSync(masterPath, { recursive: true });

  // Remove from all agent dirs
  if (skill.agents) {
    const { UNIVERSAL_AGENTS, ADDITIONAL_AGENTS } = require('./agents');
    const all = [...UNIVERSAL_AGENTS, ...ADDITIONAL_AGENTS];
    for (const agent of all) {
      const base = skill.scope === 'project' ? process.cwd() : os.homedir();
      const p = path.join(base, agent.dir, name);
      if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
    }
  }

  // Update registry
  const reg = path.join(masterDir, 'registry.json');
  if (fs.existsSync(reg)) {
    try {
      const data = JSON.parse(fs.readFileSync(reg, 'utf8'));
      delete data[name];
      fs.writeFileSync(reg, JSON.stringify(data, null, 2));
    } catch {}
  }

  console.log(chalk.green(`\n  ✓ Removed: ${chalk.bold(name)}\n`));
}

module.exports = { removeSkill };
