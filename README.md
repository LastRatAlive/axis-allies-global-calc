# Axis & Allies Global Calc & Rules

Battle odds and searchable rules for Axis & Allies Global 1940, 2nd Edition. One small container, no database, no accounts, and no internet needed once it is built.

- **Game:** a shared tracker for the game on the table. Everyone sees the same turn order, clocks, IPCs and purchases, with both boards played at once or one turn at a time. Mark what you captured and it works out income, liberations and bonuses. It also follows every factory and base, with bombing damage, repairs and new construction. It announces a win for either side once the cities or capitals have been held for a full round. Past turns can be changed, and everything after them is recalculated. Open `#tv` on a monitor for a full-screen view, or **Game stats** for round times, average turn times and income by round. Anyone who can open the app can make entries, so keep it on your own network. The game is saved in the `game` Docker volume.
- **Battle**: land and sea odds, chance of capture, average losses and likely survivors.
- **Raid**: strategic and tactical bombing raids.
- **Buy**: plan a purchase for any power. It tracks the IPCs left, how much your factories can build after damage, repairs, and new factories and bases, with recommended buys for each power. Research dice and the two technologies that change buying are there if you use them.
- **Rules**: drop in your rulebook PDFs and they become searchable automatically. Search them, browse by section, or open the actual page ([how it works](#how-the-rulebooks-become-searchable)). Global rules come first, since they replace their counterparts in each book.
- **Guides**: a page per power with its political rules and bonus income, linked to the rulebook pages, then strategy advice ([how to edit them](#edit-the-guides)).
- **Units**: cost, attack, defense and move for every unit.
- **Setup**: a tick-off checklist of every power's starting units for the combined Global game, with the changes the Global rules make to the box charts. Ticks stay on each player's device.

The shared game tracker, on a monitor by the board:

![Monitor view: Germany playing on the Europe board and the United States on the Pacific board, with clocks, Axis victory cities, bomb damage, and IPCs for every power and each side](docs/game-monitor.png)

And on a phone, for whoever's turn it is:

<img src="docs/game-turn.png" width="300" alt="Germany's turn on a phone: who is next, war buttons, IPCs to spend, and a damaged factory to repair"> <img src="docs/game-capture.png" width="300" alt="Ending Germany's turn: nearby territories to mark as captured, bonus income ticked from the map, and the total to collect">

The odds calculator:

![Land battle on a computer: units for each side on the left, odds and likely endings on the right](docs/battle-desktop.png)

<img src="docs/battle-phone.png" width="300" alt="Sea battle on a phone, with the odds pinned above the unit list">

The strategy guides, one per power. Each keeps what the rulebooks say apart from the advice:

<img src="docs/guides-list.png" width="620" alt="The Guides tab: Fundamentals, then all nine powers in turn order with their starting income">

<img src="docs/guide-rules.png" width="300" alt="Germany's guide on a phone: its political rules and bonus income, from the rulebooks"> <img src="docs/guide-strategy.png" width="300" alt="Germany's guide scrolled down: strategy advice, labelled as opinion, with turn 1 odds">

This is an unofficial fan project, not affiliated with or endorsed by Hasbro or Renegade Game Studios. It includes no rulebooks: supply your own copies.

## Run it

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose. Docker Desktop includes it.

### With the ready-made image

Make a folder with an empty `rules` folder inside it, and save this next to `rules` as `compose.yaml`:

```yaml
services:
  axis-allies-global-calc:
    image: ghcr.io/lastratalive/axis-allies-global-calc:latest
    container_name: axis-allies-global-calc
    ports:
      - "${HOST_PORT:-8080}:8080"
    volumes:
      - ./rules:/rules:ro
      - game:/data
    read_only: true
    tmpfs: [/tmp]
    init: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    restart: unless-stopped
volumes:
  game:
```

Then, from that folder:

```bash
docker compose up -d
```

The image is built for ordinary PCs and 64-bit ARM, such as a Raspberry Pi with a 64-bit system. It contains no rulebooks.

### Or build it yourself

Choose this if you want to change the app or edit the guides. You also need git.

```bash
git clone https://github.com/LastRatAlive/axis-allies-global-calc.git
cd axis-allies-global-calc
docker compose up -d --build
```

### Open it

Then open `http://<server>:8080`, or `http://localhost:8080` on the same computer. Everything works straight away except the Rules tab and the guides' page links, which need [your own rulebook PDFs](#add-the-rulebooks).

If you see "port is already allocated", something else is using 8080. Put `HOST_PORT=8090` (or any free port) in a file named `.env` next to `compose.yaml`, and run the `docker compose up` command again.

There is no login, and anyone who can open the app can change the game, so keep it on your home network rather than the open internet.

### Update it

From the same folder, with the ready-made image:

```bash
docker compose pull
docker compose up -d
```

Or, if you built it yourself:

```bash
git pull
docker compose up -d --build
```

Your rulebooks, settings and the game in progress are kept. Reload the page on every device afterwards. If you have edited the guides, git may ask you to commit or stash your changes first.

To stop the app, run `docker compose down`. Don't add `-v`: that deletes the saved games.

## Add the rulebooks

Put your PDFs in the `rules` folder and open the Rules tab. That's all: no restart, no converting, nothing to type in. File names become the titles players see, so `Europe 1940 Rulebook.pdf` shows up as "Europe 1940 Rulebook".

The files must be readable by everyone (`chmod a+r rules/*.pdf`). Git ignores them on purpose, because they are copyrighted, so copy them to the server separately.

### How the rulebooks become searchable

When the app starts, and whenever the files in `rules` change, it does this for each PDF:

1. **Reads the text.** `pdftotext` pulls out the text already stored in the PDF, page by page.
2. **Finds the headings.** Lines that look like titles, such as "Scramble" or "Kamikaze Strikes", mark where each section starts. Banners in capitals, such as "ORDER OF PLAY", become chapters. Together they make the table of contents.
3. **Splits it into short passages.** Each is a few paragraphs at most, and remembers its book, section and page number.
4. **Builds a word index.** It is kept in memory and rebuilt from the PDFs, so there is no database to look after.

When a player searches:

- **Table talk works.** "aa gun" finds AAA, "sbr" finds bombing raids and "factory" finds industrial complexes. Plurals and half-typed words match too.
- **The best matches come first.** Rare words count for more than common ones, and a match in a section title counts extra.
- **Global rules lead when they fit the question**, since they replace their counterparts in each book. A rule printed in both books is usually shown once, with a pointer to the other copy.
- **Results are the rulebook's own words**, not a summary. **Open page** shows a picture of the real page, with its diagrams and charts.

Everything happens on your server. The PDFs aren't uploaded anywhere, and no AI service is involved.

### If a book can't be searched

The app reads text; it does not do OCR. If a PDF is only pictures of pages, players can still flip through it, and the Rules tab says it can't be searched. Run it through an OCR tool such as [OCRmyPDF](https://github.com/ocrmypdf/OCRmyPDF) first, then put the new file in `rules`.

Headings are worked out from how the text looks, so an unusual layout can produce an odd section title or paragraph break. The real page is always one tap away.

## Edit the guides

Each guide is a text file in `guides`, listed in file name order. Change one, reload the page, and players see it. With Docker there's no need to rebuild. This needs the build-it-yourself setup, because the ready-made image has the guides built in.

```
# Germany
Axis. Moves 1st. Starts with 30 IPCs.

## Your rules
- You start at war with France. [[Europe 37]]

---

## The plan
Take **Paris** first. See [this thread](https://example.com).
```

Everything above the `---` is shown as coming from the rulebooks, and everything below it as opinion. `[[Europe 37]]` becomes a button that opens page 37 of the PDF whose name starts with "Europe". Only headings, bullets, paragraphs, bold and links are supported.

The rules parts were written from the 2nd Edition rulebooks. The strategy parts are advice, summarised in our own words from the community sources linked at the end of each guide. Percentages come from this app's calculator.

## A nice name on your network

In AdGuard Home, go to Filters, then DNS rewrites, and point a name such as `axis.home.arpa` at the server's IP address. DNS only maps the name to an IP, not a port, so either set `HOST_PORT=80` or put the app behind your reverse proxy. Without one of those, players type `http://axis.home.arpa:8080`.

Players must be on your Wi-Fi and using AdGuard for DNS. If a phone can't find the name, check for a VPN, iCloud Private Relay or a custom Private DNS setting.

## How the odds work

Each battle is simulated 20,000 times on the player's own device, so results are good to about one percentage point. The rules come from the Europe 1940 2nd Edition rulebook and its October 2021 FAQ.

Not modelled: research and development upgrades, kamikaze strikes, and planes lost afterwards because they had nowhere to land. Attackers fight to the end unless you set a retreat round, except at sea, where they withdraw once they can no longer hit anything.

## Development

Needs Node 22 or later and poppler (`pdftotext`, `pdfinfo`, `pdftoppm`). There are no npm dependencies.

```bash
npm test
npm start
```

## License

The code is under the [MIT License](LICENSE). It does not cover the rulebooks or the Axis & Allies name, which belong to their owners.
