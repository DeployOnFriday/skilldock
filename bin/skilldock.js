#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const { addSkill } = require('../src/add');
const { listSkills } = require('../src/list');
const { removeSkill } = require('../src/remove');
const { updateSkill } = require('../src/update');

const program = new Command();

program
  .name('skilldock')
  .description('Install AI skills from GitHub like npm packages')
  .version('1.3.0');

program
  .command('add <repo>')
  .description('Install a skill  →  skilldock add username/repo')
  .option('-s, --skill <n>', 'Install a specific skill from a monorepo')
  .option('-f, --force', 'Overwrite existing installations')
  .action(async (repo, options) => {
    await addSkill(repo, options);
  });

program
  .command('remove <n>')
  .alias('rm')
  .description('Remove a skill  →  skilldock remove seo')
  .action(async (name) => {
    await removeSkill(name);
  });

program
  .command('list')
  .alias('ls')
  .description('Show all installed skills')
  .action(async () => {
    await listSkills();
  });

program
  .command('update <n>')
  .description('Update a skill to latest  →  skilldock update seo')
  .action(async (name) => {
    await updateSkill(name);
  });

program
  .command('update-all')
  .description('Update every installed skill')
  .action(async () => {
    const { getInstalledSkills } = require('../src/list');
    const skills = getInstalledSkills();
    if (!skills.length) {
      console.log(chalk.gray('\n  No skills installed yet.\n'));
      return;
    }
    for (const skill of skills) await updateSkill(skill.name);
  });

program.on('command:*', () => {
  console.error(chalk.red(`\n  Unknown command: ${program.args.join(' ')}\n`));
  program.help();
});

program.parse(process.argv);
if (!process.argv.slice(2).length) program.help();
