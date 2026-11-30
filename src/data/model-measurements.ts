import type { ModelSlug } from "./models";

type Measurement<T> = T | { example: T };

interface ModelMeasurements {
  agency: string;
  source: string;
  height: number;
  weight: Measurement<number>;
  chest: Measurement<number>;
  waist: Measurement<number>;
  hips: Measurement<number>;
  shoe: number;
  clothing: Measurement<string>;
  eyes: Measurement<string>;
  hair: Measurement<string>;
}

export const modelMeasurements: Record<ModelSlug, ModelMeasurements> = {
  "francisco-lachowski": {
    agency: "MINT Artist Management",
    source: "https://www.mintartistmanagement.world/models/francisco-lachowski",
    height: 191, weight: { example: 82 }, chest: 100, waist: 77, hips: 86, shoe: 44.5,
    clothing: { example: "50 EU" },
    eyes: "Карие", hair: "Каштановые",
  },
  "sean-opry": {
    agency: "Success Men",
    source: "https://men.successmodels.com/en/models/main-board/3425-sean-o-pry/",
    height: 185, weight: { example: 78 }, chest: 101.5, waist: 78.5, hips: 88.5, shoe: 44.5, clothing: "48L",
    eyes: "Голубые", hair: "Светло-каштановые",
  },
  "jordan-barrett": {
    agency: "Modelwerk",
    source: "https://www.modelwerk.de/page/model-6749/Jordan_Barrett.html",
    height: 188, weight: { example: 77 }, chest: 96, waist: 79, hips: 95, shoe: 43, clothing: "48 EU",
    eyes: "Голубые", hair: "Светлые",
  },
  "marlon-teixeira": {
    agency: "Modelwerk",
    source: "https://www.modelwerk.de/page/model-4540/Marlon_Teixeira.html",
    height: 185, weight: { example: 79 }, chest: 98, waist: 76, hips: 92, shoe: 43, clothing: "48 EU",
    eyes: "Карие", hair: "Каштановые",
  },
  "cindy-bruna": {
    agency: "Makers / Metropolitan",
    source: "https://www.metropolitanmodels.com/makers/image/2198-cindy-b/",
    height: 180.5, weight: { example: 62 }, chest: 82, waist: 60, hips: 90, shoe: 39,
    clothing: { example: "36 EU" },
    eyes: "Карие", hair: "Тёмно-каштановые",
  },
  "jon-kortajarena": {
    agency: "Success Talents",
    source: "https://talents.successmodels.com/talents/main-board/1645-jon-kortajarena/bio/",
    height: 188, weight: { example: 81 }, chest: 102, waist: 82, hips: 100, shoe: 44, clothing: "50L",
    eyes: "Зелёные", hair: "Чёрные",
  },
  "alessandra-ambrosio": {
    agency: "Priscillas Model Management",
    source: "https://www.priscillas.com.au/mainboard-women/all/1077217/alessandra-ambrosio",
    height: 177, weight: { example: 60 }, chest: 86, waist: 61, hips: 86, shoe: 41, clothing: "34 EU",
    eyes: "Карие", hair: "Каштановые",
  },
  "lucky-blue-smith": {
    agency: "IMG Models Paris",
    source: "https://imgmodels.com/directory/paris/lucky-blue-smith/",
    height: 194, weight: { example: 84 }, chest: { example: 101 },
    waist: { example: 81 }, hips: { example: 98 }, shoe: 46, clothing: { example: "50 EU" },
    eyes: { example: "Голубые" }, hair: { example: "Светлые" },
  },
};
