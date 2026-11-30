import { userInfo } from "node:os";
import { AdminError, grantAdminByEmail } from "./admin-account-store.mjs";

const email = process.argv[2]?.trim().toLowerCase();

if (process.argv.length !== 3 || !email || email.length > 254 || !email.includes("@")) {
  console.error("Укажите почту: npm run admin:grant -- email@example.com");
  process.exitCode = 1;
} else {
  try {
    const granted = grantAdminByEmail(email, `Терминал (${userInfo().username})`);
    console.log(granted ? `Роль администратора выдана ${email}.` : `${email} уже администратор.`);
  } catch (error) {
    console.error(error instanceof AdminError ? error.message : "Не удалось назначить администратора.");
    process.exitCode = 1;
  }
}
