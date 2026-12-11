"use client";
import { useEffect, useMemo, useState } from "react";

type Deal = { buyDesk:{bank_name:string;branch_name:string;address:string}; sellDesk:{bank_name:string;branch_name:string;address:string}; buyRate:number; sellRate:number; usd:number; netProfit:number };
type Desk = { id:string; bank_name:string; branch_name:string; address:string; zone:string; phone:string|null; opening_hours:string|null };
type LiveDesk = { id:string; bankName:string; branchName:string; address:string; zone:string; phone:string|null; openingHours:string|null; latitude?:number|null; longitude?:number|null };
type LiveRoute = { buyDesk:LiveDesk; sellDesk:LiveDesk; buyRate:number; sellRate:number; usdAmount:number; netProfitRub:number; profitTier:"3_5"|"5_8"|"8_plus"; feesRub:number; confidence:string; availability:string; warnings:string[]; travelEstimate?:{minutes:number|null;distanceKm:number|null;method:string;mapsUrl:string|null;note:string} };
const money = (n:number) => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(n)+" ₽";

export default function Home() {
  const [tab,setTab] = useState("deals");
  const [capital,setCapital] = useState(600000);
  const [scanCapital,setScanCapital] = useState(600000);
  const [editing,setEditing] = useState(false);
  const [deals,setDeals] = useState<Deal[]>([]);
  const [desks,setDesks] = useState<Desk[]>([]);
  const [liveDesks,setLiveDesks] = useState<LiveDesk[]>([]);
  const [liveRoutes,setLiveRoutes] = useState<LiveRoute[]>([]);
  const [coverage,setCoverage] = useState<any>(null);
  const [providers,setProviders] = useState<any[]>([]);
  const [scanUpdatedAt,setScanUpdatedAt] = useState<string|null>(null);
  const [scanning,setScanning] = useState(false);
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
    } catch { setStatus("База сделок недоступна; независимый сканер работает отдельно"); }
  }

  async function scanLive() {
    if (scanning) return;
    setScanning(true);
    try {
      const r = await fetch("/api/scanner/scan?capital="+encodeURIComponent(String(scanCapital)),{cache:"no-store"});
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Ошибка сканирования");
      setCoverage(j.coverage || null);
      setProviders(j.providers || []);
      setLiveRoutes(j.routes || []);
      setLiveDesks(j.desks || []);
      setScanUpdatedAt(j.generatedAt || new Date().toISOString());
    } catch (error) {
      setProviders([{provider:"Сканер",errors:[{message:error instanceof Error?error.message:"Ошибка запроса"}]}]);
    } finally { setScanning(false); }
  }

  useEffect(()=>{
    load(); scanLive();
    const t=setInterval(()=>{load();scanLive();},300000);
    return ()=>clearInterval(t);
  },[scanCapital]);

  const filtered = useMemo(()=>deals.filter(d => zone==="all" || [d.buyDesk,d.sellDesk].every(x => (x as any).zone===zone)),[deals,zone]);
  const liveFiltered = useMemo(()=>liveRoutes.filter(d => zone==="all" || [d.buyDesk,d.sellDesk].every(x => x.zone===zone)),[liveRoutes,zone]);
  const profitTiers = [
    { id:"3_5", title:"3 000–5 000 ₽", hint:"Базовый уровень" },
    { id:"5_8", title:"5 000–8 000 ₽", hint:"Средний уровень" },
    { id:"8_plus", title:"От 8 000 ₽", hint:"Лучшие связки" },
  ] as const;
  const nav = [["deals","Связки"],["banks","Кассы"],["history","История"],["settings","Настройки"]];
  const scanTime = scanUpdatedAt ? new Date(scanUpdatedAt).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit",second:"2-digit"}) : "ещё не запускался";

  return <main className="shell">
    <header><div><div className="eyebrow">MOSCOW · CASH USD/RUB</div><h1>Arbitrage <span>Radar</span></h1></div><div className="live"><i/> СКАНЕР</div></header>
    <section className="capital"><div><small>РАБОЧИЙ КАПИТАЛ</small><strong>{money(capital)}</strong></div><button onClick={()=>setEditing(!editing)}>Изменить</button></section>
    {editing && <section className="edit"><label htmlFor="capital">Капитал, ₽</label><input id="capital" type="number" min="1" value={capital} onChange={e=>setCapital(Math.max(1,Number(e.target.value)||1))}/><button onClick={()=>{setScanCapital(capital);setEditing(false);}}>Сохранить</button></section>}
    <div className="status"><span className="dot"/> {status} <button onClick={load}>Обновить базу</button></div>
    <nav>{nav.map(([id,label])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{label}</button>)}</nav>

    {tab==="deals" && <section>
      <div className="scanner-panel">
        <div className="scanner-panel-head"><div><small>ОФИЦИАЛЬНЫЕ ИСТОЧНИКИ</small><h2>Сканирование банков</h2></div><button onClick={scanLive} disabled={scanning}>{scanning?"Сканирую…":"Сканировать сейчас"}</button></div>
        {coverage ? <div className="coverage-grid">
          <div><strong>{coverage.cashDesksDiscovered}</strong><small>касс найдено</small></div>
          <div><strong>{coverage.cashDesksInsideTtkReviewed}</strong><small>внутри ТТК</small></div>
          <div><strong>{coverage.branchSpecificQuotes}</strong><small>котировок</small></div>
          <div><strong>{coverage.routeEligibleQuotes}</strong><small>котировок в зоне</small></div>
          <div><strong>{coverage.profitableRoutes}</strong><small>доходных связок</small></div>
        </div> : <p className="scanner-muted">Ожидаем первый ответ официальных источников.</p>}
        <div className="provider-list">{providers.map((p,i)=><div key={p.provider+i}><b>{p.provider}</b><span>{p.desks} касс · {p.quotes} котировок</span>{(p.errors||[]).map((e:any,j:number)=><small className="provider-error" key={j}>{e.message}</small>)}</div>)}</div>
        <div className="scanner-foot">Последнее сканирование: {scanTime} · автообновление каждые 5 минут при открытом приложении</div>
      </div>
      <div className="section-head"><div><small>ТРИ УРОВНЯ ЧИСТОЙ ПРИБЫЛИ · ОТ 3 000 ₽</small><h2>Доходные связки</h2></div><select value={zone} onChange={e=>setZone(e.target.value)}><option value="all">Все зоны</option><option value="inside_ttk">Внутри ТТК</option><option value="ttk_to_mkad">ТТК — МКАД</option></select></div>
      {liveFiltered.length===0 && <div className="empty"><b>{coverage && coverage.profitableRoutes===0?"На текущем срезе связок от 3 000 ₽ нет":"Доходные связки ещё не получены"}</b><p>Показываем положительные маршруты с чистой прибылью от 3 000 ₽. Неизвестная зона, неподтверждённое наличие и комиссии остаются предупреждениями.</p></div>}
      {profitTiers.map(tier=>{
        const tierRoutes=liveFiltered.filter(d=>d.profitTier===tier.id);
        return <div className="profit-tier" key={tier.id}>
          <div className="section-head"><div><small>{tier.hint.toUpperCase()}</small><h3>{tier.title}</h3></div><span className="count-pill">{tierRoutes.length} связок</span></div>
          {tierRoutes.map((d,i)=><article className="deal" key={tier.id+"-"+i}><div className="deal-top"><span>LIVE · {tier.title.toUpperCase()} · #{i+1}</span><b className="profit">+{money(d.netProfitRub)}</b></div><div className="route"><div><small>ПОКУПКА USD</small><b>{d.buyDesk.bankName} · {d.buyDesk.branchName}</b><p>{d.buyDesk.address}</p><strong>{d.buyRate.toFixed(2)} ₽/$</strong></div><div className="arrow">→</div><div><small>ПРОДАЖА USD</small><b>{d.sellDesk.bankName} · {d.sellDesk.branchName}</b><p>{d.sellDesk.address}</p><strong>{d.sellRate.toFixed(2)} ₽/$</strong></div></div><footer>Объём: {d.usdAmount.toLocaleString("ru-RU")} $ · Комиссии/резерв: {money(d.feesRub)} · {d.confidence==="indicative"?"Предварительная":d.confidence}</footer><div className="travel-estimate"><div><small>ВРЕМЯ МЕЖДУ КАССАМИ</small><b>{d.travelEstimate?.minutes!=null?`≈ ${d.travelEstimate.minutes} мин`:"Пока неизвестно"}</b>{d.travelEstimate?.distanceKm!=null&&<span>По прямой: {d.travelEstimate.distanceKm.toLocaleString("ru-RU")} км</span>}<p>{d.travelEstimate?.note||"Нет данных для оценки времени."}</p></div>{d.travelEstimate?.mapsUrl&&<a href={d.travelEstimate.mapsUrl} target="_blank" rel="noreferrer">Маршрут на общественном транспорте ↗</a>}</div>{d.warnings.map((w,i)=><p className="route-warning" key={i}>{w}</p>)}</article>)}
        </div>;
      })}
      {filtered.length>0 && <><h2 className="subheading">Сохранённые связки</h2>{filtered.map((d,i)=><article className="deal" key={"saved-"+i}><div className="deal-top"><span>ИСТОРИЧЕСКАЯ СВЯЗКА #{i+1}</span><b className="profit">+{money(d.netProfit)}</b></div><div className="route"><div><small>ПОКУПКА USD</small><b>{d.buyDesk.bank_name}</b><p>{d.buyDesk.address}</p><strong>{d.buyRate.toFixed(2)} ₽/$</strong></div><div className="arrow">→</div><div><small>ПРОДАЖА USD</small><b>{d.sellDesk.bank_name}</b><p>{d.sellDesk.address}</p><strong>{d.sellRate.toFixed(2)} ₽/$</strong></div></div><footer>Объём: {d.usd.toLocaleString("ru-RU")} $</footer></article>)}</>}
    </section>}

    {tab==="banks" && <section><div className="section-head"><div><small>ЖИВЫЕ ДАННЫЕ ИЗ БАНКОВ</small><h2>База касс</h2></div><span className="count-pill">{liveDesks.length} найдено</span></div>{liveDesks.length===0 && desks.length===0?<div className="empty">Сканирование ещё не вернуло кассы.</div>:liveDesks.map(d=><article className="list-item" key={d.id}><b>{d.bankName} · {d.branchName}</b><p>{d.address}</p><small>{d.zone} · {d.phone||"Телефон не указан"} · {d.openingHours||"Часы не указаны"}</small></article>)}</section>}
    {tab==="history" && <section><h2>История завершённых сделок</h2>{history.length===0?<div className="empty">Завершённых сделок пока нет.</div>:history.map((h,i)=><article className="list-item" key={i}>{JSON.stringify(h)}</article>)}</section>}
    {tab==="settings" && <section><h2>Настройки расчёта</h2><div className="setting"><span>Комиссия за всю сумму</span><b>200 ₽</b></div><div className="setting"><span>Уровни чистой прибыли</span><b>3–5 тыс. · 5–8 тыс. · от 8 тыс. ₽</b></div><div className="setting"><span>Срок жизни котировки</span><b>5 минут</b></div><div className="setting"><span>Направление</span><b>Покупка по bank_sells → продажа по bank_buys</b></div><p className="note">Прозвон не влияет на выдачу связки. Курс и расчёт показываются по свежим опубликованным данным; исполнитель самостоятельно проверяет по телефону курс, наличие наличных и комиссию перед выездом.</p></section>}
    <div className="disclaimer">Источники: официальные страницы банков. Нет подтверждённой доходности — нет фиктивных связок.</div>
  </main>;
}
