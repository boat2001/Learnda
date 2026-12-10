# Ghana pre-tertiary schools

`ghana_schools.csv` lists 10,813 KG, primary, JHS, SHS and TVET schools in Ghana, each placed in its region and district.
It was compiled on 2026-12-09 from the public sources below.

**It is not the complete national register.** The Ministry of Education does not publish its full school list. EMIS releases
it on request (https://home.moegh.com/request_data.php, with a signed letter). Use this file to suggest schools, for example
in a school picker. Do not use it as the authority on which schools exist.

## Sources

| Source | What it gives | Records |
| --- | --- | --- |
| MoE EMIS census tracker, home.moegh.com/outstanding_schools.php, CSV export for 2024/25 and 2025/26 | EMIS code, name, region, district, level group, public/private, private registration status | 7,248 codes |
| GES list of public SHS, hosted by the National Teaching Council (ntc.gov.gh, Dec 2021 PDF) | All 721 public SHS: town, gender, day/boarding, GES email | 721 |
| OpenStreetMap Ghana extract (Geofabrik, 2026-12-08) | Name, coordinates, sometimes ownership | 3,916 named schools used |
| NaSIA list via Graphic Online, 14 Oct 2021 | Schools licensed to run Cambridge (CAIE), and schools named as claiming it without a licence | 16 + 19 names |
| MoE district boundaries (home.moegh.com/data/...gha_admin2.geojson) and the region/district codes in its dashboard | Places OSM points in districts; official names and codes | 260 districts |

The EMIS tracker lists only schools that had not yet submitted that year's census. Many schools appear in it, but not all.

## Columns

- `id`: our stable id within this build (`gh-00001`). Ids are reassigned if the file is rebuilt.
- `region`, `district`: official MoE names. `region_code`, `district_code`: MoE codes.
  - `district_code` is blank for 98 schools whose source gives a pre-split district (such as New Juaben or Obuasi Municipal) that cannot be resolved without guessing.
- `levels`: KG, Primary, JHS, SHS or TVET, separated by `;`. These come from the EMIS level and from words in the school name.
  - Blank for 11% of schools.
  - A "Basic school" is assumed to cover KG, Primary and JHS.
- `level_group`: `basic`, `shs` or `tvet`.
- `ownership`: `public` or `private`. Blank for 24% of schools, mostly ones found only in OSM.
- `private_registration`: whether EMIS records the private school as registered (`registered` or `not_registered`). Internal use only: don't show it to learners.
- `curriculum`, `curriculum_basis`:
  - Public schools follow the GES/NaCCA curriculum (`public_school`).
  - For private schools, GES/NaCCA is an assumption (`assumed_private`, `assumed_unknown_ownership`). Most Ghanaian private schools sit the BECE and WASSCE.
  - `cambridge` is set only from the NaSIA list. `nasia_licensed_2021` means licensed; `school_claims_nasia_2021` means named as claiming Cambridge without a licence.
- `international_name`: the name contains "International", "British" or similar. This is only a hint: many GES schools use these words.
- `gender`, `residency`, `town`, `ges_email`: public SHS only.
- `emis_code`: may hold two codes separated by `;`, because EMIS lists some schools under both an old and a new code.
- `lat`, `lon`, `osm_id`: OSM schools only (33% of records).
- `sources`: which sources the record came from.

## Licensing

- **OpenStreetMap data is © OpenStreetMap contributors, under the ODbL.** If we publish or share a database built from it,
  we must credit OpenStreetMap and offer that database under the ODbL. Records whose `sources` include `osm` are the OSM-derived ones,
  so they can be separated out if needed.
- The other sources are public government records. Do not republish NaCCA, MoE or WAEC documents themselves.

## Rebuild

```
python -m pip install shapely
python build_schools.py sources <output-folder>
```

To refresh the OSM data, download `https://download.geofabrik.de/africa/ghana-latest.osm.pbf` and re-extract the
`amenity=school|kindergarten` features into `sources/osm_schools_<date>.json`. Use `pyosmium` with node locations to
get way centroids. Do not use the public Overpass API: it blocks this network.
