import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const site = 'https://itcraftlab.uk/';
const urls = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);

function tags(url: string) {
  const path = url.slice(site.length);
  const file = path ? 'public/' + path + (path.endsWith('/') ? 'index.html' : '') : 'index.html';
  const html = readFileSync(file, 'utf8');
  return {
    html,
    title: /<title>(.*?)<\/title>/.exec(html)?.[1] ?? '',
    description: /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '',
    canonical: /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1],
  };
}

it('gives every page in the sitemap its own title, description and canonical', () => {
  const pages = urls.map(tags);
  pages.forEach((page, i) => {
    expect(page.canonical).toBe(urls[i]);
    expect(page.title.length, urls[i]).toBeGreaterThan(20);
    expect(page.title.length, urls[i]).toBeLessThanOrEqual(60);
    expect(page.description.length, urls[i]).toBeGreaterThan(80);
    expect(page.description.length, urls[i]).toBeLessThanOrEqual(160);
    expect(page.html).not.toMatch(/name="robots" content="noindex"/);
  });
  expect(new Set(pages.map((p) => p.title)).size).toBe(urls.length);
  expect(new Set(pages.map((p) => p.description)).size).toBe(urls.length);
});

it('names the site in the home page structured data', () => {
  const { html } = tags(site);
  const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]);
  expect(data['@graph'][0]).toMatchObject({ '@type': 'WebSite', name: 'ITCraft Lab', url: site });
  const image = /property="og:image" content="([^"]*)"/.exec(html)![1];
  expect(existsSync('public/' + image.slice(site.length))).toBe(true);
});
