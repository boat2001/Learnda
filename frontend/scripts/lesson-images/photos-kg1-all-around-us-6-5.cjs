// Real photos for KG1 All Around Us 6.5 "Parts of a Plant".
// Downloads each photo, re-encodes it as a small WebP (under 100 KB, any
// embedded data stripped) and writes photos.json with the credit CC BY needs.
// Found through Openverse; licences checked on each Flickr page on
// 2026-12-15 (all CC BY 2.0). Titles and creators are as the photographer gave them.
// Usage (from frontend/): node scripts/lesson-images/photos-kg1-all-around-us-6-5.cjs
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const OUT = path.join(__dirname, '..', '..', 'public', 'lesson-images', 'k12', 'kg1-all-around-us', 'photos');
const LICENSE = { name: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/' };
const RTB = 'H. Holmes / RTB (rtb_cgiar)';

const PHOTOS = [
  ['plant-in-pot-roots', '9: Uprooted plant ready to be plated', 'fra-NCIS',
    'https://www.flickr.com/photos/94837166@N00/4945357350', 'https://live.staticflickr.com/4127/4945357350_82e02f6d39_b.jpg'],
  ['uprooted-plant', 'Nettle', 'rawdonfox',
    'https://www.flickr.com/photos/34739556@N04/14900201915', 'https://live.staticflickr.com/3889/14900201915_5d5220ffe4_b.jpg'],
  ['pepper-plant', "Chili 'Candle Light' (7)", 'blumenbiene',
    'https://www.flickr.com/photos/47439717@N05/20684980006', 'https://live.staticflickr.com/772/20684980006_c7f4f6708b_b.jpg'],
  ['hanging-leaf', 'Tiny green leaf close-up with a blurry background', 'Ivan Radic',
    'https://www.flickr.com/photos/26344495@N05/51404542705', 'https://live.staticflickr.com/65535/51404542705_60e5258e7f_b.jpg'],
  ['cassava-roots', 'Freshly harvested cassava in Mkuranga district, Tanzania', RTB,
    'https://www.flickr.com/photos/129099219@N03/33324351101', 'https://live.staticflickr.com/768/33324351101_428df3df41_b.jpg'],
  ['cassava-in-hands', 'Harvesting cassava in Mkuranga district, Tanzania', RTB,
    'https://www.flickr.com/photos/129099219@N03/33452327455', 'https://live.staticflickr.com/621/33452327455_db43506920_b.jpg'],
  ['pulling-cassava', 'Harvesting cassava in Mkuranga, Tanzania', RTB,
    'https://www.flickr.com/photos/129099219@N03/33069145170', 'https://live.staticflickr.com/2936/33069145170_c539363670_b.jpg'],
  ['mango-tree', 'mango tree', 'robert and fabienne',
    'https://www.flickr.com/photos/50445916@N00/227084493', 'https://live.staticflickr.com/77/227084493_d682d8a266_b.jpg'],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = {};
  for (const [name, title, creator, page, src] of PHOTOS) {
    const res = await fetch(src, { headers: { 'User-Agent': 'learnda-content-tool' } });
    if (!res.ok) throw new Error(`${res.status} ${src}`);
    const input = Buffer.from(await res.arrayBuffer());
    const file = path.join(OUT, `${name}.webp`);
    for (const quality of [70, 60, 50]) {
      await sharp(input).rotate().resize({ width: 800, withoutEnlargement: true }).webp({ quality }).toFile(file);
      if (fs.statSync(file).size < 100 * 1024) break;
    }
    manifest[name] = {
      image_url: `/lesson-images/k12/kg1-all-around-us/photos/${name}.webp`,
      credit: `“${title}” by ${creator}, ${LICENSE.name}`,
      credit_url: page,
      license_url: LICENSE.url,
    };
    console.log(name, Math.round(fs.statSync(file).size / 1024), 'KB');
  }
  fs.writeFileSync(path.join(OUT, 'photos.json'), `${JSON.stringify(manifest, null, 2)}\n`);
})();
