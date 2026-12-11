import { NextResponse } from "next/server";
export async function POST() {
  return NextResponse.json({error:"Изменение капитала будет доступно после подключения Telegram Mini App authentication и пользовательского профиля."},{status:501});
}
