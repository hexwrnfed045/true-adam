import type { StaticImageData } from "next/image";
import franciscoPortrait from "./portraits/francisco-lachowski.jpg";
import seanPortrait from "./portraits/sean-opry-lofficiel-portrait.webp";
import jordanPortrait from "./portraits/jordan-barrett.jpg";
import marlonPortrait from "./portraits/marlon-teixeira.jpg";
import cindyPortrait from "./portraits/cindy-bruna.jpg";
import jonPortrait from "./portraits/jon-kortajarena.jpg";
import alessandraPortrait from "./portraits/alessandra-ambrosio.jpg";
import luckyPortrait from "./portraits/lucky-blue-smith.jpg";

export interface ModelPhoto {
  image: StaticImageData;
  author: string;
  source: string;
  license?: string;
  licenseUrl?: string;
  shoot?: string;
  position?: string;
}

interface RunwayModel {
  slug: string;
  name: string;
  photo: ModelPhoto;
}

const ccBy = {
  license: "CC BY 2.0",
  licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
};

const ccBySa = {
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
};

export const seanEditorial = {
  shoot: "L’Officiel Hommes Italia, 2023",
  author: "Edgar Vazquez",
  source: "https://www.lofficielitalia.com/uomo/sean-o-pry-modello-editoriale-moda-uomo-autunno-inverno-2023-24",
};

export const models = [
  {
    slug: "francisco-lachowski",
    name: "Francisco “Chico” Lachowski",
    photo: {
      image: franciscoPortrait,
      author: "Sara Cimino",
      source: "https://commons.wikimedia.org/wiki/File:Francisco_Lachowski_2011.jpg",
      ...ccBy,
    },
  },
  {
    slug: "sean-opry",
    name: "Sean O’Pry",
    photo: {
      image: seanPortrait,
      ...seanEditorial,
    },
  },
  {
    slug: "jordan-barrett",
    name: "Jordan Barrett",
    photo: {
      image: jordanPortrait,
      author: "Stefan Heesch / Nordfriisk Photography",
      source: "https://commons.wikimedia.org/wiki/File:Jordan-barrett-mbfw-march-2022-fashion-week-berlin.jpg",
      ...ccBySa,
    },
  },
  {
    slug: "marlon-teixeira",
    name: "Marlon Teixeira",
    photo: {
      image: marlonPortrait,
      author: "Sara Cimino",
      source: "https://commons.wikimedia.org/wiki/File:Marlon_Teixeira.jpg",
      ...ccBy,
    },
  },
  {
    slug: "cindy-bruna",
    name: "Cindy Bruna",
    photo: {
      image: cindyPortrait,
      author: "Myles Kalus Anak Jihem",
      source: "https://commons.wikimedia.org/wiki/File:Cindy_Bruna_Paris_Fashion_Week_Spring_Summer_2019.jpg",
      position: "center top",
      ...ccBySa,
    },
  },
  {
    slug: "jon-kortajarena",
    name: "Jon Kortajarena",
    photo: {
      image: jonPortrait,
      author: "Pedro J Pacheco",
      source: "https://commons.wikimedia.org/wiki/File:Premios_Goya_2020_-_Jon_Kortajarena_(Cropped).jpg",
      ...ccBySa,
    },
  },
  {
    slug: "alessandra-ambrosio",
    name: "Alessandra Ambrosio",
    photo: {
      image: alessandraPortrait,
      author: "LucaFazPhoto",
      source: "https://commons.wikimedia.org/wiki/File:Alessandra_Abrosio_at_82nd_Venice_International_Film_Festival-3.jpg",
      position: "center top",
      ...ccBySa,
    },
  },
  {
    slug: "lucky-blue-smith",
    name: "Lucky Blue Smith",
    photo: {
      image: luckyPortrait,
      author: "Yoann Lothaire / other viewnewsmedia",
      source: "https://commons.wikimedia.org/wiki/File:Lucky_blue_smith_2019_1.jpg",
      license: "CC BY 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
    },
  },
] as const satisfies readonly RunwayModel[];

export type ModelSlug = (typeof models)[number]["slug"];
