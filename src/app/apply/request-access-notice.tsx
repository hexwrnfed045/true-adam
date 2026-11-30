import Link from "next/link";
import { requestAccessMessages, type getRequestAccess, type RequestAccess } from "@/data/request-access";

type RequestAccessNoticeProps = {
  access: Exclude<ReturnType<typeof getRequestAccess>, "allowed">;
  requiredRole: RequestAccess;
  returnTo: string;
};

export function RequestAccessNotice({ access, requiredRole, returnTo }: RequestAccessNoticeProps) {
  return (
    <aside className="runway-apply-form">
      <h3>
        {access === "sign-in" ? "Войдите, чтобы продолжить" : "Для этой формы нужна другая роль"}
      </h3>
      <p>{requestAccessMessages[requiredRole]}</p>
      {access === "sign-in" ? (
        <p className="runway-apply-signin">
          <Link href={{ pathname: "/login", query: { returnTo } }}>Войти</Link>
          {" или "}
          <Link href={{ pathname: "/register", query: { returnTo } }}>зарегистрироваться</Link>
        </p>
      ) : (
        <Link className="runway-apply-request-link" href="/profile">Посмотреть роли в профиле</Link>
      )}
    </aside>
  );
}
