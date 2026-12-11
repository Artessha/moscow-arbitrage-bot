import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { scanDeals } from "@/lib/scanner";
import type { CashDesk, Quote } from "@/lib/types";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!supabase) return NextResponse.json({deals:[],desks:[],history:[],message:"Supabase не подключён — добавьте переменные окружения."});
  const [{data:desks,error:deskError},{data:quotes,error:quoteError},{data:history,error:historyError}] = await Promise.all([
    supabase.from("cash_desks").select("*").order("bank_name"),
    supabase.from("quotes").select("*").order("observed_at",{ascending:false}).limit(1000),
    supabase.from("completed_deals").select("*").order("completed_at",{ascending:false}).limit(100)
  ]);
  const error = deskError || quoteError || historyError;
  if (error) return NextResponse.json({error:error.message},{status:500});
  const deals = scanDeals((desks||[]) as CashDesk[],(quotes||[]) as Quote[],600000);
  return NextResponse.json({deals,desks:desks||[],history:history||[],message:`Касс: ${(desks||[]).length}; свежих котировок: ${(quotes||[]).filter((q:any)=>Date.now()-new Date(q.observed_at).getTime()<=1800000).length}.`});
}
