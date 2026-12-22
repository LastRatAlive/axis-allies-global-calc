# Axis & Allies Global Calc & Rules

Battle odds and searchable rules for Axis & Allies Global 1940, 2nd Edition. One small container, no database, no accounts, and no internet needed once it is built.

- **Battle**: land and sea odds, chance of capture, average losses and likely survivors.
- **Raid**: strategic and tactical bombing raids.
- **Rules**: search your rulebook PDFs, browse them by section, and open the actual page. Global rules come first, since they replace their counterparts in each book.
- **Units**: cost, attack, defense and move for every unit.

![Land battle on a computer: units for each side on the left, odds and likely endings on the right](docs/battle-desktop.png)

<img src="docs/battle-phone.png" width="300" alt="Sea battle on a phone, with the odds pinned above the unit list">

This is an unofficial fan project, not affiliated with or endorsed by Hasbro or Renegade Game Studios. It includes no rulebooks: supply your own copies.

## Run it

```bash
docker compose up -d --build
```

Then open `http://<server>:8080`. To use another port, put `HOST_PORT=80` (for example) in a `.env` file next to `compose.yaml`.

## Add the rulebooks

Put PDFs in the `rules` folder and reload the Rules tab. No restart needed. File names become the titles players see. The files must be readable by everyone (`chmod a+r rules/*.pdf`).

PDFs in `rules` are ignored by git on purpose: they are copyrighted, so copy them to the server separately. A scan without a text layer can be read but not searched; run it through OCR first.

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
