"""Build a compact IMDb lookup for individual use with the current XMLTV guide."""

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import re
import unicodedata
from xml.etree.ElementTree import iterparse

KINDS = {
    "movie": "Film", "tvMovie": "Film", "short": "Film", "tvShort": "Film",
    "tvSeries": "Serie", "tvMiniSeries": "Serie", "tvEpisode": "Folge", "tvSpecial": "Sendung",
}


def title_key(value):
    value = unicodedata.normalize("NFKD", value).lower().replace("ß", "ss")
    value = "".join(char for char in value if not unicodedata.category(char).startswith("M"))
    return " ".join("".join(char if char.isalnum() else " " for char in value).split())


def rows(file):
    with gzip.open(file, "rt", encoding="utf-8") as source:
        next(source)
        for line in source:
            yield line.rstrip("\n").split("\t")


def programs(source):
    titles = set()
    ids = set()
    episodes = set()
    with gzip.open(source, "rb") as xml:
        for _, node in iterparse(xml):
            if node.tag != "programme":
                continue
            title = node.findtext("title")
            if title:
                titles.add(title_key(title))
            for url in node.findall("url"):
                match = re.search(r"imdb\.com/title/(tt\d+)", url.text or "")
                if match:
                    ids.add(match[1])
            for episode in node.findall("episode-num"):
                value = episode.text if episode.get("system") == "onscreen" else None
                match = re.fullmatch(r"S(\d+)E(\d+)", value or "", re.I)
                if match:
                    season, number = map(int, match.groups())
                    episodes.add((title_key(title or ""), f"S{season}E{number}"))
            node.clear()
    return titles, ids, episodes


def build(args):
    titles, direct_ids, episode_keys = programs(args.guide)
    aliases = defaultdict(set)
    if args.akas:
        for entry in rows(args.akas):
            if entry[3] not in {"DE", "AT", "CH"} and entry[4] != "de":
                continue
            name = title_key(entry[2])
            if name in titles:
                aliases[entry[0]].add(name)

    candidates = {}
    names_by_id = {}
    for entry in rows(args.basics):
        imdb_id, kind, primary, original, adult, year = entry[:6]
        if adult != "0" or kind not in KINDS:
            continue
        names = set(aliases.get(imdb_id, ()))
        if kind != "tvEpisode":
            for title in (primary, original):
                name = title_key(title)
                if name in titles:
                    names.add(name)
        if names or imdb_id in direct_ids:
            names_by_id[imdb_id] = names
            candidates[imdb_id] = KINDS[kind], int(year) if year.isdigit() else None

    wanted_episodes = {}
    for episode_id, parent, season, episode in rows(args.episodes):
        if parent not in candidates or not (season.isdigit() and episode.isdigit()):
            continue
        key = f"S{int(season)}E{int(episode)}"
        if any((name, key) in episode_keys for name in names_by_id[parent]):
            wanted_episodes[episode_id] = parent + ":" + key

    ratings = {}
    for imdb_id, score, votes in rows(args.ratings):
        if imdb_id in candidates or imdb_id in wanted_episodes:
            ratings[imdb_id] = float(score)

    by_title = defaultdict(list)
    for imdb_id, (kind, year) in candidates.items():
        if kind == "Folge":
            continue
        for title in names_by_id[imdb_id]:
            by_title[title].append([imdb_id, ratings.get(imdb_id), kind, year])
    index = {
        "updated": datetime.fromtimestamp(args.ratings.stat().st_mtime, timezone.utc).isoformat(),
        "ids": {imdb_id: [ratings[imdb_id], candidates[imdb_id][0]] for imdb_id in sorted(direct_ids & ratings.keys() & candidates.keys())},
        "titles": {name: matches for name, matches in sorted(by_title.items()) if any(match[1] is not None for match in matches)},
        "episodes": {key: [imdb_id, ratings[imdb_id]] for imdb_id, key in wanted_episodes.items() if imdb_id in ratings},
    }
    args.output.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(titles)} EPG-Titel, {len(index['titles'])} IMDb-Titelgruppen, "
          f"{len(index['ids'])} direkte Treffer, {len(index['episodes'])} Folgen.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for flag in ("guide", "basics", "episodes", "ratings", "output"):
        parser.add_argument("--" + flag, required=True, type=Path)
    parser.add_argument("--akas", type=Path)
    build(parser.parse_args())
