import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/app/login/actions";
import { applicationReturnPath, isProgramReturnPath } from "@/app/login/return-path";
import { AccountForm } from "@/components/account-form";
import { getCurrentAccount } from "@/server/session";
import "../login/auth.css";

export const metadata: Metadata = {
  title: "Регистрация | Runway Models",
};

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { returnTo } = await searchParams;
  const destination = applicationReturnPath(returnTo);
  if (await getCurrentAccount()) redirect(destination ?? "/profile");
  let introduction = "Создайте аккаунт, чтобы отправлять заявки и отслеживать их в личном кабинете.";
  if (isProgramReturnPath(destination)) introduction = "Создайте аккаунт, чтобы отправить жалобу на событие.";
  else if (destination === "/feed") introduction = "Создайте аккаунт, чтобы публиковать посты и комментарии.";
  else if (destination) introduction = "После регистрации вы вернётесь к выбранной форме.";

  return (
    <main className="runway-page">
      <div className="runway-auth">
        <header className="runway-auth-header">
          <h1 id="auth-title">Регистрация</h1>
          <p>{introduction}</p>
          <p>Гостям открыт каталог и программа.</p>
          <Link href={{ pathname: "/login", query: destination ? { returnTo: destination } : undefined }}>
            Войти в аккаунт
          </Link>
        </header>
        <AccountForm mode="register" submit={register} returnTo={destination} />
      </div>
    </main>
  );
}
