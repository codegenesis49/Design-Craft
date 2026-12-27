// Runs at the end of every build and fails it if something that should stay
// private, or a missing cache rule, would be published.
//   node scripts/check-dist.mjs [folder]
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'dist');
const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join('/'));
const problems = [];

const forbidden =
  /(^|\/)(\.env[^/]*|\.git[^/]*|\.npmrc|\.aws|\.netrc|credentials\.json|service-account\.json|auth\.json|appsettings[^/]*\.json|(?:config|secrets)\.(?:json|ya?ml)|docker-compose[^/]*\.ya?ml|wp-config\.php|node_modules|supabase|src|scripts|package(-lock)?\.json|netlify\.toml|tsconfig[^/]*)(\/|$)|\.(p12|pfx|jks|sqlite|map|tsx?|sql|pem|key|bak|log|sh)$/i;
for (const f of files) if (forbidden.test(f)) problems.push(`${f} must not be published`);

const secret = [
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, 'an AWS access key ID'],
  [/\b(?:xkeysib-|xsmtpsib-|sk-proj-|re_)[A-Za-z0-9_-]{24,}/, 'a private API token'],
  [/\b(?:SUPABASE_SERVICE_ROLE_KEY|SMTP_PASSWORD|BREVO_API_KEY)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i, 'a private credential assignment'],
  [/sb_secret_[\w-]{8,}/, 'a Supabase secret key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/postgres(ql)?:\/\/[^\s:"'`]+:[^\s@"'`]+@/, 'a database password'],
  [/\b(ghp|github_pat|nfp|sbp|sk-ant|sk_live)_?-?[A-Za-z0-9_-]{20,}/, 'an access token'],
];
// Scan each file individually, including workers, extensionless files and vendor assets.
for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const [pattern, what] of secret) if (pattern.test(text)) problems.push(`${f} contains ${what}`);
  // A legacy Supabase key is a JWT; only the service_role one is secret.
  for (const [jwt] of text.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g))
    if (Buffer.from(jwt.split('.')[1], 'base64url').toString().includes('service_role'))
      problems.push(`${f} contains a service_role key`);
  if (!f.startsWith('pyodide/') && /\.(js|mjs|css|html)$/.test(f) && /[#@] sourceMappingURL=(?!data:)/.test(text)) problems.push(`${f} points to a source map`);
}

for (const f of ['index.html', '404.html', 'robots.txt', 'formcraft/index.html', 'cybercraft/index.html'])
  if (!files.includes(f)) problems.push(`${f} is missing`);
const rules = files.includes('_headers') ? fs.readFileSync(path.join(dir, '_headers'), 'utf8').split('\n') : [];
for (const f of files.filter((f) => f.startsWith('assets/')))
  if (!rules.includes('/' + f)) problems.push(`${f} has no cache rule in _headers`);
if (rules.some((r) => r.startsWith('/') && r.includes('*'))) problems.push('_headers must not use wildcards');

for (const p of problems) console.error('✗ ' + p);
console.log(problems.length ? `${problems.length} problems in the build` : `✓ ${files.length} published files checked`);
process.exitCode = problems.length ? 1 : 0;
