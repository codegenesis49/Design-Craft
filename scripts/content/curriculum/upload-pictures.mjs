// Puts the lesson pictures in the public question-assets store. Optional:
// until then the copies in public/curriculum are shown. A picture that is already there is left alone.
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/content/curriculum/upload-pictures.mjs
// Without a key: Content management, Lesson pages, open the section, Replace the picture.
import fs from 'node:fs';
import path from 'node:path';

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
const root = path.resolve(import.meta.dirname, '../../../public/curriculum');
for (const file of fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.webp'))) {
  const to = 'curriculum/' + file.split(path.sep).join('/');
  const res = await fetch(`${url}/storage/v1/object/question-assets/${to}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, apikey: key, 'content-type': 'image/webp', 'cache-control': 'max-age=31536000' },
    body: fs.readFileSync(path.join(root, file)),
  });
  const said = await res.text();
  console.log(to, res.ok ? 'uploaded' : /exists|duplicate/i.test(said) ? 'already there' : `failed: ${said}`);
  if (!res.ok && !/exists|duplicate/i.test(said)) process.exitCode = 1;
}
