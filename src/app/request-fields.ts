const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

function readField(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function readRequestContact(data: FormData) {
  const name = readField(data, "name");
  const email = readField(data, "email");
  if (!name || name.length > 100) return { ok: false, message: "Укажите имя длиной до 100 символов." } as const;
  if (email.length > 254 || !emailPattern.test(email)) {
    return { ok: false, message: "Укажите действительный адрес электронной почты." } as const;
  }
  return { ok: true, name, email } as const;
}

export function readInquiryMessage(data: FormData) {
  const message = readField(data, "message");
  if (!message || message.length > 2000) return { ok: false, message: "Напишите сообщение длиной до 2000 символов." } as const;
  return { ok: true, message } as const;
}
