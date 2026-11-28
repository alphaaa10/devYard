const path = require('path');
const os = require('os');
const fsp = require('fs/promises');
const simpleGit = require('simple-git');
const prisma = require('../models/db');

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', '.next', '__MACOSX', '_MACOSX', '.underdogs', 'coverage', '.cache']);
const VALID_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx']);
const ENTRY_NAMES = new Set(['index', 'main', 'app', 'server', 'entry']);

// Regex patterns to detect imports
const IMPORT_FROM_RE = /import\s+(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT_RE = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
const REQUIRE_RE = /require\(\s*['"]([^'"]+)['"]\s*\)/g;

async function analyzeCodebase(projectId) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { botRepoFullName: true, repoUrl: true }
  });
  if (!project) throw new Error('Project not found');

  const fullName = project.botRepoFullName ||
    (project.repoUrl && project.repoUrl.replace('https://github.com/', '').replace(/\.git$/, ''));
  if (!fullName) throw new Error('Project repository not configured');

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'udg_city_'));
  const remote = `https://github.com/${fullName}.git`;
  const git = simpleGit({ baseDir: tmpDir });

  try {
    await git.clone(remote, tmpDir, ['--depth', '1']);

    // Walk all valid source files
    const files = [];
    async function walk(dir) {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(abs);
        } else if (entry.isFile() && VALID_EXTENSIONS.has(path.extname(entry.name))) {
          files.push(abs);
        }
      }
    }
    await walk(tmpDir);

    const norm = (fp) => path.relative(tmpDir, fp).replace(/\\/g, '/');

    // Build node map
    const nodesMap = new Map();
    const rawLinks = [];

    for (const fp of files) {
      const rel = norm(fp);
      const dir = path.dirname(rel);
      const baseName = path.basename(rel);
      const nameNoExt = baseName.replace(/\.[^.]+$/, '').toLowerCase();
      const isEntry = ENTRY_NAMES.has(nameNoExt);
      nodesMap.set(rel, {
        id: rel,
        name: baseName,
        group: dir === '.' ? 'root' : dir,
        val: 1,
        isEntry,
        ext: path.extname(baseName)
      });

      const content = await fsp.readFile(fp, 'utf-8');
      const extract = (re) => {
        let m;
        while ((m = re.exec(content)) !== null) {
          const imp = m[1];
          if (!imp.startsWith('.')) continue; // skip packages
          const resolved = path.posix.resolve(path.posix.dirname(rel), imp);
          rawLinks.push({ source: rel, target: resolved });
        }
      };
      extract(new RegExp(IMPORT_FROM_RE.source, 'g'));
      extract(new RegExp(DYNAMIC_IMPORT_RE.source, 'g'));
      extract(new RegExp(REQUIRE_RE.source, 'g'));
    }

    // Fuzzy resolve targets (missing extensions / index files)
    const allIds = Array.from(nodesMap.keys());
    const fuzzy = (target) => {
      if (allIds.includes(target)) return target;
      for (const ext of VALID_EXTENSIONS) {
        if (allIds.includes(target + ext)) return target + ext;
        if (allIds.includes(target + '/index' + ext)) return target + '/index' + ext;
      }
      return null;
    };

    const links = [];
    for (const { source, target } of rawLinks) {
      const resolved = fuzzy(target);
      if (resolved && resolved !== source) {
        links.push({ source, target: resolved });
        const node = nodesMap.get(resolved);
        if (node) node.val += 1; // boost importance for each inbound reference
      }
    }

    // Collect unique groups for district info
    const groups = new Set();
    for (const n of nodesMap.values()) groups.add(n.group);

    return {
      nodes: Array.from(nodesMap.values()),
      links,
      districts: Array.from(groups)
    };
  } finally {
    try { await fsp.rm(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

module.exports = { analyzeCodebase };
