import { seanEditorial, type ModelPhoto, type ModelSlug } from "./models";
import sean from "./portraits/sean-opry-lofficiel-street.webp";
import cindy from "./portraits/cindy-bruna-portfolio.jpg";
import jon from "./portraits/jon-kortajarena-portfolio.jpg";
import alessandra from "./portraits/alessandra-ambrosio-portfolio.jpg";
import lucky from "./portraits/lucky-blue-smith-portfolio.jpg";
import franciscoMavi from "./portraits/francisco-lachowski-mavi.webp";
import franciscoLiuJo from "./portraits/francisco-lachowski-liu-jo.webp";
import jordanLackOfColor from "./portraits/jordan-barrett-lack-of-color.webp";
import jordanMessika from "./portraits/jordan-barrett-messika.webp";
import marlonLofficiel from "./portraits/marlon-teixeira-lofficiel.webp";
import marlonColcci from "./portraits/marlon-teixeira-colcci.webp";
import seanStage from "./portraits/sean-opry-stage.webp";
import cindyRunway from "./portraits/cindy-bruna-runway.webp";
import jonRunway from "./portraits/jon-kortajarena-runway.webp";
import alessandraGrammys from "./portraits/alessandra-ambrosio-grammys.webp";
import luckyBackstage from "./portraits/lucky-blue-smith-backstage.webp";

const ccBy = { license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/" };
const ccByThree = { license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" };

export const extraModelPhotos: Record<ModelSlug, readonly [ModelPhoto, ...ModelPhoto[]]> = {
  "francisco-lachowski": [
    {
      image: franciscoMavi, shoot: "Mavi · All Blue, 2021", author: "Benny Horne",
      source: "https://www.thefashionisto.com/mavi-fall-2021-campaign/",
      position: "center top",
    },
    {
      image: franciscoLiuJo, shoot: "Liu Jo, весна–лето 2017", author: "Byron Mollinedo",
      source: "https://www.thefashionisto.com/francisco-lachowski-2017-liu-jo-spring-summer/",
    },
  ],
  "jordan-barrett": [
    {
      image: jordanLackOfColor, shoot: "Lack of Color · Soft Grandeur", author: "Robert Tilbury",
      source: "https://lackofcolor.com/blogs/lack-of-color/soft-grandeur-jordan-barrett-for-lack-of-color",
    },
    {
      image: jordanMessika, shoot: "Messika · Festive 2025", author: "Oliver Hadlee Pearch",
      source: "https://www.messika.com/uk_en/festive-season-campaign-messika-2025",
    },
  ],
  "marlon-teixeira": [
    {
      image: marlonLofficiel, shoot: "L’Officiel Hommes Brasil", author: "Fabio Bartelt",
      source: "https://zzotalents.com/talent/marlon-teixeira/",
    },
    {
      image: marlonColcci, shoot: "Colcci, весна–лето 2024", author: "Fernando Tomaz",
      source: "https://www.thefashionisto.com/marlon-teixeira-colcci-spring-2024-campaign/",
    },
  ],
  "sean-opry": [{
    image: sean, ...seanEditorial,
  }, {
    image: seanStage, author: "Denielle",
    source: "https://commons.wikimedia.org/wiki/File:Sean_O%27Pry_2015.jpg",
    license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
  }],
  "cindy-bruna": [{
    image: cindy, author: "Franz Johann Morgenbesser",
    source: "https://commons.wikimedia.org/wiki/File:Cindy_Bruna_posing.jpg",
    license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
  }, {
    image: cindyRunway, author: "Christopher Macsurak",
    source: "https://commons.wikimedia.org/wiki/File:Cindy_Bruna_Ohne_Titel_SS15.jpg",
    ...ccBy,
  }],
  "jon-kortajarena": [{
    image: jon, author: "Enric Fradera",
    source: "https://commons.wikimedia.org/wiki/File:080_Bcn_Fashion_Week_2014_20_(59793954).jpeg",
    ...ccByThree,
  }, {
    image: jonRunway, author: "Enric Fradera",
    source: "https://commons.wikimedia.org/wiki/File:080_Bcn_Fashion_Week_2014_36_(59793966).jpeg",
    ...ccByThree,
  }],
  "alessandra-ambrosio": [{
    image: alessandra, author: "Marcos Madi / O Boticário SPFW",
    source: "https://commons.wikimedia.org/wiki/File:Alessandra_Ambrosio_confirmando_o_laranja_como_tend%C3%AAncia_para_o_ver%C3%A3o_%40_S%C3%A3o_Paulo_Fashion_Week_em_Junho_de_2011.jpg",
    ...ccBy,
  }, {
    image: alessandraGrammys, author: "TNT Brasil",
    source: "https://commons.wikimedia.org/wiki/File:Alessandra_Ambrosio_Grammys_2024_02.jpg",
    ...ccByThree,
  }],
  "lucky-blue-smith": [{
    image: lucky, author: "Yoann Lothaire / other viewnewsmedia",
    source: "https://commons.wikimedia.org/wiki/File:Lucky_blue_smith_2019_3.jpg",
    ...ccByThree,
  }, {
    image: luckyBackstage, author: "Yoann Lothaire / other viewnewsmedia",
    source: "https://commons.wikimedia.org/wiki/File:Lucky_blue_smith_2019_2.jpg",
    ...ccByThree,
  }],
};

export const agencyGalleries: Record<string, { name: string; href: string } | undefined> = {
  "francisco-lachowski": {
    name: "Chapter Management",
    href: "https://www.chaptermgmt.co.uk/51-francisco-lachowski/",
  },
  "jordan-barrett": {
    name: "IMG Models",
    href: "https://imgmodels.com/directory/new-york/jordan-barrett-2/",
  },
  "marlon-teixeira": {
    name: "Marilyn Agency",
    href: "https://www.marilynagency.com/paris/main/men/marlon-teixeira/1342/",
  },
};
