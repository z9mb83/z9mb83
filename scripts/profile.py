"""Run from repository root with Python 3.10+. No dependencies."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from urllib.parse import urldefrag
from html import escape

owner = 'z9mb83'
readme = Path('README.md')
# Personal pages that are not engineering work; left out of the language chart.
personal = {'for-mansi', 'to-mansi-sharma'}


def fetch(url, api=False):
    headers = {'User-Agent': 'z9mb83-profile-check'}
    if api and os.getenv('GH_TOKEN'):
        headers['Authorization'] = 'Bearer ' + os.environ['GH_TOKEN']
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers=headers), timeout=20) as response:
                return json.load(response) if api else response.status
        except HTTPError as exc:
            if exc.code < 500 and exc.code != 429:
                raise
            if attempt == 2:
                raise
        except OSError:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def stats():
    repos = []
    page = 1
    while True:
        batch = fetch(f'https://api.github.com/users/{owner}/repos?type=owner&per_page=100&page={page}', True)
        repos.extend(r for r in batch if not r['private'])
        if len(batch) < 100:
            break
        page += 1
    if not any(r['name'] == owner for r in repos):
        raise ValueError('Incomplete public repository data')
    originals = [r for r in repos if not r['fork'] and r['name'] not in personal]
    languages = Counter()
    for repo in originals:
        languages.update(fetch(repo['languages_url'], True))
    total = sum(languages.values())
    if not total:
        raise ValueError('Missing language data')
    stars = sum(r['stargazers_count'] for r in originals)
    summary = f'**{len(repos)} public repositories**'
    if stars:
        summary += f' · {stars} stars on non-forks'
    labels = []
    colors = ['#54efff', '#ff70bb', '#ab97ff', '#fdd88c', '#75efc4']
    chart = ['<svg xmlns="http://www.w3.org/2000/svg" width="900" height="240" viewBox="0 0 900 240">',
             '<rect width="900" height="240" rx="18" fill="#0d1028"/>',
             '<g font-family="Consolas,DejaVu Sans Mono,monospace" font-size="24" fill="#eef2ff">']
    for index, (language, size) in enumerate(languages.most_common(5)):
        percent = 100 * size / total
        labels.append(f'{language} {percent:.1f}%')
        y = 26 + index * 42
        chart += [f'<text x="24" y="{y+18}">{escape(language)}</text>',
                  f'<rect x="278" y="{y}" width="480" height="16" rx="8" fill="#282744"/>',
                  f'<rect x="278" y="{y}" width="{4.8*percent:.2f}" height="16" rx="8" fill="{colors[index]}"/>',
                  f'<text x="874" y="{y+18}" text-anchor="end">{percent:.1f}%</text>']
    chart.append('</g></svg>')
    Path('assets/languages.svg').write_text('\n'.join(chart)+'\n', encoding='utf8')
    lines = [summary + ' · Top languages by code size, excluding forks and personal pages', '',
             f'![{", ".join(labels)}](assets/languages.svg)']
    text = readme.read_text(encoding='utf8')
    before, rest = text.split('<!-- stats:start -->')
    _, after = rest.split('<!-- stats:end -->')
    block = '\n'.join(['<!-- stats:start -->', *lines, '<!-- stats:end -->'])
    readme.write_text(before + block + after, encoding='utf8', newline='\n')
    print(block.encode('ascii', 'replace').decode())


def check(url):
    if not url.startswith('https://'):
        return None if Path(url).is_file() else f'Missing file {url}'
    try:
        fetch(url)
    except HTTPError as exc:
        if exc.code in (401, 403, 429, 999):
            print(f'::warning::Could not verify {url} ({exc.code})')
        else:
            return f'{url} returned {exc.code}'
    except OSError as exc:
        return f'{url} failed ({exc})'


def links():
    targets = set()
    for doc in Path('.').glob('*.md'):
        for link in re.findall(r'\]\(([^)]+)\)|src(?:set)?="([^"]+)"', doc.read_text(encoding='utf8')):
            url, anchor = urldefrag(link[0] or link[1])
            if not url or url.startswith('mailto:'):
                continue
            if anchor and url.endswith('.md') and '://' not in url:
                assert f'## {anchor.title()}' in Path(url).read_text(encoding='utf8')
            targets.add(url)
    with ThreadPoolExecutor(max_workers=4) as pool:
        errors = [error for error in pool.map(check, sorted(targets)) if error]
    print(f'Checked {len(targets)} destinations')
    if errors:
        raise SystemExit('\n'.join(errors))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('task', choices=['stats', 'links'])
    args = parser.parse_args()
    {'stats': stats, 'links': links}[args.task]()
