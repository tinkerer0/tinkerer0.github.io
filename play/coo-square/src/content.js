// Coo Square content that grows with updates: the rare pigeons of each map and the decor that
// brings them (광장 가꾸기). IDs never change (saves keep them).
//
// Adding a rare pigeon (see README "콘텐츠 추가"):
//   1. an entry in RARES: map, tier, and either an `eff` (one of EFFECTS, per level) or an ability
//      coded in rules.js; `decor` names the decor that brings it (none: it comes by itself)
//   2. its look in pigeon-art.js LOOKS (palette + shape flags)
//   3. its name and one-line effect in text.js (id, id + 'S'), Korean and English
// Adding a decor: the rare's `decor` here (or a SMALL_DECOR entry: no rare), its art in dot3d/decor3d.js DECOR_ART, its spot in the
// map builder (api.decorAt), its name in text.js, and its id in maps.js DECOR_SHEET (icons).
// Adding a map: meta.js MAPS, a builder in dot3d/maps.js, its rares and decor here.

// tier: how rare (meta.js TIERS: rare, epic, legend, myth)
// eff: a plain stat effect, per level: { k: EFFECTS key, per }
// stat: walking / eating stats when not the defaults (speed 70, eatTime 0.5, eatRadius 7, bite 1)
// ability: a behaviour coded in rules.js
export const RARES = [
  // 광장
  { id: 'crowned', map: 'plaza', tier: 'rare' }, // 3+ together eat faster (every own pigeon)
  { id: 'featherfoot', map: 'plaza', tier: 'rare', stat: { speed: 96 } }, // every pigeon walks faster
  { id: 'fantail', map: 'plaza', tier: 'rare', decor: 'dovecote', stat: { speed: 66 } }, // an emptied pile brings more bread
  { id: 'silver', map: 'plaza', tier: 'epic', decor: 'birdbath', stat: { speed: 74 } }, // everyone eats 6% faster per level
  { id: 'nun', map: 'plaza', tier: 'rare', decor: 'wishingwell', eff: { k: 'visit', per: 0.08 } },
  { id: 'owl', map: 'plaza', tier: 'epic', decor: 'popcorncart', eff: { k: 'critter', per: 0.12 }, stat: { speed: 62 } },
  // 공원
  { id: 'bully', map: 'park', tier: 'rare', stat: { speed: 88, eatTime: 0.55 }, ability: 'shoo' }, // chases rivals off; Lv2+ they drop bread
  { id: 'herald', map: 'park', tier: 'rare', stat: { speed: 66, eatTime: 0.6 }, ability: 'call' }, // calls guest pigeons
  { id: 'pink', map: 'park', tier: 'epic', decor: 'flowerbed' }, // +10% bread per toss per level
  { id: 'flower', map: 'park', tier: 'legend', decor: 'rosearch' }, // a pile of bread every 20 s (sooner each level)
  { id: 'frillback', map: 'park', tier: 'rare', decor: 'gazebo', eff: { k: 'walk', per: 0.05 } },
  { id: 'sakura', map: 'park', tier: 'epic', decor: 'cherrytree', eff: { k: 'toss', per: 0.08 } },
  // 시장
  { id: 'pouter', map: 'market', tier: 'rare', stat: { speed: 60, eatTime: 0.6, eatRadius: 22, bite: 5 }, ability: 'gulp' }, // swallows a patch now and then
  { id: 'hen', map: 'market', tier: 'rare', decor: 'henhouse', stat: { speed: 50, eatTime: 0.7 }, ability: 'egg' }, // lays eggs that hatch chicks; Lv3+ twins
  { id: 'jacobin', map: 'market', tier: 'epic', decor: 'fruitcart', stat: { speed: 68 } }, // every crumb worth +10% per level
  { id: 'trumpeter', map: 'market', tier: 'rare', decor: 'breadstand', eff: { k: 'feeder', per: 0.06 } },
  { id: 'magpie', map: 'market', tier: 'epic', decor: 'flowerbuckets', eff: { k: 'stay', per: 0.1 } },
  { id: 'helmet', map: 'market', tier: 'legend', decor: 'handpump', eff: { k: 'value', per: 0.12 } },
  // 역
  { id: 'golden', map: 'station', tier: 'rare', ability: 'gild' }, // turns crumbs gold; Lv3+ ×10
  { id: 'night', map: 'station', tier: 'legend', decor: 'streetclock', stat: { speed: 76 } }, // gold crumbs worth ×1.5, +0.5 per level
  { id: 'rainbow', map: 'station', tier: 'myth', decor: 'smallfountain', stat: { speed: 80, eatTime: 0.45 } }, // every crumb worth ×2, +0.5 per level
  { id: 'swallow', map: 'station', tier: 'rare', decor: 'newsstand', eff: { k: 'eat', per: 0.05 }, stat: { speed: 84 } },
  { id: 'archangel', map: 'station', tier: 'epic', decor: 'luggagecart', eff: { k: 'gold', per: 0.3 } },
  { id: 'ice', map: 'station', tier: 'legend', decor: 'phonebooth', eff: { k: 'value', per: 0.15 } },
  // 해변 (2026-12-13: maps 5–8)
  { id: 'seafoam', map: 'beach', tier: 'rare', eff: { k: 'walk', per: 0.05 }, stat: { speed: 82 } },
  { id: 'sandy', map: 'beach', tier: 'rare', eff: { k: 'eat', per: 0.05 } },
  { id: 'surfer', map: 'beach', tier: 'rare', decor: 'lifeguard', eff: { k: 'stay', per: 0.1 }, stat: { speed: 88 } },
  { id: 'coral', map: 'beach', tier: 'epic', decor: 'sandcastle', eff: { k: 'toss', per: 0.1 } },
  { id: 'pearl', map: 'beach', tier: 'epic', decor: 'beachhut', eff: { k: 'visit', per: 0.1 } },
  { id: 'sunny', map: 'beach', tier: 'legend', decor: 'icecream', eff: { k: 'value', per: 0.15 } },
  // 겨울 공원
  { id: 'snowy', map: 'winter', tier: 'rare', eff: { k: 'critter', per: 0.12 } },
  { id: 'frost', map: 'winter', tier: 'rare', eff: { k: 'feeder', per: 0.06 }, stat: { speed: 64 } },
  { id: 'scarf', map: 'winter', tier: 'rare', decor: 'snowman', eff: { k: 'eat', per: 0.06 } },
  { id: 'pinecone', map: 'winter', tier: 'epic', decor: 'xmastree', eff: { k: 'toss', per: 0.1 } },
  { id: 'cocoa', map: 'winter', tier: 'epic', decor: 'cocoastand', eff: { k: 'gold', per: 0.3 } },
  { id: 'aurora', map: 'winter', tier: 'legend', decor: 'igloo', eff: { k: 'value', per: 0.15 }, stat: { speed: 78 } },
  // 놀이공원
  { id: 'clown', map: 'funfair', tier: 'rare', eff: { k: 'stay', per: 0.1 } },
  { id: 'confetti', map: 'funfair', tier: 'rare', eff: { k: 'toss', per: 0.08 } },
  { id: 'ribbon', map: 'funfair', tier: 'rare', decor: 'balloonstall', eff: { k: 'visit', per: 0.08 } },
  { id: 'teacup', map: 'funfair', tier: 'epic', decor: 'teacups', eff: { k: 'walk', per: 0.06 }, stat: { speed: 60 } },
  { id: 'candy', map: 'funfair', tier: 'epic', decor: 'cottoncandy', eff: { k: 'value', per: 0.12 } },
  { id: 'star', map: 'funfair', tier: 'legend', decor: 'ringtoss', eff: { k: 'gold', per: 0.4 }, stat: { speed: 80 } },
  // 야시장
  { id: 'lantern', map: 'nightmarket', tier: 'rare', eff: { k: 'feeder', per: 0.06 } },
  { id: 'dusk', map: 'nightmarket', tier: 'rare', eff: { k: 'critter', per: 0.12 }, stat: { speed: 76 } },
  { id: 'dumpling', map: 'nightmarket', tier: 'epic', decor: 'dumplingstall', eff: { k: 'eat', per: 0.06 }, stat: { speed: 58 } },
  { id: 'goldfish', map: 'nightmarket', tier: 'epic', decor: 'fishscoop', eff: { k: 'gold', per: 0.4 } },
  { id: 'firefly', map: 'nightmarket', tier: 'legend', decor: 'lanterngate', eff: { k: 'visit', per: 0.12 }, stat: { speed: 84 } },
  { id: 'dragon', map: 'nightmarket', tier: 'myth', decor: 'skewerstall', eff: { k: 'value', per: 0.25 }, stat: { speed: 80 } },
];

// plain stat effects a rare can have (meta.js roundStats folds them; per level)
// visit: rare visitors come sooner · stay: they stay longer · critter: cats and dogs come less
// often · feeder: bought feeders throw sooner · walk / eat: every pigeon walks / eats faster ·
// toss: more bread per toss · value: every crumb worth more · gold: gold crumbs worth more
export const EFFECTS = ['visit', 'stay', 'critter', 'feeder', 'walk', 'eat', 'toss', 'value', 'gold'];

// each decor and the rare it brings, in map order
// small decor that brings no rare (2026-12-13): more to buy, more pigeons (every decor adds to the flock)
export const SMALL_DECOR = [
  { id: 'flowerpots', map: 'plaza' },
  { id: 'bikerack', map: 'plaza' },
  { id: 'signpost', map: 'plaza' },
  { id: 'mailbox', map: 'plaza' },
  { id: 'picnic', map: 'park' },
  { id: 'birdfeeder', map: 'park' },
  { id: 'tulips', map: 'park' },
  { id: 'stump', map: 'park' },
  { id: 'sacks', map: 'market' },
  { id: 'barrels', map: 'market' },
  { id: 'baskets', map: 'market' },
  { id: 'scale', map: 'market' },
  { id: 'timetable', map: 'station' },
  { id: 'suitcases', map: 'station' },
  { id: 'coffeecart', map: 'station' },
  { id: 'routemap', map: 'station' },
  { id: 'surfboards', map: 'beach' },
  { id: 'shells', map: 'beach' },
  { id: 'sandbucket', map: 'beach' },
  { id: 'deckchair', map: 'beach' },
  { id: 'sledge', map: 'winter' },
  { id: 'snowballs', map: 'winter' },
  { id: 'skis', map: 'winter' },
  { id: 'snowshovel', map: 'winter' },
  { id: 'ticketbooth', map: 'funfair' },
  { id: 'giftboxes', map: 'funfair' },
  { id: 'flagpole', map: 'funfair' },
  { id: 'stripelamp', map: 'funfair' },
  { id: 'stools', map: 'nightmarket' },
  { id: 'neonsign', map: 'nightmarket' },
  { id: 'drinkcrates', map: 'nightmarket' },
  { id: 'paperlanterns', map: 'nightmarket' },
];
export const DECOR = [...RARES.filter((r) => r.decor).map((r) => ({ id: r.decor, map: r.map, rare: r.id })), ...SMALL_DECOR.map((d) => ({ ...d, rare: null }))];

// the aviary (새장, 2026-12-13 Jinwoo): a sky garden where every caught rare lives. Its decor is
// bought with bread, cheapest first; the last ones are the long goal (very dear, the grandest art)
export const AVIARY_DECOR = ['flowerhill', 'tieredbath', 'starlamps', 'cloudswing', 'windmill', 'rainbowarch', 'skyfountain', 'skygazebo', 'goldstatue', 'waterfall', 'skybridge', 'hotairballoon', 'crystaltree', 'belltower', 'moongate', 'observatory', 'phoenixnest', 'skylighthouse', 'goldenloft', 'carousel', 'greenhouse', 'skywhale', 'stargarden', 'skytrain', 'airship', 'skycastle'];
