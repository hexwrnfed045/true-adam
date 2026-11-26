import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { getCurrentAccount } from "@/server/session";
import { login } from "./actions";
import { applicationReturnPath } from "./return-path";
import "./auth.css";

export const metadata: Metadata = {
  title: "Вход | Runway Models",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { returnTo } = await searchParams;
  const destination = applicationReturnPath(returnTo);
  if (await getCurrentAccount()) redirect(destination ?? "/profile");

  return (
    <main className="runway-page">
      <div className="runway-auth">
        <header className="runway-auth-header">
          <h1 id="auth-title">Вход</h1>
          <p>{destination ? "Войдите, чтобы вернуться к заявке с портфолио из профиля." : "Войдите в личный кабинет Runway Models."}</p>
          <Link href={{ pathname: "/register", query: destination ? { returnTo: destination } : undefined }}>
            Зарегистрироваться
          </Link>
        </header>
        <AccountForm mode="login" submit={login} returnTo={destination} />
      </div>
    </main>
  );
}
