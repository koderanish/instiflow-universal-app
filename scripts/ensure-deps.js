/**
 * After `git pull`, a newly added dependency is in package.json but not in
 * node_modules, and Metro then fails the whole bundle with a 500
 * ("Unable to resolve module ..."). Check before starting Expo and install
 * only when something is actually missing, so a normal start stays fast.
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const missing = Object.keys(deps).filter(
  (name) => !fs.existsSync(path.join(root, 'node_modules', name, 'package.json')),
);

if (missing.length > 0) {
  console.log(`Installing missing dependencies: ${missing.join(', ')}`);
  execSync('npm install --ignore-scripts --no-audit --no-fund', {
    cwd: root,
    stdio: 'inherit',
  });
}
