# Food Lights

Scan a food barcode on your iPhone and get a red, amber or green rating of its nutrition and ingredients.
It is a web app: no Mac, Xcode or App Store account needed.

## Put it on your iPhone

1. Host this folder on any HTTPS site (iPhones only allow camera use over HTTPS). With GitHub Pages: repository **Settings → Pages → Deploy from a branch → main, / (root)**.
2. Open the address in **Safari**, tap **Share**, then **Add to Home Screen**.
3. Open Food Lights from the Home Screen and allow the camera.

## How the rating works

- **Nutrition**: sugars, saturated fat, salt and total fat against the UK front-of-pack traffic light limits, per 100 g/ml and per portion.
- **Calories**: per portion, per 100 g/ml, and as a share of 2,000 kcal a day. Shown for information; they don't change the light.
- **Ingredients**: additives, hydrogenated fats, syrups and palm oil, from `js/additives.js` and `js/rules.js`.
- **Gluten and lactose**: "free" is only shown when the pack is recorded as labelled that way (or it is plain water). It doesn't change the light; use the avoid list for that.
- **FODMAPs**: estimated in `js/fodmap.js` from the ingredients and their amounts. Not lab tested. It doesn't change the light.
- **Overall light**: points. Red nutrient 3 (6 if sugar or salt is over twice the red line), amber nutrient 1, red total fat 1, additive of concern 4,
  partially hydrogenated oil 6, ingredients to limit 1–2, ultra-processed 2, alcohol 3, fibre −1 or −2. Green is 0–2, amber 3–5, red 6+.
- **Health score**: the same points as a percentage. 75–100% is green, 50–74% amber, below 50% red (not healthy). No score is shown when data is missing or the food is on your avoid list.
- Unprocessed foods are never red on nutrition alone. Missing nutrition data is never shown as green.
- Anything on your avoid list makes the food red.

The overall light is this app's own summary. It is not medical advice, and allergy sufferers must check the pack.

## Trolley and swaps

- **Trolley score**: the plain average of every scored item, by pack. Finished shops are kept on the phone to show progress.
- **Healthier swaps**: foods of a similar type scoring at least 10 points more, from `data/swaps.json`. Avoid-list foods are never suggested.
- `data/swaps.json` is a list of popular UK products made by `node tools/build-swaps.mjs <cache-folder>`. Rebuild it when the scoring rules change.
  It is derived from Open Food Facts and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Calorie diary

- **Used** = resting energy (Mifflin-St Jeor) x everyday activity (1.2 to 1.5), plus logged exercise. Without personal details it assumes 2,000 kcal and 70 kg.
- **Exercise** = (MET - 1) x weight x hours, so resting energy isn't counted twice. MET values are in `js/diary.js`.
- Diary and personal details are stored only on the phone. A web app can't read Apple Health.

## Development

No build step. `npm start` serves it at http://localhost:8080 and `npm test` runs the rating tests.
When you change files in `vendor/`, raise the cache number in `sw.js`.

Product data: [Open Food Facts](https://world.openfoodfacts.org) (ODbL). Barcode reader: zxing-wasm (MIT). Typeface: Overpass (OFL).
Scans and settings stay on the phone; only the barcode number is sent, to Open Food Facts.
