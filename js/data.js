// LONG THAW: ON FOOT - all content and balance numbers. No logic here.
// Numbers are game numbers; "science" lines describe the real idea behind a thing.

export const TRACKS = {
  heat:     { name: 'Heat',     unit: '\u00b0C', reads: 'Surface temperature', color: '#e8774a', weight: 1 },
  pressure: { name: 'Pressure', unit: 'kPa', reads: 'Air pressure', color: '#d9b45b', weight: 1 },
  oxygen:   { name: 'Oxygen',   unit: '%', reads: 'Oxygen in the air', color: '#6fb7e0', weight: 1.2 },
  biomass:  { name: 'Biomass',  unit: 'g/m\u00b2', reads: 'Living matter', color: '#7fc06a', weight: 1.5 },
};
// shared geometry: builds use x,z centre, y = base (for pods y = top of the floor), three.js rotation.y = ry
export const POD = { size: 6, h: 3.2, wall: 0.2, doorW: 1.7, doorH: 2.4, slab: 0.3 };
export const LANDER = { size: 4.4, h: 2.9 };   // 'lander' is an enterable room like a pod, open doorway on local +z

const I = (name, kind, color, stack, blurb, x) => ({ name, kind, color, stack, blurb, ...x });
export const ITEMS = {
  iron:      I('Iron', 'mineral', '#8c6a5a', 5, 'Everywhere. The bones of everything you build.'),
  magnesium: I('Magnesium', 'mineral', '#c9c6bd', 5, 'Light pale metal, common on the plains.'),
  silicon:   I('Silicon', 'mineral', '#6d7785', 5, 'Dark glassy lumps. For panels and circuits.'),
  titanium:  I('Titanium', 'mineral', '#a9b3ba', 5, 'Strong, light, and it never rusts.'),
  ice:       I('Ice', 'mineral', '#bfe6f2', 5, 'Melt it to drink, split it to breathe.'),
  cobalt:    I('Cobalt', 'mineral', '#3f63c9', 5, 'Deep blue ore. Used in tanks and magnets.'),
  aluminium: I('Aluminium', 'mineral', '#dfe5ea', 5, 'Bright metal found towards the ice.'),
  sulfur:    I('Sulfur', 'mineral', '#e0c63a', 5, 'Yellow crust near old volcanoes.'),
  iridium:   I('Iridium', 'mineral', '#e0553f', 5, 'Dense red-tinged ore, laid bare in canyons.'),
  uranium:   I('Uranium', 'mineral', '#7ed957', 5, 'Glows faintly. Look inside craters.'),
  osmium:    I('Osmium', 'mineral', '#5a7fa8', 5, 'The densest metal there is. Far out on the ice.'),
  zeolite:   I('Zeolite', 'mineral', '#e6c9b0', 5, 'Spongy volcanic crystal that traps gases.'),
  chip:      I('Blueprint Chip', 'chip', '#5fc6b0', 5, 'Locked data from a wreck. Read it at a Decoder.'),

  water:  I('Water Flask', 'food', '#58b4e8', 5, 'Restores water.', { water: 45 }),
  ration: I('Ration Bar', 'food', '#c98f4e', 5, 'Dry, but it keeps. Restores food.', { food: 45 }),
  beans:  I('Dwarf Beans', 'food', '#6fae4a', 5, 'Fresh from the Grow Tray.', { food: 40, water: 5 }),
  gourd:  I('Red Gourd', 'food', '#d8603a', 5, 'Heavy, sweet and juicy.', { food: 75, water: 25 }),
  o2cap:  I('Air Canister', 'food', '#dfeef5', 5, 'One big breath: refills 60 s of oxygen.', { o2: 60 }),

  cloth:   I('Tough Cloth', 'part', '#b9a78a', 5, 'Woven basalt fibre. Bags, boots, suits.'),
  circuit: I('Circuit', 'part', '#3f9c7a', 5, 'Silicon logic for clever machines.'),
  alloy:   I('Super Alloy', 'part', '#cfd6de', 5, 'Six metals melted into one strong plate.'),
  culture: I('Microbe Culture', 'part', '#9fc653', 5, 'Hardy bacteria that start new soil.'),
  mulch:   I('Mulch', 'part', '#6b4e32', 5, 'Rich plant food made from microbes and sulfur.'),
  irrod:   I('Iridium Rod', 'part', '#f07a5e', 5, 'Takes heat that would melt steel.'),
  urod:    I('Uranium Rod', 'part', '#a6f070', 5, 'Years of power in a finger of metal.'),
  engine:  I('Rocket Engine', 'part', '#e9e2d2', 2, 'Enough push to leave this world.'),
  core:    I('Pulse Core', 'part', '#8f7bf0', 3, 'Osmium and zeolite, humming quietly.'),

  beanseed:  I('Bean Seeds', 'seed', '#b7a05c', 5, 'For a Grow Tray.'),
  spores:    I('Lichen Spores', 'seed', '#b8c77a', 5, 'Toughest life there is.'),
  mossspore: I('Moss Spores', 'seed', '#5f9a49', 5, 'Loves rain and bare stone.'),
  grassseed: I('Grass Seed', 'seed', '#9cc65a', 5, 'Holds young soil together.'),
  flowerseed:I('Flower Seed', 'seed', '#e58fc0', 5, 'Colour, at last.'),
  treeseed:  I('Tree Seed', 'seed', '#7a5a34', 5, 'A forest in your palm.'),
  larva:     I('Larvae', 'seed', '#f0dfa0', 5, 'Future bees and butterflies.'),
  roe:       I('Fish Roe', 'seed', '#f29a5c', 5, 'A thousand tiny swimmers.'),
  embryo:    I('Animal Embryo', 'seed', '#e9c3a8', 5, 'Asleep since the ship left home.'),

  sat_mirror: I('Sun Mirror', 'rocket', '#ffd98a', 1, 'Orbiting mirror. Heat gain +100% each, up to 3.'),
  sat_shield: I('Magnetic Shield', 'rocket', '#8fa8ff', 1, 'Guards the new air. Pressure gain +100% each, up to 3.'),
  sat_algae:  I('Algae Drop', 'rocket', '#74d6b0', 1, 'Seeds every pool from orbit. Oxygen gain +100% each, up to 3.'),
  sat_seed:   I('Seed Drop', 'rocket', '#a9d86a', 1, 'Rains seeds on the planet. Biomass gain +100% each, up to 3.'),
  sat_lure:   I('Meteor Lure', 'rocket', '#ff9d6b', 1, 'Pulls a shower of rare rocks down around you.'),
};
export const SATS = {
  sat_mirror: { track: 'heat', max: 3 }, sat_shield: { track: 'pressure', max: 3 },
  sat_algae: { track: 'oxygen', max: 3 }, sat_seed: { track: 'biomass', max: 3 }, sat_lure: { meteor: true, max: 99 },
};

// Upgrades: made once at the Workbench, they improve a whole family of machines for good. gain adds up within a family; all counts for every track
export const TECH = {
  techsuit: { name: 'Recycling Suit', glyph: 'tank', gain: { air: 0.25 }, blurb: 'Your suit scrubs its own air. Every tank lasts a quarter longer.' },
  techpow1: { name: 'Better Wiring', glyph: 'power', gain: { power: 0.2 }, blurb: 'All your power machines give 20% more.' },
  techpress1: { name: 'Wider Bores', glyph: 'pressure', gain: { pressure: 0.2 }, blurb: 'All your Pressure machines work 20% harder.' },
  techheat1: { name: 'Insulated Coils', glyph: 'heat', gain: { heat: 0.2 }, blurb: 'All your Heat machines work 20% harder.' },
  techoxy1: { name: 'Brighter Lamps', glyph: 'oxygen', gain: { oxygen: 0.2 }, blurb: 'All your Oxygen machines work 20% harder.' },
  techmine1: { name: 'Hard Drill Bits', glyph: 'supply', gain: { mine: 0.5 }, blurb: 'Miners dig 50% faster.' },
  techbio1: { name: 'Richer Soil', glyph: 'biomass', gain: { biomass: 0.2 }, blurb: 'Everything that lives grows 20% faster.' },
  techpow2: { name: 'Cold Cables', glyph: 'power', gain: { power: 0.3 }, blurb: 'Cables with no resistance. All power machines give 30% more.' },
  techheat2: { name: 'Dark Ash Recipe', glyph: 'heat', gain: { heat: 0.3 }, blurb: 'A finer dust that holds more warmth. Heat machines work 30% harder.' },
  techpress2: { name: 'Twin Pumps', glyph: 'pressure', gain: { pressure: 0.3 }, blurb: 'Pressure machines work 30% harder.' },
  techall1: { name: 'Planet Model', glyph: 'chip', gain: { all: 0.15 }, blurb: 'A small copy of the whole planet to plan with. Everything works 15% harder.' },
  techoxy2: { name: 'Longer Days', glyph: 'oxygen', gain: { oxygen: 0.3 }, blurb: 'Mirrors keep the algae awake at night. Oxygen machines work 30% harder.' },
  techbio2: { name: 'Seed Bank', glyph: 'biomass', gain: { biomass: 0.3 }, blurb: 'Only the hardiest seeds go out. Life grows 30% faster.' },
  techmine2: { name: 'Drill Swarm', glyph: 'supply', gain: { mine: 1 }, blurb: 'Miners dig twice as fast again.' },
  techbio3: { name: 'Food Web', glyph: 'biomass', gain: { biomass: 0.4 }, blurb: 'Every creature feeds another. Life grows 40% faster.' },
  techall2: { name: 'Weather Control', glyph: 'chip', gain: { all: 0.25 }, blurb: 'Rain where you want it, sun where you need it. Everything works 25% harder.' },
};

const U = (track, at = 0) => ({ track, at });
const START = U('start');
// station: 'hand' anywhere, else the build you must stand at. gear: upgrades that equip themselves (tier needs the one before).
export const RECIPES = {
  water:   { out: { key: 'water', n: 1 }, cost: { ice: 1 }, station: 'hand', unlock: START },
  o2cap:   { out: { key: 'o2cap', n: 1 }, cost: { ice: 1, cobalt: 1 }, station: 'hand', unlock: START },
  cloth:   { out: { key: 'cloth', n: 1 }, cost: { silicon: 1, magnesium: 1 }, station: 'bench', unlock: START },
  circuit: { out: { key: 'circuit', n: 1 }, cost: { silicon: 2, cobalt: 1 }, station: 'bench', unlock: START },
  tank1:   { gear: 'tank', tier: 1, cost: { titanium: 3, cobalt: 2, ice: 1 }, station: 'bench', unlock: U('pressure', 1) },
  bag1:    { gear: 'bag', tier: 1, cost: { cloth: 2, iron: 1 }, station: 'bench', unlock: U('pressure', 1) },
  torch1:  { gear: 'torch', tier: 1, cost: { circuit: 1, magnesium: 1 }, station: 'bench', unlock: U('heat', 1) },
  boots1:  { gear: 'boots', tier: 1, cost: { cloth: 2, aluminium: 1 }, station: 'bench', unlock: U('heat', 1) },
  pick1:   { gear: 'pick', tier: 1, cost: { titanium: 3, cobalt: 1 }, station: 'bench', unlock: U('oxygen', 1) },
  alloy:   { out: { key: 'alloy', n: 1 }, cost: { iron: 1, magnesium: 1, silicon: 1, titanium: 1, cobalt: 1, aluminium: 1 }, station: 'bench', unlock: U('pressure', 1) },
  tank2:   { gear: 'tank', tier: 2, cost: { alloy: 1, cobalt: 3, aluminium: 2 }, station: 'bench', unlock: U('pressure', 1) },
  bag2:    { gear: 'bag', tier: 2, cost: { cloth: 4, alloy: 1 }, station: 'bench', unlock: U('tx', 1) },
  irrod:   { out: { key: 'irrod', n: 1 }, cost: { iridium: 2 }, station: 'bench', unlock: U('heat', 1) },
  urod:    { out: { key: 'urod', n: 1 }, cost: { uranium: 2 }, station: 'bench', unlock: U('pressure', 1) },
  engine:  { out: { key: 'engine', n: 1 }, cost: { alloy: 1, sulfur: 2, uranium: 1 }, station: 'bench', unlock: U('heat', 1) },
  tank3:   { gear: 'tank', tier: 3, cost: { alloy: 3, irrod: 1 }, station: 'bench', unlock: U('oxygen', 1) },
  boots2:  { gear: 'boots', tier: 2, cost: { cloth: 4, alloy: 1, irrod: 1 }, station: 'bench', unlock: U('tx', 1) },
  bag3:    { gear: 'bag', tier: 3, cost: { cloth: 6, alloy: 2, irrod: 1 }, station: 'bench', unlock: U('tx', 1) },
  core:    { out: { key: 'core', n: 1 }, cost: { osmium: 2, zeolite: 1, circuit: 1 }, station: 'bench', unlock: U('heat', 1) },
  tank4:   { gear: 'tank', tier: 4, cost: { alloy: 4, core: 1 }, station: 'bench', unlock: U('tx', 1) },
  bag4:    { gear: 'bag', tier: 4, cost: { cloth: 8, core: 1 }, station: 'bench', unlock: U('biomass', 1) },
  // chip gear
  jet1:    { gear: 'jet', tier: 1, cost: { alloy: 1, sulfur: 1, cobalt: 2 }, station: 'bench', unlock: U('chip') },
  cutter1: { gear: 'cutter', tier: 1, cost: { circuit: 1, iridium: 1, titanium: 2 }, station: 'bench', unlock: U('chip') },
  pick2:   { gear: 'pick', tier: 2, cost: { alloy: 1, irrod: 1 }, station: 'bench', unlock: U('chip') },
  jet2:    { gear: 'jet', tier: 2, cost: { alloy: 3, irrod: 1, sulfur: 3 }, station: 'bench', unlock: U('chip') },
  torch2:  { gear: 'torch', tier: 2, cost: { circuit: 2, urod: 1 }, station: 'bench', unlock: U('chip') },
  boots3:  { gear: 'boots', tier: 3, cost: { cloth: 6, core: 1 }, station: 'bench', unlock: U('chip') },
  jet3:    { gear: 'jet', tier: 3, cost: { engine: 1, core: 1, alloy: 3 }, station: 'bench', unlock: U('chip') },
  // biolab
  spores:    { out: { key: 'spores', n: 1 }, cost: { ice: 1, magnesium: 1 }, station: 'biolab', unlock: U('oxygen', 1) },
  culture:   { out: { key: 'culture', n: 1 }, cost: { ice: 1, spores: 1 }, station: 'biolab', unlock: U('oxygen', 1) },
  mossspore: { out: { key: 'mossspore', n: 1 }, cost: { spores: 1, culture: 1 }, station: 'biolab', unlock: U('biomass', 1) },
  mulch:     { out: { key: 'mulch', n: 1 }, cost: { culture: 1, sulfur: 1 }, station: 'biolab', unlock: U('biomass', 1) },
  grassseed: { out: { key: 'grassseed', n: 1 }, cost: { mossspore: 1, mulch: 1 }, station: 'biolab', unlock: U('biomass', 1) },
  flowerseed:{ out: { key: 'flowerseed', n: 1 }, cost: { grassseed: 1, mulch: 1 }, station: 'biolab', unlock: U('biomass', 1) },
  treeseed:  { out: { key: 'treeseed', n: 1 }, cost: { grassseed: 1, mulch: 2 }, station: 'biolab', unlock: U('biomass', 1) },
  larva:     { out: { key: 'larva', n: 1 }, cost: { flowerseed: 1, culture: 2 }, station: 'biolab', unlock: U('biomass', 1) },
  roe:       { out: { key: 'roe', n: 1 }, cost: { culture: 3, water: 2, mulch: 1 }, station: 'biolab', unlock: U('tx', 1) },
  embryo:    { out: { key: 'embryo', n: 1 }, cost: { larva: 1, roe: 1, mulch: 2 }, station: 'biolab', unlock: U('tx', 1) },
  // upgrades, see TECH
  techsuit: { tech: 'techsuit', cost: { cloth: 3, circuit: 1, aluminium: 3 }, station: 'bench', unlock: U('tx', 1) },
  techpow1: { tech: 'techpow1', cost: { circuit: 3, cobalt: 6, aluminium: 4 }, station: 'bench', unlock: U('tx', 1) },
  techpress1: { tech: 'techpress1', cost: { alloy: 3, titanium: 8 }, station: 'bench', unlock: U('pressure', 1) },
  techheat1: { tech: 'techheat1', cost: { alloy: 3, silicon: 8, sulfur: 3 }, station: 'bench', unlock: U('heat', 1) },
  techoxy1: { tech: 'techoxy1', cost: { circuit: 4, culture: 3, ice: 8 }, station: 'bench', unlock: U('oxygen', 1) },
  techmine1: { tech: 'techmine1', cost: { alloy: 4, irrod: 2 }, station: 'bench', unlock: U('tx', 1) },
  techbio1: { tech: 'techbio1', cost: { mulch: 4, grassseed: 3 }, station: 'bench', unlock: U('biomass', 1) },
  techpow2: { tech: 'techpow2', cost: { irrod: 4, urod: 3, circuit: 4 }, station: 'bench', unlock: U('tx', 1) },
  techheat2: { tech: 'techheat2', cost: { core: 1, sulfur: 10, alloy: 5 }, station: 'bench', unlock: U('heat', 1) },
  techpress2: { tech: 'techpress2', cost: { core: 1, irrod: 4, titanium: 12 }, station: 'bench', unlock: U('pressure', 1) },
  techall1: { tech: 'techall1', cost: { circuit: 8, core: 2, zeolite: 3 }, station: 'bench', unlock: U('tx', 1) },
  techoxy2: { tech: 'techoxy2', cost: { core: 2, culture: 8, osmium: 4 }, station: 'bench', unlock: U('oxygen', 1) },
  techbio2: { tech: 'techbio2', cost: { treeseed: 4, mulch: 8, zeolite: 4 }, station: 'bench', unlock: U('biomass', 1) },
  techmine2: { tech: 'techmine2', cost: { core: 3, osmium: 6, alloy: 8 }, station: 'bench', unlock: U('tx', 1) },
  techbio3: { tech: 'techbio3', cost: { larva: 4, roe: 3, core: 2 }, station: 'bench', unlock: U('biomass', 1) },
  techall2: { tech: 'techall2', cost: { core: 5, osmium: 8, zeolite: 8 }, station: 'bench', unlock: U('tx', 1) },
  // launches: made at the Launch Pad, take off at once
  sat_mirror: { launch: 'sat_mirror', cost: { engine: 1, aluminium: 6, silicon: 5 }, station: 'pad', unlock: U('heat', 1) },
  sat_shield: { launch: 'sat_shield', cost: { engine: 1, cobalt: 8, irrod: 1 }, station: 'pad', unlock: U('pressure', 1) },
  sat_lure:   { launch: 'sat_lure', cost: { engine: 1, iron: 8, magnesium: 4 }, station: 'pad', unlock: U('tx', 1) },
  sat_seed:   { launch: 'sat_seed', cost: { engine: 1, grassseed: 3, mulch: 2 }, station: 'pad', unlock: U('biomass', 1) },
  sat_algae:  { launch: 'sat_algae', cost: { engine: 1, culture: 4, ice: 6 }, station: 'pad', unlock: U('oxygen', 1) },
};

export const GEAR = {
  tank:  { name: 'Oxygen Tank', color: '#6fb7e0', tiers: [{ name: 'Suit Air', o2: 90 }, { name: 'Small Tank', o2: 150 }, { name: 'Twin Tank', o2: 240 }, { name: 'Alloy Tank', o2: 380 }, { name: 'Pulse Rebreather', o2: 600 }], blurb: 'Longer trips outside.' },
  bag:   { name: 'Pack', color: '#b9a78a', tiers: [{ name: 'Pockets', slots: 12 }, { name: 'Shoulder Pack', slots: 18 }, { name: 'Trail Pack', slots: 25 }, { name: 'Freight Pack', slots: 35 }, { name: 'Pulse Pack', slots: 48 }], blurb: 'More slots to carry.' },
  boots: { name: 'Boots', color: '#8b7866', tiers: [{ name: 'Suit Boots', speed: 1 }, { name: 'Trail Boots', speed: 1.2 }, { name: 'Spring Boots', speed: 1.45 }, { name: 'Pulse Boots', speed: 1.75 }], blurb: 'Walk and run faster.' },
  jet:   { name: 'Jetpack', color: '#e08a3c', tiers: [{ name: 'None', thrust: 0, fuel: 0 }, { name: 'Hop Pack', thrust: 17, fuel: 1.2 }, { name: 'Jetpack', thrust: 21, fuel: 2.6 }, { name: 'Sky Pack', thrust: 25, fuel: 6 }], blurb: 'Hold jump in the air to fly.' },
  torch: { name: 'Torch', color: '#ffe6a8', tiers: [{ name: 'None', light: 0 }, { name: 'Helmet Torch', light: 1 }, { name: 'Flood Torch', light: 2.2 }], blurb: 'See at night and inside wrecks.' },
  pick:  { name: 'Mining Tool', color: '#9db3c4', tiers: [{ name: 'Hand Pick', time: 0.7 }, { name: 'Power Pick', time: 0.38 }, { name: 'Laser Pick', time: 0.15 }], blurb: 'Pick up minerals faster.' },
  cutter:{ name: 'Plasma Cutter', color: '#ff7f50', tiers: [{ name: 'None' }, { name: 'Plasma Cutter' }], blurb: 'Cut wreck parts into useful metal.' },
};

const B = (name, cat, tier, cost, size, indoor, unlock, power, rates, color, blurb, science, x) =>
  ({ name, cat, tier, cost, size: { w: size[0], h: size[1], d: size[2] }, indoor, unlock, power, rates: rates || {}, color, blurb, science, ...x });
const LADDER = 1; // placeholder "at", real values come from AT below
// power: positive makes, negative uses.   cat: base power heat pressure oxygen biomass craft storage supply space decor
export const BUILD = {
  lander:  B('Escape Pod', 'base', 0, {}, [4.4, 2.9, 4.4], 'no', U('hidden'), 0, null, '#e8e2d4', 'What is left of your ride. It still holds air.', '', { hidden: true, room: true, store: 12 }),
  pod:     B('Living Pod', 'base', 1, { iron: 4, titanium: 3 }, [6, 3.2, 6], 'no', START, 0, null, '#e9e4d8', 'A room with air. Join pods edge to edge.', 'Real Mars plans use sealed modules joined together, with soil piled on for shielding.', { room: true }),
  door:    B('Door', 'base', 1, { iron: 1, silicon: 1 }, [1.7, 2.4, 0.3], 'any', START, 0, null, '#e08a3c', 'Goes on any outer pod wall.', '', { wall: true }),
  window:  B('Window', 'base', 1, { silicon: 3 }, [2.8, 1.6, 0.25], 'any', U('heat', LADDER), 0, null, '#a8d4e6', 'Watch the planet change from indoors.', '', { wall: true }),
  glasspod:B('Glass Pod', 'base', 2, { alloy: 1, silicon: 6, aluminium: 2 }, [6, 3.2, 6], 'no', U('tx', LADDER), 0, null, '#bfe0e6', 'A pod with a clear roof. Grow Trays inside work twice as fast.', 'Glasshouses trap warmth: light gets in, heat struggles to get out.', { room: true }),
  bench:   B('Workbench', 'craft', 1, { iron: 3, magnesium: 1 }, [1.8, 1.2, 0.9], 'any', START, 0, null, '#d8a24a', 'Make parts, tools and gear here.', ''),
  decoder: B('Decoder', 'craft', 1, { circuit: 1, titanium: 2 }, [1.2, 1.9, 0.9], 'only', U('pressure', LADDER), -1, null, '#5fc6b0', 'Reads Blueprint Chips from wrecks. Each gives a new design.', ''),
  biolab:  B('Bio Lab', 'craft', 2, { circuit: 1, aluminium: 2, titanium: 2 }, [2, 1.9, 1], 'only', U('oxygen', LADDER), -2, null, '#8fcf9a', 'Grow spores, microbes and seeds.', 'Desert crust microbes on Earth can live through cold, dry and strong UV light.'),
  locker:  B('Locker', 'storage', 1, { iron: 3 }, [1.1, 1.8, 0.7], 'any', START, 0, null, '#c7bfae', 'Stores 15 stacks.', '', { store: 15 }),
  locker2: B('Cargo Rack', 'storage', 2, { alloy: 1, iron: 4 }, [2.2, 2.2, 1], 'any', U('pressure', LADDER), 0, null, '#a8b4bd', 'Stores 40 stacks.', '', { store: 40 }),
  hub:     B('Drone Hub', 'storage', 3, { alloy: 3, circuit: 3, irrod: 1 }, [2.4, 2.6, 2.4], 'no', U('chip'), -12, null, '#5fc6b0', 'Drones link all storage and miners. Build and craft from anywhere.', '', { store: 80, hub: true }),
  gate:    B('Jump Gate', 'storage', 4, { irrod: 1, alloy: 2, circuit: 2 }, [2.2, 3, 1.2], 'any', U('chip'), -15, null, '#8f7bf0', 'Build two or more, then step between them.', 'Pure science fiction. Sorry.'),
  turbine: B('Wind Turbine', 'power', 1, { iron: 2 }, [1.6, 5, 1.6], 'no', START, 3, null, '#e6e2d6', 'Small and simple. Makes 3 kW.', 'Thin air carries little push, but strong dust winds still turn a light blade.'),
  solar1:  B('Solar Panel', 'power', 1, { silicon: 4, cobalt: 1, iron: 1 }, [3, 1.8, 2.2], 'no', U('heat', LADDER), 12, null, '#3d5f9e', 'Steady clean power.', 'Mars gets about 43% of the sunlight Earth does. Rovers have run on it for years.'),
  solar2:  B('Sun Tracker', 'power', 2, { alloy: 1, silicon: 6, aluminium: 2 }, [4.4, 3.4, 4], 'no', U('heat', LADDER), 45, null, '#3558b0', 'Turns to face the sun all day.', 'Tracking panels gather roughly a quarter more energy than fixed ones.'),
  reactor1:B('Uranium Reactor', 'power', 3, { urod: 1, alloy: 1, cobalt: 3 }, [3, 3.6, 3], 'no', U('pressure', LADDER), 130, null, '#8fd66a', 'Big power, day and night.', 'NASA tested a small fission reactor, Kilopower, meant for bases on other worlds.'),
  reactor2:B('Breeder Reactor', 'power', 4, { urod: 4, irrod: 2, alloy: 4 }, [4.4, 5, 4.4], 'no', U('heat', LADDER), 520, null, '#6fd0a0', 'Makes more fuel as it runs.', 'Breeder reactors turn ordinary uranium into fresh fuel.'),
  fusion:  B('Fusion Ring', 'power', 4, { core: 3, urod: 3, alloy: 6 }, [6, 5, 6], 'no', U('tx', LADDER), 2200, null, '#a99bff', 'A small star in a bottle.', 'Magnets hold gas hotter than the Sun\'s core away from the walls.'),
  heater1: B('Ground Heater', 'heat', 1, { iron: 2, silicon: 1, magnesium: 1 }, [1.2, 1.8, 1.2], 'no', U('pressure', LADDER), -1, { heat: 0.5 }, '#e8774a', 'Warms frozen soil.', 'Warm soil lets go of trapped CO2, which then warms things more.'),
  heater2: B('Greenhouse Stack', 'heat', 2, { alloy: 1, aluminium: 1, iron: 3 }, [2.2, 5.5, 2.2], 'no', U('pressure', LADDER), -5, { heat: 5 }, '#e0673c', 'Pumps out strong warming gases.', 'Some fluorine gases trap thousands of times more heat than CO2 does.'),
  heater3: B('Dust Darkener', 'heat', 3, { alloy: 2, irrod: 1, sulfur: 3 }, [3.4, 6, 3.4], 'no', U('pressure', LADDER), -22, { heat: 50 }, '#d9502e', 'Spreads dark dust over the ice so it soaks up sun.', 'Dark ice melts faster. Scientists have suggested this for Mars\'s poles.'),
  heater4: B('Aerosol Tower', 'heat', 4, { core: 1, irrod: 2, alloy: 3 }, [4.2, 11, 4.2], 'no', U('pressure', LADDER), -80, { heat: 500 }, '#ff5b30', 'Floats tiny heat-trapping rods high in the sky.', 'A 2024 study found that small metal rods in the air could warm Mars by over 28 C.'),
  drill1:  B('Vent Drill', 'pressure', 1, { iron: 2, titanium: 1 }, [1.3, 2.4, 1.3], 'no', START, -1, { pressure: 0.5 }, '#d9b45b', 'Frees gas trapped in the ground.', 'Mars soil and ice hold frozen CO2. Letting it out thickens the air.'),
  drill2:  B('Rock Baker', 'pressure', 2, { alloy: 1, titanium: 4, magnesium: 2 }, [2.2, 4, 2.2], 'no', U('heat', LADDER), -5, { pressure: 5 }, '#cfa23c', 'Cooks carbon rock until it gives up its gas.', 'Heating limestone-type rock drives off CO2. Cement works do it every day.'),
  drill3:  B('Deep Borer', 'pressure', 3, { alloy: 2, irrod: 1, titanium: 4 }, [3.2, 7, 3.2], 'no', U('heat', LADDER), -22, { pressure: 50 }, '#c98f2a', 'Reaches gas pockets kilometres down.', 'The deepest hole on Earth goes down about 12 km.'),
  drill4:  B('Mantle Tap', 'pressure', 4, { core: 1, urod: 1, alloy: 3 }, [4.6, 9, 4.6], 'no', U('heat', LADDER), -80, { pressure: 500 }, '#f0a020', 'Lets the planet breathe out like a volcano.', 'Volcanoes gave Earth much of its first air.'),
  algae1:  B('Algae Tube', 'oxygen', 1, { silicon: 2, ice: 2, magnesium: 1 }, [0.9, 2, 0.9], 'only', U('heat', LADDER), -1, { oxygen: 0.5 }, '#6fc7a8', 'Green water that breathes out oxygen.', 'Tiny water algae and plankton make about half of Earth\'s oxygen.'),
  algae2:  B('Algae Column', 'oxygen', 2, { alloy: 1, ice: 3, spores: 1 }, [1.7, 2.7, 1.7], 'only', U('biomass', LADDER), -5, { oxygen: 5 }, '#4fc09a', 'Bright light, fast growth, lots of oxygen.', 'Closed algae reactors have been tested for recycling air on space stations.'),
  algae3:  B('Gas Splitter', 'oxygen', 3, { alloy: 2, irrod: 1, cobalt: 3 }, [3.2, 4.6, 3.2], 'no', U('biomass', LADDER), -22, { oxygen: 50 }, '#6fb7e0', 'Cracks CO2 into oxygen.', 'NASA\'s MOXIE made real oxygen from Martian air in 2021.'),
  algae4:  B('Sky Mill', 'oxygen', 4, { core: 1, irrod: 1, culture: 3, alloy: 2 }, [4.6, 9, 4.6], 'no', U('biomass', LADDER), -80, { oxygen: 500 }, '#8fd4ff', 'Splits water and air by the tonne.', 'Splitting water with electricity gives two parts hydrogen, one part oxygen.'),
  lichen:  B('Lichen Bed', 'biomass', 1, { spores: 1, iron: 1, ice: 1 }, [2, 0.8, 2], 'no', U('oxygen', LADDER), -1, { biomass: 0.6, oxygen: 0.1 }, '#b8c77a', 'The first thing alive out there.', 'Lichens have survived over a year outside the Space Station.'),
  moss:    B('Moss Sprayer', 'biomass', 2, { mossspore: 1, alloy: 1, ice: 2 }, [2, 2.6, 2], 'no', U('biomass', LADDER), -5, { biomass: 6, oxygen: 1 }, '#5f9a49', 'Sprays green onto damp stone.', 'Moss was among the first plants on land, over 400 million years ago.'),
  grass:   B('Grass Spreader', 'biomass', 2, { grassseed: 1, alloy: 1, mulch: 1 }, [2.4, 2.8, 2.4], 'no', U('biomass', LADDER), -10, { biomass: 22, oxygen: 3 }, '#8dbb4c', 'Throws seed on the wind.', 'Grass roots grip loose soil and stop it from blowing away.'),
  flowers: B('Flower Spreader', 'biomass', 3, { flowerseed: 2, irrod: 1, mulch: 1 }, [2.6, 3, 2.6], 'no', U('biomass', LADDER), -22, { biomass: 70, oxygen: 8 }, '#e58fc0', 'Meadows, wherever it is warm enough.', 'Flowers trade nectar for a pollen delivery service.'),
  trees:   B('Tree Nursery', 'biomass', 3, { treeseed: 2, alloy: 2, mulch: 2 }, [3.4, 4, 3.4], 'no', U('biomass', LADDER), -35, { biomass: 200, oxygen: 40 }, '#4c8a3c', 'Raises saplings and sends them out to root.', 'A grown tree can lift hundreds of litres of water a day into the air.'),
  hive:    B('Insect House', 'biomass', 4, { larva: 2, alloy: 3, urod: 1 }, [2.8, 3.6, 2.8], 'no', U('biomass', LADDER), -60, { biomass: 600 }, '#f0c24a', 'Bees and butterflies get to work.', 'Insects pollinate about three quarters of the crops people eat.'),
  pond:    B('Fish Ladder', 'biomass', 4, { roe: 2, core: 1, alloy: 2 }, [4, 2.2, 4], 'no', U('tx', LADDER), -80, { biomass: 1200 }, '#f29a5c', 'Hatches fish for the new lakes.', 'Fish waste feeds water plants, and the plants clean the water.'),
  herd:    B('Animal Nursery', 'biomass', 4, { embryo: 1, core: 1, alloy: 3 }, [5, 3.6, 5], 'no', U('tx', LADDER), -120, { biomass: 2400 }, '#d9b08c', 'Grazers to keep the grassland healthy.', 'Grazing animals spread seeds and feed the soil as they roam.'),
  // late helpers: cheaper than the giants, spread over the last stretch so there is always something new to raise
  spring:  B('Hot Spring', 'heat', 4, { alloy: 2, sulfur: 4, ice: 3 }, [4.4, 1.6, 4.4], 'no', U('tx', LADDER), 0, { heat: 180 }, '#ff9a66', 'Warm water from deep down. Needs no power.', 'Iceland heats about nine homes in ten with hot water from underground.'),
  seeder:  B('Cloud Seeder', 'pressure', 4, { alloy: 3, circuit: 2, ice: 6 }, [3, 6.5, 3], 'no', U('tx', LADDER), -45, { pressure: 220 }, '#d9c98a', 'Sends up fine salt so that clouds grow fat.', 'Cloud seeding is real: planes and burners release tiny grains that water gathers on.'),
  reef:    B('Reef Frame', 'oxygen', 4, { alloy: 2, culture: 2, cobalt: 4 }, [4, 2.4, 4], 'no', U('tx', LADDER), -30, { oxygen: 220, biomass: 300 }, '#58c4d8', 'A nursery tank for coral and sea grass.', 'Sea grass meadows release oxygen and shelter young fish.'),
  nest:    B('Nest Tower', 'biomass', 4, { alloy: 2, grassseed: 2, mulch: 1 }, [2.4, 7, 2.4], 'no', U('tx', LADDER), 0, { biomass: 900 }, '#e6c78a', 'Dozens of little doors for the first birds.', 'Birds carry seeds far away and drop them with their own fertiliser.'),
  feeder:  B('Hay Shelter', 'biomass', 4, { alloy: 2, grassseed: 3, iron: 4 }, [4.2, 3.2, 3], 'no', U('tx', LADDER), 0, { biomass: 1300 }, '#d6b25a', 'Shade, hay and a salt lick for the herds to come.', 'Many grazing animals walk for days to reach salt.'),
  planter: B('Grow Tray', 'supply', 1, { beanseed: 1, iron: 1, ice: 1 }, [1.6, 1.2, 0.9], 'only', U('heat', LADDER), -1, null, '#6fae4a', 'Grows Dwarf Beans by itself. Pick them when ripe.', 'Lettuce, radishes and chillies have all been grown in orbit.', { store: 3, makes: { key: 'beans', every: 150 } }),
  planter2:B('Gourd Frame', 'supply', 3, { mulch: 2, alloy: 1, beanseed: 1 }, [2.2, 2, 1.4], 'only', U('tx', LADDER), -6, null, '#d8603a', 'Heavy crops. One gourd is nearly a full meal.', '', { store: 5, makes: { key: 'gourd', every: 120 } }),
  dew:     B('Dew Catcher', 'supply', 2, { aluminium: 2, titanium: 2, cobalt: 1 }, [1.8, 3, 1.8], 'no', U('tx', LADDER), -2, null, '#58b4e8', 'Pulls water from the air into flasks.', 'Fog nets give desert villages in Chile and Morocco drinking water.', { store: 4, makes: { key: 'water', every: 75 } }),
  miner1:  B('Auto Miner', 'supply', 2, { alloy: 1, iron: 3, titanium: 2 }, [2, 2.6, 2], 'no', U('pressure', LADDER), -4, null, '#c98f5a', 'Digs whatever lies below it. Check the ore first.', '', { store: 12, mines: 14 }),
  miner2:  B('Ore Titan', 'supply', 3, { alloy: 3, irrod: 1, circuit: 2 }, [3.4, 4.6, 3.4], 'no', U('pressure', LADDER), -25, null, '#e0a040', 'Digs four times faster and holds more.', '', { store: 30, mines: 3.5 }),
  pad:     B('Launch Pad', 'space', 3, { alloy: 3, circuit: 2, iron: 6 }, [7, 1, 7], 'no', U('heat', LADDER), -10, null, '#e9e2d2', 'Build and launch rockets that change the whole planet.', 'Low gravity helps: leaving Mars takes less than half the speed of leaving Earth.'),
  booster: B('Resonator', 'space', 4, { core: 1, circuit: 3, irrod: 1 }, [1.8, 4, 1.8], 'no', U('tx', LADDER), -60, null, '#b59cff', 'Machines within 20 m work 40% better. Does not stack.', '', { boost: 0.4, range: 20 }),
  lamp:    B('Path Light', 'decor', 1, { silicon: 1, magnesium: 1 }, [0.4, 2.2, 0.4], 'any', U('tx', LADDER), 0, null, '#ffe6a8', 'Finds you the way home at night.', ''),
  beacon:  B('Beacon', 'decor', 1, { circuit: 1, iron: 1 }, [0.6, 4, 0.6], 'no', U('tx', LADDER), 0, null, '#ff7f50', 'Shows on your visor and map from far away.', '', { beacon: true }),
  bed:     B('Bunk', 'decor', 1, { cloth: 2, titanium: 1 }, [2.1, 1, 1.1], 'only', U('chip'), 0, null, '#7f9fc0', 'Sleep until morning.', ''),
  plant:   B('Pot Plant', 'decor', 1, { beanseed: 1, silicon: 1 }, [0.6, 1.3, 0.6], 'any', U('tx', LADDER), 0, null, '#6fae4a', 'No use at all. Very nice.', ''),
  table:   B('Table and Stools', 'decor', 1, { titanium: 2, cloth: 1 }, [2, 0.9, 2], 'any', U('tx', LADDER), 0, null, '#cdb893', 'Somewhere to sit with a gourd.', ''),
  scope:   B('Star Watcher', 'decor', 3, { alloy: 2, silicon: 6, circuit: 1 }, [2.4, 3.2, 2.4], 'no', U('tx', LADDER), 0, null, '#c9d4e6', 'Find the small blue dot you came from.', 'From Mars, Earth looks like a bright star with a faint one beside it: the Moon.'),
  swing:   B('Porch Swing', 'decor', 2, { alloy: 1, cloth: 3 }, [2.6, 2.4, 1.6], 'any', U('tx', LADDER), 0, null, '#e08a3c', 'You have earned a sit down.', ''),
  statue:  B('First Footprint', 'decor', 4, { alloy: 5, core: 1 }, [3, 4, 3], 'no', U('tx', LADDER), 0, null, '#d8c9a0', 'So that nobody forgets who walked here first.', ''),
};

// ladder thresholds: value of the track's running total that unlocks each design (first fitted with tools/fpbot.mjs --tune=1, then smoothed by hand)
export const AT = { heater1: 46, tank1: 94, algae1: 85, bag1: 180, lamp: 560, decoder: 270, planter: 300, solar1: 350, biolab: 820, spores: 820, alloy: 660, window: 760, lichen: 1900, torch1: 1400, heater2: 2600, boots1: 2100, tank2: 3700, miner1: 4300, drill2: 3500, bag2: 35000, dew: 27000, pick1: 6600, algae2: 3900, solar2: 12000, culture: 8600, mossspore: 5800, moss: 6800, locker2: 28000, glasspod: 96000, irrod: 28000, drill3: 31000, tank3: 28000, beacon: 180000, mulch: 35000, grassseed: 40000, grass: 44000, urod: 100000, reactor1: 120000, heater3: 130000, engine: 85000, pad: 110000, bag3: 810000, algae3: 190000, sat_mirror: 150000, miner2: 430000, boots2: 1400000, flowerseed: 310000, flowers: 350000, sat_shield: 690000, plant: 2900000, reactor2: 850000, sat_seed: 570000, treeseed: 650000, trees: 790000, sat_algae: 920000, core: 2700000, sat_lure: 11000000, drill4: 3400000, tank4: 19000000, heater4: 4800000, larva: 10000000, hive: 12000000, algae4: 22000000, bag4: 28000000, fusion: 110000000, roe: 300000000, pond: 390000000, embryo: 690000000, herd: 870000000, statue: 1100000000, planter2: 25000000, booster: 80000000, table: 160000000, spring: 140000000, seeder: 230000000, reef: 350000000, nest: 490000000, scope: 620000000, feeder: 870000000, swing: 1100000000, techsuit: 40000, techpow1: 130000, techpress1: 90000, techheat1: 95000, techoxy1: 230000, techmine1: 2600000, techbio1: 1000000, techpow2: 17000000, techheat2: 7800000, techpress2: 22000000, techall1: 130000000, techoxy2: 12000000, techbio2: 71000000, techmine2: 440000000, techbio3: 180000000, techall2: 770000000 };
for (const k in AT) { const d = BUILD[k] || RECIPES[k]; d.unlock.at = AT[k]; }

// chip designs, in the order the Decoder gives them
export const CHIPS = ['jet1', 'cutter1', 'hub', 'bed', 'pick2', 'gate', 'jet2', 'torch2', 'boots3', 'jet3'];

// a stage starts at its tx total. need: a small minimum on one track, so no track can be skipped for good
export const STAGES = [
  { name: 'Barren', tx: 0, text: 'Rust, frost and a thin cold wind.' },
  { name: 'Hazy sky', tx: 750, text: 'The sky is thicker. Dust hangs in real air.' },
  { name: 'Blue sky', tx: 4400, need: { pressure: 420 }, text: 'Look up. It is blue.' },
  { name: 'Clouds', tx: 18000, need: { pressure: 1200 }, text: 'The first clouds in a billion years.' },
  { name: 'Rain', tx: 66000, need: { heat: 3100 }, text: 'Water is falling from the sky.' },
  { name: 'Lakes', tx: 210000, need: { heat: 12000 }, text: 'The low ground is filling. You can drink from it.' },
  { name: 'Moss', tx: 680000, need: { biomass: 20000 }, text: 'Green is creeping over the stones.' },
  { name: 'Grass and flowers', tx: 2200000, need: { biomass: 62000 }, text: 'The plains are moving in the wind.' },
  { name: 'Trees', tx: 7800000, need: { biomass: 220000 }, text: 'Saplings are up. There will be shade here.' },
  { name: 'Insects', tx: 53000000, need: { biomass: 620000 }, text: 'Something just buzzed past your helmet.' },
  { name: 'Breathable air', tx: 230000000, need: { oxygen: 1500000 }, text: 'Take the helmet off. Breathe.' },
  { name: 'Fish and birds', tx: 620000000, need: { oxygen: 2300000 }, text: 'Splashes in the lake, wings in the sky.' },
  { name: 'Animals', tx: 1400000000, need: { biomass: 47000000 }, text: 'Tracks in the grass that are not yours. This world is alive.' },
];

// what a crate may hold, by tier: [item, min, max, weight]
export const LOOT = {
  1: [['iron', 2, 4, 3], ['titanium', 1, 3, 3], ['cobalt', 1, 3, 3], ['ration', 1, 2, 4], ['water', 1, 2, 3], ['beanseed', 1, 1, 3], ['cloth', 1, 2, 2], ['o2cap', 1, 2, 2]],
  2: [['alloy', 1, 2, 3], ['aluminium', 2, 4, 2], ['sulfur', 1, 3, 3], ['circuit', 1, 2, 3], ['ration', 1, 2, 2], ['o2cap', 1, 2, 2], ['beanseed', 1, 1, 1], ['iridium', 1, 2, 2]],
  3: [['alloy', 2, 3, 3], ['iridium', 2, 4, 3], ['uranium', 2, 4, 3], ['circuit', 2, 3, 2], ['irrod', 1, 2, 3], ['urod', 1, 1, 2], ['mulch', 1, 3, 2], ['engine', 1, 1, 1]],
  4: [['core', 1, 1, 3], ['osmium', 2, 4, 3], ['zeolite', 2, 4, 3], ['engine', 1, 1, 2], ['urod', 1, 2, 2], ['irrod', 1, 2, 2], ['alloy', 3, 4, 2]],
};
export const CUT_YIELD = [['iron', 3], ['titanium', 3], ['aluminium', 2], ['cobalt', 1], ['alloy', 1]];
export const START_ITEMS = [['ration', 2], ['water', 2], ['beanseed', 1]];
export const VITALS = { foodMin: 32, waterMin: 20 };  // minutes from full to empty
// --- what the instruments say: real units worked out from the track points, smooth and never falling ---
// Fixed points: 0 C arrives with Rain, 16% oxygen with Breathable air. READ_CAP holds a lone track back until the planet as a whole is there.
const READ = {
  heat: [[0, -63], [40, -60], [300, -45], [800, -22], [1600, 0.3], [3000, 3], [10000, 6], [40000, 10], [150000, 13], [600000, 14.2]],
  pressure: [[0, 0.6], [40, 0.8], [400, 3.5], [1500, 8], [6000, 19], [20000, 38], [70000, 66], [250000, 93], [600000, 101.3]],
  oxygen: [[0, 0], [100, 0.1], [1000, 0.6], [5000, 1.9], [20000, 5.5], [50000, 11], [100000, 16.2], [200000, 18.6], [400000, 20.2], [1000000, 21]],
  biomass: [[0, 0], [100, 0.4], [1000, 7], [3500, 30], [8000, 90], [18000, 260], [40000, 620], [200000, 2100], [1000000, 5200], [5000000, 8000]],
};
const READ_CAP = {
  heat: [[0, -40], [8400, -9], [16000, 0.3], [30000, 5], [140000, 15]],
  oxygen: [[0, 1], [140000, 7], [507000, 14], [770000, 16.2], [1200000, 21]],
};
function curve(P, x) { if (!(x > P[0][0])) return P[0][1]; for (let i = 1; i < P.length; i++) if (x < P[i][0]) { const [a, u] = P[i - 1], [b, v] = P[i], la = Math.log(a + 50); return u + (v - u) * (Math.log(x + 50) - la) / (Math.log(b + 50) - la); } return P[P.length - 1][1]; }
// The first releases ran about three times faster. Old running totals and the instrument tables above use that scale; these maps join it to today's,
// design by design, so an old planet opens at the same point of the new ladder. v < today: onto(track, v); today -> old: onto(track, v, true)
export const PACE = 2;
const AT1 = { heater1: 39, tank1: 87, algae1: 77, bag1: 180, lamp: 530, decoder: 260, planter: 260, solar1: 300, biolab: 840, spores: 903, alloy: 630, window: 643, lichen: 1640, torch1: 950, heater2: 1240, boots1: 1170, tank2: 1500, miner1: 1700, drill2: 1800, bag2: 9300, dew: 5600, pick1: 3600, algae2: 1100, solar2: 3000, culture: 4300, mossspore: 1500, moss: 1800, locker2: 5400, glasspod: 22900, irrod: 5100, drill3: 7100, tank3: 7000, beacon: 34000, mulch: 5500, grassseed: 6100, grass: 6900, urod: 13000, reactor1: 14000, heater3: 15000, engine: 12000, pad: 13000, bag3: 76000, algae3: 16000, sat_mirror: 16000, miner2: 20400, boots2: 95000, flowerseed: 24000, flowers: 27000, sat_shield: 32000, plant: 182000, reactor2: 22000, sat_seed: 37000, treeseed: 42000, trees: 47000, sat_algae: 63000, core: 34000, sat_lure: 232000, drill4: 39000, tank4: 430000, heater4: 62000, larva: 82900, hive: 95000, algae4: 110000, bag4: 120000, fusion: 670000, roe: 880000, pond: 1030000, embryo: 1330000, herd: 1450000, statue: 2220000, spring: 820000, seeder: 1180000, reef: 1100000, nest: 1260000, feeder: 1600000, scope: 950000, swing: 1800000, planter2: 345000, booster: 560000, table: 48000 }, TX1 = [0, 612, 3300, 7400, 16000, 29600, 67100, 140000, 273000, 507000, 770000, 1500000, 2600000];
const MAPS = (() => { const M = {}; for (const t of [...Object.keys(TRACKS), 'tx']) { const P = []; if (t === 'tx') STAGES.forEach((q, i) => i && P.push([TX1[i], q.tx])); else for (const k in AT1) { const d = BUILD[k] || RECIPES[k]; if (d.unlock.track === t) P.push([AT1[k], d.unlock.at]); }
  P.sort((a, b) => a[0] - b[0]); const up = P.map(p => p[1]), dn = up.slice(); for (let i = 1; i < up.length; i++) up[i] = Math.max(up[i], up[i - 1]); for (let i = dn.length - 2; i >= 0; i--) dn[i] = Math.min(dn[i], dn[i + 1]);   // a few designs changed places: take the middle way
  const out = [[0, 0]]; P.forEach(([a], i) => { const l = out[out.length - 1]; if (a > l[0] * 1.001 + 1e-6) out.push([a, Math.max(Math.sqrt(up[i] * dn[i]), l[1] * 1.01)]); }); M[t] = out; } return M; })();
export function onto(track, v, back = false) { const P = MAPS[track], i = back ? 1 : 0, j = 1 - i; for (let k = 1; k < P.length; k++) if (v <= P[k][i]) { const a = P[k - 1], b = P[k]; return a[j] + (b[j] - a[j]) * (v - a[i]) / (b[i] - a[i]); } const e = P[P.length - 1]; return v * e[j] / e[i]; }
// how much more today's ladder asks here than the old one did: machines on a converted planet count for this much
export const paceGain = tx => Math.max(1, Math.min(200, 0.2 * (onto('tx', tx * 1.1 + 50) - onto('tx', tx)) / (tx * 0.1 + 50)));
export function readings(st) {
  const T = st?.tracks || {}, n = k => onto(k, Math.max(0, +T[k] || 0), true), h = n('heat'), p = n('pressure'), o = n('oxygen'), b = n('biomass'), tx = onto('tx', Object.keys(TRACKS).reduce((a, k) => a + Math.max(0, +T[k] || 0) * TRACKS[k].weight, 0), true);
  return {   // warm ground, plants and algae add some gas; thicker, greener air holds some warmth
    heat: Math.min(curve(READ.heat, h + 0.05 * (p + o + b)), curve(READ_CAP.heat, tx)), pressure: curve(READ.pressure, p + 0.2 * h + 0.35 * o + 0.1 * b),
    oxygen: Math.min(curve(READ.oxygen, o), curve(READ_CAP.oxygen, tx)), biomass: curve(READ.biomass, b),
  };
}
export function fmtReading(track, v) { const a = Math.abs(v), kg = track === 'biomass' && a >= 1000, t = kg ? (v / 1000).toFixed(2) : v.toFixed(track === 'heat' ? 1 : a < 10 ? (track === 'pressure' ? 2 : 1) : a < 100 && track !== 'biomass' ? 1 : 0); return t.replace(/^-(0\.0)$/, '$1').replace('-', '\u2212') + ' ' + (kg ? 'kg/m\u00b2' : TRACKS[track].unit); }
export const SURVEY = { gain: 0.03, max: 10 };   // chips left over once every design is read: each speeds up the whole thaw
export const MINERALS = Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'mineral');
export function fmtTX(v) { const u = ['TX', 'kTX', 'MTX', 'GTX', 'TTX']; let i = 0; while (v >= 1000 && i < 4) { v /= 1000; i++; } return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)) + ' ' + u[i]; }
