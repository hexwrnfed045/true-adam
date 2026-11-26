import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { models } from "@/data/models";
import { getRoleLabel } from "@/data/account-roles";
import { getCurrentAccount } from "@/server/session";
import { listAccountActivity } from "@/server/application-store.mjs";
import { listProfileMedia } from "@/server/profile-media";
import { ProfilePhotoUploader } from "./media-form";
import { ProfileGallery } from "./profile-gallery";
import "./profile.css";

export const metadata: Metadata = { title: "Профиль | Runway Models" };

function GuestProfile() {
  return (
    <main className="account-page runway-page">
      <header className="account-header">
        <div className="account-avatar account-brand-avatar" aria-hidden="true">RM.</div>
        <div className="account-heading">
          <p className="account-kicker">Профиль проекта</p>
          <h1 lang="en">Runway Models</h1>
          <p className="account-intro">Создайте свой профиль, чтобы собрать портфолио и видеть отправленные заявки.</p>
          <div className="account-actions">
            <Link className="account-button account-primary" href="/register">Создать профиль</Link>
            <Link className="account-button" href="/login">Войти</Link>
          </div>
        </div>
      </header>
      <section aria-labelledby="discover-heading">
        <div className="account-section-bar">
          <h2 id="discover-heading">Каталог моделей</h2>
          <span>{models.length} моделей</span>
        </div>
        <div className="account-grid">
          {models.map(({ slug, name, photo }, index) => (
            <Link className="discovery-tile" key={slug} href={`/models/${slug}`} aria-label={`Портфолио ${name}`}>
              <Image src={photo.image} alt="" fill sizes="(min-width: 62rem) 19rem, 31vw"
                loading={index < 3 ? "eager" : "lazy"}
                style={{objectPosition: "position" in photo ? photo.position : "50% 28%"}} />
              <span lang="en">{name}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

const date = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Oral" });
const activityLabels: Record<string, string> = {
  application: "Заявка", registration: "Запись", inquiry: "Обращение", "model-inquiry": "Запрос по модели",
};

export default async function ProfilePage({ searchParams }: {
  searchParams: Promise<{ tab?: string | string[]; portfolio?: string; updated?: string }>;
}) {
  const account = await getCurrentAccount();
  if (!account) return <GuestProfile />;

  const media = listProfileMedia(account.id);
  const activity = listAccountActivity(account.id);
  const query = await searchParams;
  const requests = query.tab === "requests";
  const initials = account.name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join("");
  return (
    <main className="account-page runway-page">
      <header className="account-header">
        <Link className="account-avatar" href="/profile/edit" aria-label="Изменить фото профиля">
          {media.avatar
            ? <Image src={media.avatar.src} alt="" fill sizes="130px" unoptimized />
            : <span aria-hidden="true">{initials}</span>}
        </Link>
        <div className="account-heading">
          <p className="account-kicker">Мой профиль</p>
          <h1>{account.name}</h1>
          <ul className="account-roles" aria-label="Роли аккаунта">
            {account.roles.map(role => (
              <li key={role.id}>{getRoleLabel(role.id)}{role.status === "pending" && <span> · на подтверждении</span>}</li>
            ))}
          </ul>
          {account.bio && <p className="account-intro account-bio">{account.bio}</p>}
          <div className="account-actions">
            <Link className="account-button" href="/profile/edit">Редактировать профиль</Link>
            <Link className="account-button" href="/profile/portfolio">Портфолио для заявок</Link>
          </div>
        </div>
      </header>
      {query.portfolio === "saved" && <p className="account-save-status" role="status">Портфолио для новых заявок сохранено.</p>}
      <nav className="account-tabs" aria-label="Разделы профиля">
        <Link href="/profile" scroll={false} aria-current={requests ? undefined : "page"}>Портфолио <span>{media.photos.length}</span></Link>
        <Link href="/profile?tab=requests" scroll={false} aria-current={requests ? "page" : undefined}>Мои заявки <span>{activity.length}</span></Link>
      </nav>
      {requests ? (
        <section aria-label="Мои заявки">
          {activity.length > 0 ? (
            <ul className="account-activity">
              {activity.map(item => (
                <li id={`request-${item.id}`} key={item.kind + item.id}>
                  <div>
                    <span>{activityLabels[item.kind] ?? "Обращение"}</span><h2>{item.title}</h2>
                  </div>
                  <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
                  <div className="account-request-actions">
                    <Link className="account-button" href={`/profile/requests/${item.id}/edit`}>Редактировать</Link>
                    <Link className="account-text-button" href={`/profile/requests/${item.id}`}>
                      {item.hasPortfolio ? "Отправленное портфолио" : "Подробнее"}
                    </Link>
                    {query.updated === item.id && <p role="status">Изменения сохранены.</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="account-empty">
              <h2>Пока нет заявок</h2>
              <p>Здесь появятся заявки и запросы по моделям, которые вы отправите из этого аккаунта.</p>
              <Link className="account-button" href="/castings">Посмотреть кастинги</Link>
            </div>
          )}
        </section>
      ) : (
        <section aria-label="Моё портфолио">
          <div className={media.photos.length ? "account-gallery-tools" : "account-empty"}>
            {media.photos.length === 0 && <><h2>Добавьте первый кадр</h2><p>Фотографии соберутся здесь в ваше личное портфолио.</p></>}
            <ProfilePhotoUploader kind="photo" />
          </div>
          {media.photos.length > 0 && <ProfileGallery photos={media.photos} />}
        </section>
      )}
    </main>
  );
}
