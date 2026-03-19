const chalk = require('chalk');
const { getInstalledSkills } = require('./list');
const { addSkill } = require('./add');

async function updateSkill(name) {
  const skills = getInstalledSkills();
  const skill  = skills.find(s => s.name === name);

  if (!skill || !skill.source || skill.source === 'unknown') {
    console.log(chalk.red(`\n  Cannot update "${name}" — original source unknown.`));
    console.log(chalk.gray(`  Reinstall: skilldock add your-username/${name}\n`));
    process.exit(1);
  }

  const repo = skill.ref && skill.ref !== 'main' ? `${skill.source}@${skill.ref}` : skill.source;
  await addSkill(repo, { force: true, skill: name });
}

module.exports = { updateSkill };
