// Builds the profile stats cards as SVG files.
//
// With STATS_TOKEN (a personal token of the profile owner that can read private
// repos) the numbers include private repos and private contributions. Without it
// the script falls back to GITHUB_TOKEN and public data only.
//
// The cards show totals and languages only: no repo names, so private repos stay
// anonymous.
//
// Usage: node stats-cards.mjs <output dir>

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const USER = process.env.STATS_USER || 'z9mb83';
const outDir = process.argv[2] || 'cards';
const personal = Boolean(process.env.STATS_TOKEN);
const token = process.env.STATS_TOKEN || process.env.GITHUB_TOKEN;
if (!token) throw new Error('Set STATS_TOKEN or GITHUB_TOKEN');

const C = { bg: '#0d1117', title: '#00ffff', icon: '#ff00ff', text: '#c9d1d9', muted: '#8b949e', track: '#21262d' };

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-stats-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

// "viewer" is the token's owner; only a personal token of the profile owner sees private repos.
const ROOT = personal ? 'viewer' : 'user(login: $login)';
const VARS = personal ? '$cursor: String' : '$cursor: String, $login: String!';

const repoQuery = `query(${VARS}) {
  u: ${ROOT} {
    login
    repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, isFork: false) {
      pageInfo { hasNextPage endCursor }
      nodes {
        isPrivate
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
      }
    }
  }
}`;

const contribQuery = `query(${personal ? '' : '$login: String!'}) {
  u: ${personal ? 'viewer' : 'user(login: $login)'} {
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
    }
  }
}`.replace('query()', 'query');

const repos = [];
let cursor = null;
let login = USER;
do {
  const d = await gql(repoQuery, personal ? { cursor } : { cursor, login: USER });
  login = d.u.login;
  repos.push(...d.u.repositories.nodes);
  const p = d.u.repositories.pageInfo;
  cursor = p.hasNextPage ? p.endCursor : null;
} while (cursor);

if (personal && login.toLowerCase() !== USER.toLowerCase()) {
  throw new Error(`STATS_TOKEN belongs to ${login}, not ${USER}`);
}

const cc = (await gql(contribQuery, personal ? {} : { login: USER })).u.contributionsCollection;

const publicRepos = repos.filter((r) => !r.isPrivate).length;
const privateRepos = repos.length - publicRepos;
const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
// With a personal token this includes commits to private repos; otherwise those
// only show up in restrictedContributionsCount.
const commits = cc.totalCommitContributions;

const langs = new Map();
for (const r of repos) {
  for (const e of r.languages.edges) {
    const cur = langs.get(e.node.name) ?? { size: 0, color: e.node.color || C.muted };
    cur.size += e.size;
    langs.set(e.node.name, cur);
  }
}
const totalSize = [...langs.values()].reduce((s, l) => s + l.size, 0) || 1;
const topLangs = [...langs.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 6);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (n) => n.toLocaleString('en-US');
const FONT = "font-family=\"'Segoe UI', Ubuntu, 'Helvetica Neue', sans-serif\"";

function frame(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="6" fill="${C.bg}" stroke="${C.track}"/>
<text x="20" y="32" ${FONT} font-size="17" font-weight="600" fill="${C.title}">${esc(title)}</text>
${body}
</svg>
`;
}

const scope = personal ? 'public + private' : 'public only';
const rows = [
  ['Repositories', `${fmt(repos.length)}  (${fmt(publicRepos)} public · ${fmt(privateRepos)} private)`],
  ['Total stars', fmt(stars)],
  ['Commits (last 12 months)', fmt(commits)],
  ['Pull requests (last 12 months)', fmt(cc.totalPullRequestContributions)],
  ['Issues (last 12 months)', fmt(cc.totalIssueContributions)],
];
if (!personal && cc.restrictedContributionsCount) rows.push(['Private contributions', fmt(cc.restrictedContributionsCount)]);

const statsBody = rows
  .map(([k, v], i) => {
    const y = 62 + i * 24;
    return `<circle cx="26" cy="${y - 5}" r="4" fill="${C.icon}"/>
<text x="40" y="${y}" ${FONT} font-size="13" fill="${C.text}">${esc(k)}</text>
<text x="420" y="${y}" ${FONT} font-size="13" font-weight="600" fill="${C.title}" text-anchor="end">${esc(v)}</text>`;
  })
  .join('\n');
const statsH = 62 + rows.length * 24 + 12;
const statsSvg = frame(440, statsH, 'Stats', `${statsBody}
<text x="420" y="32" ${FONT} font-size="11" fill="${C.muted}" text-anchor="end">${scope}</text>`);

const barW = 400;
let x = 20;
const bar = topLangs
  .map(([, l]) => {
    const w = Math.max(2, (l.size / totalSize) * barW);
    const seg = `<rect x="${x.toFixed(1)}" y="48" width="${w.toFixed(1)}" height="10" fill="${l.color}"/>`;
    x += w;
    return seg;
  })
  .join('');
const legend = topLangs
  .map(([name, l], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const lx = 20 + col * 210;
    const ly = 86 + row * 24;
    return `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${l.color}"/>
<text x="${lx + 16}" y="${ly}" ${FONT} font-size="13" fill="${C.text}">${esc(name)} <tspan fill="${C.muted}">${((l.size / totalSize) * 100).toFixed(1)}%</tspan></text>`;
  })
  .join('\n');
const langH = 86 + Math.ceil(topLangs.length / 2) * 24 + 6;
const langSvg = frame(440, Math.max(langH, statsH), 'Top languages (by code size)', `<clipPath id="r"><rect x="20" y="48" width="${barW}" height="10" rx="5"/></clipPath>
<rect x="20" y="48" width="${barW}" height="10" rx="5" fill="${C.track}"/>
<g clip-path="url(#r)">${bar}</g>
${legend}
<text x="420" y="32" ${FONT} font-size="11" fill="${C.muted}" text-anchor="end">${scope}</text>`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'stats.svg'), statsSvg);
writeFileSync(join(outDir, 'languages.svg'), langSvg);
console.log(`Wrote cards to ${outDir} (${scope}): ${repos.length} repos, ${commits} commits, ${topLangs.length} languages`);
