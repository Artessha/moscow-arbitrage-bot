"use client";
import { useEffect, useMemo, useState } from "react";

type Deal = { buyDesk:{bank_name:string;branch_name:string;address:string}; sellDesk:{bank_name:string;branch_name:string;address:string}; buyRate:number; sellRate:number; usd:number; netProfit:number };
type Desk = { id:string; bank_name:string; branch_name:string; address:string; zone:string; phone:string|null; opening_hours:string|null };
const money = (n:number) => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(n)+" ₽";

export default function Home() {
  const [tab,setTab] = useState("deals");
  const [capital,setCapital] = useState(600000);
  const [editing,setEditing] = useState(false);
  const [deals,setDeals] = useState<Deal[]>([]);
  const [desks,setDesks] = useState<Desk[]>([]);
  const [status,setStatus] = useState("Котировки ещё не загружены");
  const [history,setHistory] = useState<any[]>([]);
  const [zone,setZone] = useState("all");

  async function load() {
    try {
      const r = await fetch("/api/dashboard",{cache:"no-store"});
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Ошибка загрузки");
      setDeals(j.deals || []); setDesks(j.desks || []); setHistory(j.history || []);
      setStatus(j.message || "Данные обновлены");
    } catch { setStatus("Не удалось получить данные сервера"); }
  }
  useEffect(()=>{ load(); const t=setInterval(load,60000); return ()=>clearInterval(t); },[]);
  const filtered = useMemo(()=>deals.filter(d => zone==="all" || [d.buyDesk,d.sellDesk].every(x => (x as any).zone===zone)),[deals,zone]);
  const nav = [["deals","Связки"],["banks","Кассы"],["history","История"],["settings","Настройки"]];
  return <main className="shell">
    <header><div><div className="eyebrow">MOSCOW · CASH USD/RUB</div><h1>Arbitrage <span>Radar</span></h1></div><div className="live"><i/> СКАНЕР</div></header>
    <section className="capital"><div><small>РАБОЧИЙ КАПИТАЛ</small><strong>{money(capital)}</strong></div><button onClick={()=>setEditing(!editing)}>Изменить</button></section>
    {editing && <section className="edit"><label htmlFor="capital">Капитал, ₽</label><input id="capital" type="number" min="1" value={capital} onChange={e=>setCapital(Math.max(1,Number(e.target.value)||1))}/><button onClick={()=>setEditing(false)}>Сохранить</button></section>}
    <div className="status"><span className="dot"/> {status} <button onClick={load}>Обновить</button></div>
    <nav>{nav.map(([id,label])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {tab==="deals" && <section><div className="section-head"><div><small>ТОЛЬКО ПОЛОЖИТЕЛЬНЫЙ РЕЗУЛЬТАТ</small><h2>Доходные связки</h2></div><select value={zone} onChange={e=>setZone(e.target.value)}><option value="all">Все зоны</option><option value="inside_ttk">Внутри ТТК</option><option value="ttk_to_mkad">ТТК — МКАД</option></select></div>
      {filtered.length===0?<div className="empty"><b>Пока нет подтверждённых расчётом связок</b><p>Нужны свежие курсы именно отдельных касс. Городские курсы и устаревшие данные исключаются.</p></div>:filtered.map((d,i)=><article className="deal" key={i}><div className="deal-top"><span>СВЯЗКА #{i+1}</span><b className="profit">+{money(d.netProfit)}</b></div><div className="route"><div><small>ПОКУПКА USD</small><b>{d.buyDesk.bank_name}</b><p>{d.buyDesk.address}</p><strong>{d.buyRate.toFixed(2)} ₽/$</strong></div><div className="arrow">→</div><div><small>ПРОДАЖА USD</small><b>{d.sellDesk.bank_name}</b><p>{d.sellDesk.address}</p><strong>{d.sellRate.toFixed(2)} ₽/$</strong></div></div><footer>Объём: {d.usd.toLocaleString("ru-RU")} $ · Комиссия: 200 ₽</footer></article>)}</section>}
    {tab==="banks" && <section><h2>База касс</h2>{desks.length===0?<div className="empty">База пока пуста. Добавьте проверенные отделения в Supabase.</div>:desks.map(d=><article className="list-item" key={d.id}><b>{d.bank_name} · {d.branch_name}</b><p>{d.address}</p><small>{d.zone} · {d.phone||"Телефон не указан"} · {d.opening_hours||"Часы не указаны"}</small></article>)}</section>}
    {tab==="history" && <section><h2>История завершённых сделок</h2>{history.length===0?<div className="empty">Завершённых сделок пока нет.</div>:history.map((h,i)=><article className="list-item" key={i}>{JSON.stringify(h)}</article>)}</section>}
    {tab==="settings" && <section><h2>Настройки расчёта</h2><div className="setting"><span>Комиссия за всю сумму</span><b>200 ₽</b></div><div className="setting"><span>Свежесть котировки</span><b>30 минут</b></div><div className="setting"><span>Направление</span><b>Покупка по bank_sells → продажа по bank_buys</b></div><p className="note">Котировки предварительные до самостоятельного звонка в кассу. Не выезжайте без проверки наличия валюты и курса.</p></section>}
    <div className="disclaimer">Курсы и наличие валюты требуют проверки в кассе. Нет реальных источников — нет фиктивных связок.</div>
  </main>;
}
