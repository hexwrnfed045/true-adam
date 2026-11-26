import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/server/session";
import { listProfileMedia } from "@/server/profile-media";
import { logout } from "@/app/login/actions";
import { ProfilePhotoDelete, ProfilePhotoUploader } from "../media-form";
import { EditProfileForm } from "./edit-form";
import "../profile.css";

export const metadata: Metadata = { title: "Редактировать профиль | Runway Models" };

export default async function EditProfile() {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const { avatar } = listProfileMedia(account.id);
  return (
    <main className="account-editor runway-page">
      <Link className="account-back" href="/profile">← В профиль</Link>
      <h1>Редактировать профиль</h1>
      <section className="account-avatar-tools" aria-label="Фото профиля">
        <div className="account-avatar">
          {avatar ? <Image src={avatar.src} alt="Мой аватар" fill unoptimized sizes="90px" /> : account.name.trim().slice(0, 1)}
        </div>
        <div><ProfilePhotoUploader kind="avatar" />
          {avatar && <ProfilePhotoDelete id={avatar.id} label="Удалить аватар" />}
        </div>
      </section>
      <EditProfileForm initialName={account.name} initialBio={account.bio} />
      <form action={logout} className="account-signout">
        <span>{account.email}</span>
        <button className="account-text-button" type="submit">Выйти из аккаунта</button>
      </form>
    </main>
  );
}
