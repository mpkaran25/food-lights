// Additive ratings. level: 'red' | 'amber' | 'green'. Anything not listed is shown as "not rated".
// These are cautious summaries of regulator positions, not proof that a food will harm you.
const NO_CONCERN = 'No known concern at normal food levels.';
const HYPER = 'EU packs must warn it may affect activity and attention in children.';
const SULPHITE = 'Sulphite. Can trigger reactions in people with asthma or sulphite sensitivity.';
const PHOSPHATE = 'Added phosphate. People who eat a lot of processed food can exceed the safe daily intake.';
const EMULSIFIER = 'Emulsifier. Early research links high intakes to gut and heart effects; not settled.';
const SWEETENER = 'Sweetener. WHO advises against relying on these for weight control.';
const POLYOL = 'Sugar alcohol. Large amounts can have a laxative effect.';
const CURING = 'Curing salt. Can form nitrosamines, and is linked to the bowel cancer risk of processed meat.';

const rows = (level, why, list) => list.map(([e, name, ...alias]) => [e, { e, name, level, why, alias }]);

export const ADDITIVES = new Map([
  ...rows('red', CURING, [['e249', 'Potassium nitrite'], ['e250', 'Sodium nitrite'], ['e251', 'Sodium nitrate'], ['e252', 'Potassium nitrate']]),
  ...rows('red', 'White colour banned in EU food since 2022, as DNA damage could not be ruled out.', [['e171', 'Titanium dioxide']]),
  ...rows('red', 'Flour treatment not permitted in the UK or EU; possible carcinogen.', [['e924', 'Potassium bromate']]),
  ...rows('red', 'Flour treatment not permitted in UK or EU food.', [['e927a', 'Azodicarbonamide']]),
  ...rows('red', 'Not permitted in UK, EU or US food, over thyroid and other effects.', [['e443', 'Brominated vegetable oil']]),
  ...rows('red', 'Colour withdrawn from EU food over cancer concerns.', [['e128', 'Red 2G']]),

  ...rows('amber', HYPER, [['e102', 'Tartrazine', 'yellow 5'], ['e104', 'Quinoline yellow'], ['e110', 'Sunset yellow', 'yellow 6'],
    ['e122', 'Carmoisine', 'azorubine'], ['e124', 'Ponceau 4R'], ['e129', 'Allura red', 'red 40']]),
  ...rows('amber', 'Synthetic colour with restricted uses.', [['e123', 'Amaranth colour'], ['e127', 'Erythrosine', 'red 3'], ['e151', 'Brilliant black'], ['e155', 'Brown HT']]),
  ...rows('amber', 'Caramel colour that can contain traces of 4-MEI, a possible carcinogen.', [['e150c', 'Ammonia caramel'], ['e150d', 'Sulphite ammonia caramel']]),
  ...rows('amber', 'Preservative. Can form small amounts of benzene alongside vitamin C in drinks.', [['e210', 'Benzoic acid'], ['e211', 'Sodium benzoate'], ['e212', 'Potassium benzoate'], ['e213', 'Calcium benzoate']]),
  ...rows('amber', SULPHITE, [['e220', 'Sulphur dioxide', 'sulfur dioxide'], ['e221', 'Sodium sulphite', 'sodium sulfite'], ['e222', 'Sodium bisulphite', 'sodium bisulfite'],
    ['e223', 'Sodium metabisulphite', 'sodium metabisulfite'], ['e224', 'Potassium metabisulphite', 'potassium metabisulfite'], ['e226', 'Calcium sulphite'], ['e227', 'Calcium bisulphite'], ['e228', 'Potassium bisulphite']]),
  ...rows('amber', 'Antioxidant classed as a possible human carcinogen.', [['e320', 'BHA', 'butylated hydroxyanisole']]),
  ...rows('amber', 'Synthetic antioxidant with a low safe daily limit.', [['e319', 'TBHQ'], ['e321', 'BHT', 'butylated hydroxytoluene']]),
  ...rows('amber', PHOSPHATE, [['e338', 'Phosphoric acid'], ['e339', 'Sodium phosphates', 'sodium phosphate'], ['e340', 'Potassium phosphates', 'potassium phosphate'], ['e341', 'Calcium phosphates'],
    ['e450', 'Diphosphates', 'disodium diphosphate'], ['e451', 'Triphosphates'], ['e452', 'Polyphosphates']]),
  ...rows('amber', EMULSIFIER, [['e407', 'Carrageenan'], ['e433', 'Polysorbate 80'], ['e466', 'Carboxymethyl cellulose', 'cellulose gum'], ['e471', 'Mono- and diglycerides of fatty acids', 'mono and diglycerides', 'mono- and diglycerides']]),
  ...rows('amber', 'Flavour enhancer. Safe for most people; some report sensitivity to large amounts.', [['e621', 'Monosodium glutamate', 'msg']]),
  ...rows('amber', SWEETENER, [['e950', 'Acesulfame K', 'acesulfame potassium'], ['e952', 'Cyclamate'], ['e954', 'Saccharin'], ['e955', 'Sucralose'],
    ['e960', 'Steviol glycosides', 'stevia'], ['e961', 'Neotame'], ['e969', 'Advantame']]),
  ...rows('amber', 'Sweetener classed as a possible carcinogen. Unsafe for people with PKU.', [['e951', 'Aspartame'], ['e962', 'Aspartame-acesulfame salt']]),
  ...rows('amber', POLYOL, [['e420', 'Sorbitol'], ['e421', 'Mannitol'], ['e953', 'Isomalt'], ['e965', 'Maltitol'], ['e966', 'Lactitol'], ['e967', 'Xylitol'], ['e968', 'Erythritol']]),

  ...rows('green', NO_CONCERN, [['e100', 'Curcumin'], ['e101', 'Riboflavin'], ['e140', 'Chlorophylls'], ['e150a', 'Plain caramel'], ['e160a', 'Carotenes'], ['e160c', 'Paprika extract'],
    ['e162', 'Beetroot red'], ['e163', 'Anthocyanins'], ['e170', 'Calcium carbonate'], ['e200', 'Sorbic acid'], ['e202', 'Potassium sorbate'], ['e260', 'Acetic acid'], ['e270', 'Lactic acid'],
    ['e290', 'Carbon dioxide'], ['e296', 'Malic acid'], ['e300', 'Vitamin C', 'ascorbic acid'], ['e301', 'Sodium ascorbate'], ['e306', 'Vitamin E'], ['e307', 'Alpha-tocopherol'],
    ['e322', 'Lecithins', 'lecithin'], ['e330', 'Citric acid'], ['e331', 'Sodium citrates', 'sodium citrate'], ['e334', 'Tartaric acid'], ['e392', 'Rosemary extract'],
    ['e410', 'Locust bean gum'], ['e412', 'Guar gum'], ['e414', 'Gum arabic'], ['e415', 'Xanthan gum'], ['e440', 'Pectins', 'pectin'], ['e460', 'Cellulose'],
    ['e500', 'Sodium carbonates', 'sodium bicarbonate', 'baking soda'], ['e501', 'Potassium carbonates'], ['e503', 'Ammonium carbonates'], ['e509', 'Calcium chloride'], ['e901', 'Beeswax'], ['e938', 'Argon'], ['e941', 'Nitrogen']]),
]);

export function lookupAdditive(code) {
  const c = code.toLowerCase();
  // e322i -> e322, but keep e150d and e927a, which are listed in full.
  return ADDITIVES.get(c) || ADDITIVES.get(c.replace(/(\d)[a-z]+$/, '$1')) ||
    { e: c, name: '', level: 'none', why: 'This app has no rating for it.' };
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NAME_PATTERNS = [...ADDITIVES.values()].filter(a => a.e !== 'e460' && a.e !== 'e941')
  .map(a => [a.e, new RegExp(`\\b(${[a.name, ...a.alias].map(esc).join('|')})\\b`, 'i')]);

/** Find additives in label text, by E/INS number or by name. */
export function findAdditives(text) {
  const found = new Set();
  for (const m of text.matchAll(/\b(?:E|INS)[\s-]?(\d{3,4})\s?(?:\(?([a-e])\)?(?![a-z]))?/gi)) found.add('e' + m[1] + (m[2] || '').toLowerCase());
  for (const [e, re] of NAME_PATTERNS) if (re.test(text)) found.add(e);
  return [...found];
}
