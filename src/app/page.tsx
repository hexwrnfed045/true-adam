import Image from "next/image";
import Link from "next/link";
import { PhotoCredit } from "@/components/photo-credit";
import { models } from "@/data/models";
import "./roster.css";

export default function Home() {
  return (
    <main className="runway-page runway-roster">
      <header className="runway-roster-heading">
        <h1>Модели</h1>
        <p>Balmain · Париж 2016</p>
      </header>

      <ul className="runway-portraits" aria-label="Каталог моделей">
        {models.map(({ slug, name, photo }, index) => (
          <li key={slug} style={{ animationDelay: (index * 42) + "ms" }}>
            <article className="runway-model">
              <Link
                href={"/models/" + slug}
                className="runway-portrait-link"
                aria-label={"Портфолио " + name}
              >
                <div className="runway-portrait-frame">
                  <Image
                    src={photo.image}
                    alt={name}
                    fill
                    preload={index === 0}
                    sizes="(min-width: 60rem) 22vw, (min-width: 23rem) 44vw, 92vw"
                    style={"position" in photo ? { objectPosition: photo.position } : undefined}
                  />
                </div>
                <div className="runway-portrait-caption">
                  <h2 lang="en">{name}</h2>
                  <span className="runway-portrait-arrow" aria-hidden="true">↗</span>
                </div>
              </Link>
              <Link href={"/models/" + slug + "/contact"} className="runway-portrait-action" aria-label={"Связаться по модели " + name}>
                Связаться
              </Link>
              <p className="runway-model-credit">
                <PhotoCredit photo={photo} />
              </p>
            </article>
          </li>
        ))}
      </ul>
    </main>
  );
}
