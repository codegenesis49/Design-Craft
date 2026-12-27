// node scripts/traffic-summary.mjs < requests.json
// Accept a Netlify Observability response, an array of pages, or request records.
// No personal data in output. No external requests or visitor tracking.
import fs from 'node:fs';
const rows = [JSON.parse(fs.readFileSync(0,'utf8'))].flat().flatMap(page =>
  page.data?.flatMap(x => x.attributes.list) ?? page.list ?? [page]);
const seen = new Set();
const counts = {probe:0, automation:0, browserPageCandidate:0, unknownPage:0, otherRequests:0};
for (const row of rows) {
  if (row.request_id && seen.has(row.request_id)) continue;
  if (row.request_id) seen.add(row.request_id);
  const url = new URL(row.url, 'https://itcraftlab.uk');
  if (!['itcraftlab.uk','www.itcraftlab.uk'].includes(url.hostname)) continue;
  let path = url.pathname;
  try { path = decodeURIComponent(path) } catch {}
  const category = row.client?.user_agent_category ?? row.user_agent_category ?? '';
  const ua = row.client?.user_agent ?? row.user_agent ?? '';
  if (/^\/+([.]env(?:[.\/]|$)|[.](git|aws|npmrc|netrc)|wp-|wordpress\/|config[./]|docker-compose|(?:auth|credentials|service-account|appsettings)\.json|@vite\/)/i.test(path)) counts.probe++;
  else if (/bot|crawler|spider|ai-agent|headless|monitor|curl|wget/i.test(category+' '+ua)) counts.automation++;
  else if (row.method==='GET' && row.status_code===200 &&
    (row.content_type?.includes('text/html') || /^\/(?:index\.html)?$/.test(path))) {
    if (category==='browser') counts.browserPageCandidate++;
    else counts.unknownPage++;
  } else counts.otherRequests++;
}
console.log(JSON.stringify(counts,null,2));
