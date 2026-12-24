// Regenerates every golden output and compares it with docs/merge/golden/.
// Exits 1 on any NEW, CHANGED or MISSING file, and when a group is INCONCLUSIVE (not the recorded browser).
//
//   node scripts/golden/check.mjs --email-root=<path to prototype/daily-email>
//   options: --only=survey,email,storage,whatsapp-data,whatsapp-visual  --skip-visual
//            --expect-email-commit=<sha prefix>  (fail unless the email tool is that clean commit)
import { GROUPS, checkGroup, generateGroup, options } from './lib/runner.mjs';

const opts = options(process.argv.slice(2));
let failures = 0;
for (const name of opts.selected) {
  const started = Date.now();
  const { files, compare, environment } = await generateGroup(name, { emailRoot: opts.emailRoot });
  const problems = await checkGroup(opts.root, name, files, compare);
  failures += problems.length + (environment ? 1 : 0);
  console.log(`${environment ? 'INCONCLUSIVE' : problems.length ? 'FAIL' : 'PASS'} ${name}: ${files.size} files checked (${Date.now() - started} ms)`);
  if (environment) console.log('  ' + environment);
  for (const line of problems.slice(0, 25)) console.log('  ' + line);
  if (problems.length > 25) console.log(`  … and ${problems.length - 25} more`);
}
if (opts.selected.length < Object.keys(GROUPS).length) console.log(`Note: only ${opts.selected.join(', ')} checked.`);
process.exitCode = failures ? 1 : 0;
