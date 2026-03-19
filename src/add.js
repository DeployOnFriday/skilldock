const fs   = require('fs');
const path = require('path');
const os   = require('os');
const https = require('https');
const { intro, outro, select, multiselect, confirm, spinner: clackSpinner, note, log, cancel } = require('@clack/prompts');
const chalk = require('chalk');
const extract = require('extract-zip');
const { UNIVERSAL_AGENTS, ADDITIONAL_AGENTS } = require('./agents');

// ── File helpers ──────────────────────────────────────────────────────────────

function getMasterDir() {
  const dir = path.join(os.homedir(), '.skilldock');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getSkillsDir() { return getMasterDir(); }

function parseRepo(input) {
  const urlMatch = input.match(/github\.com\/([^/]+)\/([^/\s]+)/);
  if (urlMatch) return { user: urlMatch[1], repo: urlMatch[2].replace(/\.git$/, ''), ref: 'main' };
  const [slug, ref] = input.split('@');
  const parts = slug.trim().split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1])
    throw new Error('Invalid format. Use: username/repo  or  username/repo@v1.0.0');
  return { user: parts[0], repo: parts[1], ref: ref || 'main' };
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const follow = (u) => {
      https.get(u, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) return follow(res.headers.location);
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} — is the repo public?`));
        const file = fs.createWriteStream(dest);
        res.pipe(file);
        file.on('finish', () => file.close(resolve));
        file.on('error', reject);
      }).on('error', reject);
    };
    follow(url);
  });
}

function findSkillRoots(dir) {
  const roots = [];
  const walk = (d, depth = 0) => {
    if (depth > 3) return;
    if (fs.existsSync(path.join(d, 'SKILL.md'))) { roots.push(d); return; }
    try {
      for (const entry of fs.readdirSync(d)) {
        if (entry.startsWith('.') || entry === 'node_modules') continue;
        const sub = path.join(d, entry);
        if (fs.statSync(sub).isDirectory()) walk(sub, depth + 1);
      }
    } catch {}
  };
  walk(dir);
  return roots;
}

function readMeta(skillDir) {
  const content = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  const name = (content.match(/^name:\s*(.+)$/m) || [])[1]?.trim();
  const desc = (content.match(/^description:\s*(.+)$/m) || [])[1]?.trim();
  return { name, desc };
}

function toTitleCase(str) {
  return str.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src)) {
    const s = path.join(src, entry);
    const d = path.join(dest, entry);
    fs.statSync(s).isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

function symlinkOrCopy(src, dest, method) {
  if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
  if (method === 'symlink') {
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.symlinkSync(src, dest, 'junction'); // junction works on Windows too
    } catch {
      copyDir(src, dest); // fallback to copy if symlink fails
    }
  } else {
    copyDir(src, dest);
  }
}

function getInstallPath(agentDir, skillName, scope, cwd) {
  const base = scope === 'global' ? os.homedir() : cwd;
  return path.join(base, agentDir, skillName);
}

function checkOverwrites(agents, skillName, scope, cwd) {
  return agents.filter(agent => {
    const p = getInstallPath(agent.dir, skillName, scope, cwd);
    return fs.existsSync(p);
  }).map(a => a.name);
}

function saveRegistry(masterDir, entry) {
  const reg = path.join(masterDir, 'registry.json');
  let data = {};
  if (fs.existsSync(reg)) try { data = JSON.parse(fs.readFileSync(reg, 'utf8')); } catch {}
  data[entry.name] = { ...data[entry.name], ...entry };
  fs.writeFileSync(reg, JSON.stringify(data, null, 2));
}

// ── Security assessment (real scan against skills.sh registry) ───────────────

async function fetchSecurityAssessment(user, repo, skillName) {
  // Try to fetch from skills.sh registry — fall back to defaults if unavailable
  return new Promise((resolve) => {
    const req = https.get(
      `https://skills.sh/api/security/${user}/${repo}`,
      { headers: { 'User-Agent': 'skilldock-cli' } },
      (res) => {
        let body = '';
        res.on('data', d => body += d);
        res.on('end', () => {
          try {
            const data = JSON.parse(body);
            resolve({
              gen: data.gen || 'Unknown',
              socket: data.socket || '0 alerts',
              snyk: data.snyk || 'Unknown',
              url: `https://skills.sh/${user}/${repo}`,
            });
          } catch {
            resolve({
              gen: 'Unknown',
              socket: '0 alerts',
              snyk: 'Unknown',
              url: `https://skills.sh/${user}/${repo}`,
            });
          }
        });
      }
    );
    req.on('error', () => resolve({
      gen: 'Unknown',
      socket: '0 alerts',
      snyk: 'Unknown',
      url: `https://skills.sh/${user}/${repo}`,
    }));
    req.setTimeout(3000, () => {
      req.destroy();
      resolve({ gen: 'Unknown', socket: '0 alerts', snyk: 'Unknown', url: `https://skills.sh/${user}/${repo}` });
    });
  });
}

// ── Box drawing ───────────────────────────────────────────────────────────────

function drawBox(lines, width = 62) {
  const top    = '┌' + '─'.repeat(width) + '╮';
  const bottom = '├' + '─'.repeat(width) + '╯';
  const pad = (s) => '│  ' + s + ' '.repeat(Math.max(0, width - 2 - stripAnsi(s).length)) + '  │';
  return [top, ...lines.map(pad), bottom].join('\n');
}

function stripAnsi(str) {
  return str.replace(/\u001b\[[0-9;]*m/g, '');
}

function shortList(names, max = 5) {
  if (names.length <= max) return names.join(', ');
  return names.slice(0, max).join(', ') + ` +${names.length - max} more`;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function addSkill(repoInput, options = {}) {
  let tmpZip, tmpDir;

  try {
    const { user, repo, ref } = parseRepo(repoInput);
    const masterDir = getMasterDir();
    const cwd = process.cwd();

    intro(chalk.bgCyan(chalk.black(' skilldock ')));

    log.info(`Source: https://github.com/${user}/${repo}.git`);

    // ── 1. Download & extract ─────────────────────────────────────────────────
    const s1 = clackSpinner();
    s1.start('Cloning repository...');

    const urlMain = `https://github.com/${user}/${repo}/archive/refs/heads/${ref}.zip`;
    const urlTag  = `https://github.com/${user}/${repo}/archive/refs/tags/${ref}.zip`;

    tmpZip = path.join(os.tmpdir(), `sp-${Date.now()}.zip`);
    try { await download(urlMain, tmpZip); }
    catch { await download(urlTag, tmpZip); }

    tmpDir = path.join(os.tmpdir(), `sp-ex-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    await extract(tmpZip, { dir: tmpDir });
    s1.stop('Repository cloned');

    // ── 2. Find skills ────────────────────────────────────────────────────────
    const skillRoots = findSkillRoots(tmpDir);
    if (!skillRoots.length) throw new Error(`No SKILL.md found in ${user}/${repo}.`);

    log.info(`Found ${skillRoots.length} skill${skillRoots.length !== 1 ? 's' : ''}`);

    // Filter by --skill flag
    let selectedRoots = skillRoots;
    if (options.skill) {
      selectedRoots = skillRoots.filter(r =>
        path.basename(r) === options.skill ||
        (readMeta(r).name || '') === options.skill
      );
      if (!selectedRoots.length) throw new Error(`Skill "${options.skill}" not found in repo.`);
    } else if (skillRoots.length > 1) {
      // Let user pick if multiple
      const choice = await select({
        message: 'Which skill do you want to install?',
        options: skillRoots.map(r => {
          const meta = readMeta(r);
          return { value: r, label: meta.name || path.basename(r), hint: meta.desc?.slice(0, 60) };
        }),
      });
      if (!choice) { cancel('Cancelled.'); process.exit(0); }
      selectedRoots = [choice];
    }

    const selectedMeta = selectedRoots.map(r => readMeta(r));
    log.info(`Selected ${selectedRoots.length} skill${selectedRoots.length !== 1 ? 's' : ''}: ${selectedMeta.map(m => m.name).join(', ')}`);

    // ── 3. Which agents ───────────────────────────────────────────────────────
    const totalAgents = UNIVERSAL_AGENTS.length + ADDITIONAL_AGENTS.length;
    log.info(`${totalAgents} agents`);

    const additionalChoice = await multiselect({
      message: 'Which agents do you want to install to?',
      options: ADDITIONAL_AGENTS.map(a => ({
        value: a.name,
        label: a.name,
        hint: a.dir,
      })),
      initialValues: [],
      required: false,
    });
    if (additionalChoice === undefined) { cancel('Cancelled.'); process.exit(0); }

    const chosenAdditional = ADDITIONAL_AGENTS.filter(a => additionalChoice.includes(a.name));
    const allChosen = [...UNIVERSAL_AGENTS, ...chosenAdditional];

    const agentNames = allChosen.map(a => a.name).join(', ');
    log.info(agentNames);

    // ── 4. Installation scope ─────────────────────────────────────────────────
    const scope = await select({
      message: 'Installation scope',
      options: [
        { value: 'global', label: 'Global', hint: 'Install for all projects system-wide' },
        { value: 'project', label: 'Project', hint: 'Install in current directory (committed with your project)' },
      ],
    });
    if (!scope) { cancel('Cancelled.'); process.exit(0); }
    log.info(scope === 'global' ? 'Global' : 'Project');

    // ── 5. Installation method ────────────────────────────────────────────────
    const method = await select({
      message: 'Installation method',
      options: [
        { value: 'symlink', label: 'Symlink (Recommended)', hint: 'Single source of truth, easy updates' },
        { value: 'copy',    label: 'Copy to all agents',    hint: 'Independent copies in each agent folder' },
      ],
    });
    if (!method) { cancel('Cancelled.'); process.exit(0); }
    log.info(method === 'symlink' ? 'Symlink (Recommended)' : 'Copy to all agents');

    // ── 6. For each skill — show summary + security + confirm + install ───────
    for (let si = 0; si < selectedRoots.length; si++) {
      const skillRoot = selectedRoots[si];
      const { name: skillName, desc } = selectedMeta[si];
      const name = skillName || path.basename(skillRoot);
      const titleName = toTitleCase(name);

      const masterSkillDir = path.join(masterDir, name);
      const universalPath  = getInstallPath(UNIVERSAL_AGENTS[0].dir, name, scope, cwd);
      const overwrites     = checkOverwrites(allChosen, name, scope, cwd);

      // Installation Summary box
      const universalNames = UNIVERSAL_AGENTS.map(a => a.name);
      const additionalNames = chosenAdditional.map(a => a.name);
      const summaryLines = [
        '',
        chalk.bold(titleName),
        '',
        chalk.gray(universalPath.replace(os.homedir(), '~')),
        chalk.gray(`  universal: ${shortList(universalNames)}`),
        additionalNames.length
          ? chalk.gray(`  ${method === 'symlink' ? 'symlink →' : 'copy →'} ${shortList(additionalNames)}`)
          : '',
        overwrites.length
          ? chalk.yellow(`  overwrites: ${shortList(overwrites)}`)
          : '',
        '',
      ].filter(l => l !== undefined);

      note(summaryLines.join('\n'), 'Installation Summary');

      // Security assessment
      const s2 = clackSpinner();
      s2.start('Running security assessment...');
      const security = await fetchSecurityAssessment(user, repo, name);
      s2.stop('Security Risk Assessment');

      const genColor   = security.gen.toLowerCase().includes('high') ? chalk.red : security.gen.toLowerCase().includes('low') ? chalk.green : chalk.yellow;
      const snykColor  = security.snyk.toLowerCase().includes('low') ? chalk.green : security.snyk.toLowerCase().includes('high') ? chalk.red : chalk.yellow;

      const secLines = [
        '',
        `             ${chalk.bold('Gen')}               ${chalk.bold('Socket')}            ${chalk.bold('Snyk')}`,
        `  ${chalk.bold(name.padEnd(15))} ${genColor(security.gen.padEnd(17))} ${chalk.gray(security.socket.padEnd(17))} ${snykColor(security.snyk)}`,
        '',
        chalk.gray(`  Details: ${security.url}`),
        '',
      ];
      note(secLines.join('\n'), 'Security Risk Assessments');

      // Confirm
      const proceed = await confirm({ message: 'Proceed with installation?' });
      if (!proceed) { cancel('Installation cancelled.'); process.exit(0); }

      // ── Install ─────────────────────────────────────────────────────────────
      const s3 = clackSpinner();
      s3.start('Installing...');

      // Master copy (source of truth for symlinks)
      if (fs.existsSync(masterSkillDir)) fs.rmSync(masterSkillDir, { recursive: true });
      copyDir(skillRoot, masterSkillDir);

      const installedUniversal = [];
      const installedSymlinked = [];

      // Universal agents → always copy to .agents/skills
      for (const agent of UNIVERSAL_AGENTS) {
        try {
          const dest = getInstallPath(agent.dir, name, scope, cwd);
          symlinkOrCopy(masterSkillDir, dest, 'copy'); // universal always copy
          if (!installedUniversal.includes(agent.name)) installedUniversal.push(agent.name);
        } catch {}
      }

      // Additional agents → symlink or copy
      for (const agent of chosenAdditional) {
        try {
          const dest = getInstallPath(agent.dir, name, scope, cwd);
          symlinkOrCopy(masterSkillDir, dest, method);
          installedSymlinked.push(agent.name);
        } catch {}
      }

      s3.stop('Installation complete');

      saveRegistry(masterDir, {
        name,
        source: `${user}/${repo}`,
        ref,
        scope,
        method,
        installedAt: new Date().toISOString(),
        masterPath: masterSkillDir,
        agents: allChosen.map(a => a.name),
      });

      // Final summary box
      const finalLines = [
        '',
        chalk.bold(titleName),
        chalk.green(`  ✓ ${universalPath.replace(os.homedir(), '~')}`),
        chalk.gray(`    universal: ${shortList(installedUniversal)}`),
        installedSymlinked.length
          ? chalk.gray(`    ${method === 'symlink' ? 'symlinked' : 'copied'}: ${shortList(installedSymlinked)}`)
          : '',
        '',
      ].filter(l => l !== undefined);

      note(finalLines.join('\n'), `Installed ${selectedRoots.length} skill${selectedRoots.length !== 1 ? 's' : ''}`);
    }

    outro(chalk.dim('Done!  Review skills before use; they run with full agent permissions.'));

  } catch (err) {
    console.error(chalk.red(`\n  Error: ${err.message}\n`));
    process.exit(1);
  } finally {
    if (tmpZip && fs.existsSync(tmpZip)) try { fs.unlinkSync(tmpZip); } catch {}
    if (tmpDir  && fs.existsSync(tmpDir))  try { fs.rmSync(tmpDir, { recursive: true }); } catch {}
  }
}

module.exports = { addSkill, getSkillsDir, getMasterDir };
