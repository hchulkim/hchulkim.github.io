# travelmap: a Quarto extension

Interactive map of the places you have been (trips, talks, fieldwork) drawn from a
plain CSV you can edit in Excel or Google Sheets. One dot per city; dot size = number
of rows for that city; colour = type. Includes region views, year and type filters,
hover tooltips, click-through links and a list of every row. HTML output only.

## Install

```bash
quarto add hchulkim/quarto-travelmap   # once published as its own repo
```

(In this site it lives at `_extensions/hchulkim/travelmap/`.)

## Use

```markdown
---
resources:
  - trips.csv        # so Quarto copies the CSV to the site
---

{{< travelmap data="trips.csv" >}}
```

### CSV columns

| column  | required | example                     | notes |
|---------|----------|-----------------------------|-------|
| city    | yes      | Seoul                       | rows with the same city + country become one dot |
| lat     | yes      | 37.5665                     | right-click a place in Google Maps to copy lat, lon |
| lon     | yes      | 126.9780                    | rows without lat/lon are counted but not drawn |
| country | no       | South Korea                 | |
| date    | no       | 2025-06-02 (or just 2025)   | drives the year filter |
| type    | no       | Conference / Vacation       | colour + filter; empty = "Other" |
| note    | no       | NBER Summer Institute       | shown in the tooltip and list |
| link    | no       | photos.html#seoul           | clicking the dot opens it (relative to the page) |

### Options

| option    | default                                | meaning |
|-----------|----------------------------------------|---------|
| `data`    | (required)                             | path/URL of the CSV |
| `unit`    | `visit`                                | word for one row: "12 visits", "3 talks" |
| `colors`  | Tableau 10                             | fixed colours + legend order: `"Seminar:#4e79a7,Vacation:#f28e2b"` |
| `aliases` | none                                   | merge types (case-insensitive): `"seminar=Talk,conference=Talk"` |
| `regions` | `World,North America,Europe,East Asia` | view buttons; also `South America, Africa, Middle East, Southeast Asia, Oceania, Korea` |
| `labels`  | `15`                                   | how many cities are labelled in the World view (region views label all) |
| `filters` | `true`                                 | `false` hides the controls |
| `table`   | `true`                                 | `false` hides the "List of …" table |

Long shortcodes can span several lines.

## How it works

The shortcode writes a placeholder `<div>`; `travelmap.js` loads
[Observable Plot](https://observablehq.com/plot/), d3 and the
[world-atlas](https://github.com/topojson/world-atlas) outlines from jsDelivr in the
visitor's browser. No R/Python is needed at build time, so editing the CSV and
re-rendering is enough. Visitors need internet access for the CDN files.
