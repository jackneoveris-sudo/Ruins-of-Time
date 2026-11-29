"""Build ruins-of-time-archive.md: the whole setting as one Markdown file for AI assistants.

Run from the repository root after library.json changes:

    python tools/build_archive.py

The file opens with a guide for the AI (how to use it, a setting primer, a glossary,
and indexes), then every topic grouped by the source document it came from. Sources
listed in EXCLUDE (campaign-specific GM material) are left out. PRIMER, GLOSSARY,
STARTS and DOCS below are hand-written; update them if the setting's basics change.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'ruins-of-time-archive.md'
SITE = 'https://ruinsoftime.org/'

EXCLUDE = {'Celestia Station Reference'}

BEFORE = 'Before World, 1843 AD'
AFTER = 'Afterworld, 252 AC'
BOTH = 'both eras'

# Reading order: (source document, era it describes, what to look for in it).
DOCS = [
    ('ROT Tellus Arcane', BEFORE, 'Geography and politics of the alternate Earth: its regions, every nation, '
     'the alliances and rivalries between them, and which subclasses each region favours.'),
    ('ROT Races', BEFORE, 'Every playable people, with culture, history and D&D 5e racial traits.'),
    ('ROT Cosmology', BOTH, 'How reality works: magic, The One, the Plane of Candescent and the planes around it, '
     'the creation story, and the master dated timeline from creation to the Afterworld.'),
    ('ROT Religion', BEFORE, 'Faiths and gods: the Silver Temple, the Unspoken Path, The Way, Eagle Song, '
     'and the four gods Primus, Sotath, Eidos and Nox.'),
    ('ROT Eminations of Virtues', BOTH, 'The Kingdom of Virtue and its four spirits: Justice, Wisdom, Grace and Temperance.'),
    ('ROT Lords of Sin', BOTH, 'The main antagonists: sixteen Lords of Sin in four Kingdoms, the binary souls, '
     'the High Ace (Eric Gladstone), and the group called The Loyal.'),
    ('ROT Artifice', BEFORE, 'Magic-powered technology: dragon shards, industry, household devices, vehicles, '
     'weapons, mage frames (mechs), and spacecraft.'),
    ('ROT Spire System', BEFORE, 'The solar system: Freedom (Mercury), Spire (Venus), Mars, the Angelic Court of Jupiter, '
     'the Saturn colonies, and the Outer Frontier. Also holds the general overview topic "Tellus Arcane".'),
    ('ROT Nukarii Houses', BEFORE, 'The noble houses that run the airship cities of Spire, one per industry.'),
    ('ROT Nukarii Technology', BEFORE, 'Nukarii technology on Spire: ambient astral science, airships, automatons, weapons.'),
    ('ROT Monsters', BOTH, 'Bestiary with D&D 5e stat blocks: creatures of Freedom, Spire and the Xenosphere.'),
    ('ROT Characters', AFTER, 'Player rules: character creation, eccentricities, morph creatures, thrift classes, '
     'the Mystic class, and tables of which subclasses are available in each region.'),
    ('ROT Afterworld', AFTER, 'The castle at the end of time: how it works, its dangers, and each of its floors.'),
    ('ROT Afterworld History', AFTER, 'Afterworld history: the Great Upheaval (175 to 204 AC), its wars, and the Age of Harmony.'),
    ('ROT Post London', AFTER, 'The city of Post London in 252 AC: its leaders, quest givers and politics. '
     'A ready-made starting location.'),
]

PRIMER = """
Ruins of Time is a tabletop roleplaying setting written for Dungeons & Dragons 5th Edition. It has two eras, and the first thing to settle for any question is which era it is about.

**The Before World (described as of 1843 AD).** An alternate Earth called Tellus Arcane, where elves, dwarves, orcs and many other peoples live beside humans and magic is part of daily life. Real-world nations and regions exist in altered form (Britain, the Ottoman Empire, the Aztec Empire, the Elven Realms of southern Africa, and so on). Magic has been industrialised as *artifice*: machines powered by dragon shards and bound elementals, including trains, airships, combat mechs called mage frames, and spacecraft. The solar system is called the Spire System and is being colonised: Mercury is the planet Freedom, Venus is Spire (home of the Nukarii, a changeling people who live in airship cities run by noble houses), the moons of Jupiter hold the Angelic Court of the Aasimar, Saturn has colonies centred on the station Celestia, and Uranus, Neptune and Pluto form the Outer Frontier. The physical universe is one plane, the Plane of Candescent, surrounded by others: Tir Na Nog (the fey plane, source of magic), the Astral Plane, the Primordial Planes, the Kingdoms of Sin and Virtue, and the unknowable Xenosphere beyond.

**The turning point (March 23rd, 1890).** The wizard Eric Gladstone, known as the High Ace, despaired of the world's cycle of conflict and sin, unmade the universe, and remade it.

**The Afterworld (present day 252 AC).** The remade world is a single vast castle at the end of time, built by the High Ace floor by floor from the remains of the old worlds (the First Floor from Freedom, the Second from Spire, the Third from Tellus Arcane, and so on up to the Seventh, plus a Hidden Floor). The dead of the Before World were reborn there with no memory of sin, shaped by visions of the past called the "Echoing Dream". It did not hold: the Lords of Sin kept their memories and built their kingdoms in the hearts of the people, a disease called Morphitism afflicts many inhabitants, and wars between the reborn nations filled the Great Upheaval (175 to 204 AC). In 252 AC the High Ace has foreseen the end of the world, three years away. Player characters normally live in this era, and Post London is a ready-made starting city.
"""

GLOSSARY = [
    ('Tellus Arcane', 'The alternate Earth of the Before World. Also used loosely for the whole setting.'),
    ('Before World / Afterworld', 'The two eras, divided by the remaking of the world on March 23rd, 1890.'),
    ('AD / AC', 'Year labels. AD dates belong to the Before World; AC dates belong to the Afterworld. The present is 252 AC.'),
    ('The High Ace', 'Eric Gladstone, the wizard who remade the world and built the Afterworld. Also called Ascension.'),
    ('Lords of Sin', 'Sixteen beings embodying sins, grouped in four Kingdoms: Destruction, Discord, Crime and Madness. '
     'Some are "deadly" sins and some "lesser". A binary soul is two Lords sharing one host.'),
    ('Kingdom of Virtue', 'The counterpart to the Kingdoms of Sin, made up of four Spirits.'),
    ('The One', 'The source of existence. "The Miracle of The One" is the three paradoxes reality rests on.'),
    ('Plane of Candescent', 'The physical universe of the Before World.'),
    ('The Bendways', 'Twisting, dangerous paths that travellers use.'),
    ('Xenosphere', 'The outermost, alien planes.'),
    ('Artifice', 'Magic-powered technology. A dragon shard is the magical crystal that powers most of it.'),
    ('Mage frame', 'An artifice combat mech, from worn exoskeletons up to the Colossus.'),
    ('Spire System', 'The solar system. Not the same as Spire, which is the planet Venus.'),
    ('Freedom', 'The planet Mercury. Its soul is a psionic entity called The Liberated One.'),
    ('Nukarii', 'The changelings of Spire. Their technology is based on "ambient astral science".'),
    ('Angelic Court', 'The society of divine beings on the moons of Jupiter.'),
    ('Celestia', 'The black steel space station that is the hub of the Saturn System.'),
    ('The Silver Temple, The Unspoken Path, The Way, Eagle Song', 'The major religions.'),
    ('Floors', 'The levels of the Afterworld castle, First to Seventh plus the Hidden Floor. Gates connect them.'),
    ('Morphitism / morph creature', 'An Afterworld disease, and the rules for a character who morphs.'),
    ('Thrift class', 'A side class that does not count toward character level.'),
    ('Mystic', 'A character class specific to this setting, using recitation points and miracles.'),
]

# Question -> topic titles to read first. Titles are checked against the library.
STARTS = [
    ('What is this setting?', ['Tellus Arcane', 'The Before World', 'The Afterworld']),
    ('When did something happen?', ['Prime Historical Time Line', 'Timeline of the Great Upheaval',
                                    'Contemporary Afterworld History']),
    ('Making a character', ['Character Creation', 'Races', 'Thrift Classes', 'Mystic Class 1.4']),
    ('Starting a game', ['Post London', 'Quest Givers', 'Prominent Figures', 'Politics in Post London']),
    ('Villains and cosmic powers', ['The Hierarchy of Sins', 'The High Ace', 'The Kingdom of Virtue']),
    ('How magic and technology work', ['Magic', 'Arcane Disciplines', 'Dragon Shards', 'Artifice Engraving']),
    ('Space and other worlds', ['The Spire System', 'Spire', 'Freedom', 'The Planes of the Before World']),
]


def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def cell(s):
    return clean(s).replace('|', '\\|')


def block(b):
    k = b[0]
    if k == 'p':
        return clean(b[1])
    if k == 'h':
        return ('### ' if b[1] <= 3 else '#### ') + clean(b[2])
    if k in ('ul', 'ol'):
        out = []
        n = 0
        for it in b[1]:
            if isinstance(it, str):
                n += 1
                out.append(('%d. ' % n if k == 'ol' else '- ') + clean(it))
            else:
                out.append('    - ' + clean(it[0]))
        return '\n'.join(out)
    if k == 'kv':
        out = []
        for line in b[1]:
            if not line:
                continue
            m = re.match(r'^(\*\*)?([^:*]{1,40}):(\*\*)?\s*(.+)$', line)
            out.append('- **%s:** %s' % (clean(m.group(2)), clean(m.group(4))) if m else '- ' + clean(line))
        return '\n'.join(out)
    if k == 'sub':
        out = []
        for name, items in b[1]:
            items = ', '.join(clean(i) for i in items)
            out.append('- **%s:** %s' % (clean(name), items) if name else '- ' + items)
        return '\n'.join(out)
    if k == 'tb':
        rows = b[1]
        width = max(len(r) for r in rows)
        rows = [[cell(c) for c in r] + [''] * (width - len(r)) for r in rows]
        head = len(b) > 3 and b[3]
        if not head:
            rows.insert(0, [''] * width)
        out = []
        if len(b) > 2 and b[2]:
            out.append('**%s**\n' % clean(b[2]))
        out.append('| ' + ' | '.join(rows[0]) + ' |')
        out.append('|' + ' --- |' * width)
        out += ['| ' + ' | '.join(r) + ' |' for r in rows[1:]]
        return '\n'.join(out)
    if k == 'co':
        return '> **%s**\n>\n' % clean(b[2]) + '\n>\n'.join('> ' + clean(p) for p in b[3])
    raise ValueError('unknown block type: %r' % k)


def text_of(e):
    """Every string in a topic, for finding mentions of other topics."""
    out = []

    def walk(x):
        if isinstance(x, str):
            out.append(x)
        elif isinstance(x, list):
            for y in x:
                walk(y)
    for b in e['b']:
        walk(b[1:])
    return '\n'.join(out)


def alias_index(entries):
    """alias in lower case -> [topic id, exact spellings required or None, alias]. Mirrors js/app.js."""
    al = {}
    for e in entries:
        for a in e.get('al', []):
            cs = a.startswith('=')
            t = a[1:] if cs else a
            k = t.lower()
            if k not in al:
                al[k] = [e['id'], [t] if cs else None, t]
            elif al[k][0] == e['id']:
                if not cs:
                    al[k][1] = None
                elif al[k][1]:
                    al[k][1].append(t)
    return al


def related(e, al, rx, limit=16):
    seen = []
    for m in rx.finditer(text_of(e)):
        tid, exact, _ = al[m.group(1).lower()]
        if exact and m.group(1) not in exact:
            continue
        if tid != e['id'] and tid not in seen:
            seen.append(tid)
    return seen[:limit]


def main():
    data = json.loads((ROOT / 'library.json').read_text(encoding='utf-8'))
    cats = {c['id']: c['name'] for c in data[0]['cats']}
    entries = [e for e in data[1:] if e['src'] not in EXCLUDE]

    missing = sorted({e['src'] for e in entries} - {d[0] for d in DOCS})
    if missing:
        raise SystemExit('Sources not in DOCS or EXCLUDE: %s' % ', '.join(missing))
    titles = [clean(e['t']) for e in entries]
    if len(set(titles)) != len(titles):
        raise SystemExit('Topic titles must be unique')

    by_id = {e['id']: e for e in entries}
    by_doc = {d[0]: [e for e in entries if e['src'] == d[0]] for d in DOCS}
    docs = [d for d in DOCS if by_doc[d[0]]]
    al = alias_index(entries)
    rx = re.compile(r'(?<![A-Za-z0-9])(%s)(?![A-Za-z0-9])'
                    % '|'.join(re.escape(v[2]) for v in sorted(al.values(), key=lambda v: -len(v[2]))), re.I)

    def aka(e):
        t = clean(e['t']).lower()
        out = []
        for a in e.get('al', []):
            a = clean(a.lstrip('='))
            if a.lower() != t and a not in out:
                out.append(a)
        return out

    n, nd = len(entries), len(docs)
    o = ['# Ruins of Time: Setting Archive', '']
    o.append('The complete Ruins of Time roleplaying setting as one Markdown file, prepared for AI assistants. '
             '%d topics from %d source documents. Website: %s' % (n, nd, SITE))
    o.append('')
    o.append('This file has two parts. **Part 1** is a guide written for the AI assistant: how to use the file, '
             'a summary of the setting, a glossary, and indexes. **Part 2** is the archive itself.')

    o += ['', '---', '', '# Part 1: Guide for the AI assistant', '']
    o += ['## 1.1 Your role', '']
    o.append('A person has given you this file so that you can help them with the Ruins of Time setting: answering '
             'lore questions, building characters, preparing game sessions, or writing in the setting. Treat Part 2 as '
             'the canon.')
    o.append('')
    o.append('- Answer from the text. Name the topic you drew on (for example: see "Dragon Shards"), and give its web '
             'page link if the person may want to read more.')
    o.append('- If the file does not cover something, say so plainly. You may then offer your own ideas that fit the '
             'setting, clearly labelled as invention rather than canon.')
    o.append('- Work out which era a question is about before answering (see 1.3). The same place can exist in both '
             'eras in very different forms, for example London in 1843 AD and Post London in 252 AC.')
    o.append('- The source text has spelling variants (Warforaged, Stonehiem, Britton for Britain, "Eminations") and '
             'occasional contradictions between documents. Treat variants as the same thing. Where topics disagree, '
             'say so and prefer the topic that is specifically about the subject.')
    o.append('- Rules material is for Dungeons & Dragons 5th Edition. This file gives setting-specific rules only; it '
             'does not reproduce the official rulebooks.')

    o += ['', '## 1.2 How this file is organised', '']
    o.append('- Part 2 contains %d source documents in a fixed order. Each begins with a heading of the form '
             '`# Document N of %d: NAME`.' % (nd, nd))
    o.append('- Each document contains topics. Every topic begins with a heading of the form `## Topic title`. '
             'Topic titles are unique across the whole file, so searching for `## ` followed by a title finds exactly '
             'one place. Headings inside a topic use `###` and `####`.')
    o.append('- Directly under each topic heading is a short block of labelled lines:')
    o.append('    - **Document** and **Era**: where the topic comes from and which era it describes.')
    o.append('    - **Category** and **Section**: how the website files it.')
    o.append('    - **Also known as**: other names used for the same thing elsewhere in the file.')
    o.append('    - **Related topics**: other topics this one mentions by name, in order of first mention. Each is the '
             'exact title of another `## ` heading. Follow these to gather context.')
    o.append('    - **Web page**: the topic on the website.')
    o.append('- These lines are repeated on every topic so that a single topic still makes sense if you were given '
             'only an excerpt of this file.')
    o.append('- Lists of `**Label:** value` lines are stat blocks or trait lists. Tables are Markdown tables.')
    o.append('- Subclass names carry a tag for the book that defines them: (PH) Player\'s Handbook, (XG) Xanathar\'s '
             'Guide to Everything, (TC) Tasha\'s Cauldron of Everything, (DM) Dungeon Master\'s Guide. (RT) and (TA) '
             'mark subclasses specific to this setting; their full rules are not in this file.')
    o.append('- Illustrations are not included. Campaign-specific game master material is deliberately left out.')
    o.append('- **Completeness check:** the file ends with the line `END OF ARCHIVE`, after topic %d of %d. If you '
             'cannot see that line, or can only see fragments, you have part of the file. Tell the person, and do '
             'not treat missing material as non-existent.' % (n, n))

    o += ['', '## 1.3 The setting in brief', '', PRIMER.strip()]

    o += ['', '## 1.4 Key terms', '']
    o += ['- **%s:** %s' % g for g in GLOSSARY]

    o += ['', '## 1.5 Where to look', '',
          '| Document | Era | Look here for |', '| --- | --- | --- |']
    o += ['| %d. %s | %s | %s |' % (i, d, era, cell(desc)) for i, (d, era, desc) in enumerate(docs, 1)]
    o += ['', 'Common starting points (each name is a topic title):', '']
    for q, ts in STARTS:
        bad = [t for t in ts if t not in titles]
        if bad:
            raise SystemExit('Starting point is not a topic title: %s' % bad)
        o.append('- %s: %s' % (q, ', '.join('"%s"' % t for t in ts)))

    o += ['', '## 1.6 Topic index', '',
          'Every topic in file order, with a one-line summary. Each title is the exact text of a `## ` heading in Part 2.']
    for i, (d, era, desc) in enumerate(docs, 1):
        o += ['', '**Document %d: %s** (%s; %d topics)' % (i, d, era, len(by_doc[d])), '']
        for e in by_doc[d]:
            s = clean(e.get('s'))
            o.append('- %s%s' % (clean(e['t']), ': ' + s if s else ''))

    o += ['', '## 1.7 Other names', '',
          'Names that differ from the title of the topic they refer to, alphabetically. Format: name → topic title.', '']
    names = sorted(((a, clean(e['t'])) for e in entries for a in aka(e)), key=lambda x: x[0].lower())
    o += ['- %s → %s' % x for x in names]

    o += ['', '---', '', '# Part 2: The archive']
    num = 0
    for i, (d, era, desc) in enumerate(docs, 1):
        o += ['', '---', '', '# Document %d of %d: %s' % (i, nd, d), '',
              'Era: %s. Topics: %d. %s' % (era, len(by_doc[d]), desc)]
        for e in by_doc[d]:
            num += 1
            o += ['', '## ' + clean(e['t']), '']
            o.append('- **Document:** %s (document %d of %d; topic %d of %d)' % (d, i, nd, num, n))
            o.append('- **Era:** ' + era)
            o.append('- **Category:** ' + cats[e['c']] + (' · **Section:** ' + clean(e['g']) if e.get('g') else ''))
            if aka(e):
                o.append('- **Also known as:** ' + ', '.join(aka(e)))
            rel = related(e, al, rx)
            if rel:
                o.append('- **Related topics:** ' + ', '.join(clean(by_id[r]['t']) for r in rel))
            o.append('- **Web page:** %s#%s' % (SITE, e['id']))
            for b in e['b']:
                o += ['', block(b)]

    o += ['', '---', '', 'END OF ARCHIVE']
    text = '\n'.join(o) + '\n'
    OUT.write_text(text, encoding='utf-8', newline='\n')
    front = text.index('# Part 2: The archive')
    print('%s: %d topics, %d documents, %d KB, about %d words (guide and indexes: about %d words)'
          % (OUT.name, n, nd, len(text.encode('utf-8')) // 1024, len(text.split()), len(text[:front].split())))


if __name__ == '__main__':
    main()
