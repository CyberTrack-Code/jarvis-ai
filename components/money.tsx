"use client";

import { useId,useState } from "react";
import { dayLabel } from "../lib/dates";
import { categories,type State } from "../lib/domain";
import type { Save } from "./home-chat";
import { FileImport } from "./connectors";
import { Button,currency,Emblem,Empty,Filters,Icon,Modal,Progress,Section,Tile } from "./ui";

const accents = ["#0284c7","#239edb","#58c1f0","#addff6"];
const filters = ["All","Income",...categories] as const;
type Category = typeof filters[number];
type MoneyAction = "Deposit"|"Transfer"|"Budget"|"Add Transaction";

function Sparkline({values}:{values:number[]}) {
  const id = useId();
  if (values.length<2) return null;
  const lowest = Math.min(...values);
  const range = Math.max(1,Math.max(...values)-lowest);
  const line = values.map((value,index) => `${index===0 ? "M" : "L"}${2+293*index/(values.length-1)} ${92-78*(value-lowest)/range}`).join(" ");
  return <svg className="sparkline" viewBox="0 0 300 103" aria-hidden="true" preserveAspectRatio="none">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="#38BDF8" stopOpacity=".45"/><stop offset="1" stopColor="#38BDF8" stopOpacity="0"/></linearGradient></defs>
    <path fill={`url(#${id})`} d={`${line} V103 H2Z`}/>
    <path fill="none" stroke="#0284c7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d={line}/>
  </svg>;
}

export function Money({state,save,onState}:{state:State;save:Save;onState:(state:State)=>void}) {
  const [filter,setFilter] = useState<Category>("All");
  const [action,setAction] = useState<MoneyAction>();
  const [importing,setImporting]=useState(false);
  const spendingTotal = state.spending.reduce((total,row) => total+row.cents,0);
  const selected = state.spending.find(row => row.category === filter);
  const rows = state.transactions.filter(row => filter === "All" || row.category === filter);
  const budgetProgress = state.budget ? spendingTotal/state.budget*100 : 0;
  return <div className="view">
    <section className="glass balance-card" aria-label="Total balance">
      <div><span>Total Balance</span><strong>{currency(state.balance)}</strong>
        <small className={state.monthChange>=0 ? "positive" : "negative"}><Icon name="up" size={17}/>{state.monthChange>0 ? "+" : ""}{state.monthChange}% This Month</small></div>
      <Sparkline values={state.balanceHistory}/>
    </section>
    <div className="quick-grid four">
      <Tile icon="deposit" label="Deposit" onClick={() => setAction("Deposit")}/>
      <Tile icon="transfer" label="Transfer" onClick={() => setAction("Transfer")}/>
      <Tile icon="pie" label="Budget" onClick={() => setAction("Budget")}/>
      <Tile icon="plus" label="Add Transaction" onClick={() => setAction("Add Transaction")}/>
    </div>
    <Section title="Spending Overview" className="padded-section glass">
      <div className="spending">
        <div className="donut" aria-label={selected ? selected.category : "Total spending"}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="47" fill="none" stroke="#d6ebf6" strokeWidth="18"/>
            {state.spending.map(({category,percent},index) => {
              const offset = state.spending.slice(0,index).reduce((sum,row) => sum + row.percent,0);
              return <circle key={category} cx="60" cy="60" r="47" fill="none" stroke={accents[index]} strokeWidth="18" opacity={!selected || category===selected.category ? 1 : .25}
                pathLength="100" strokeDasharray={`${Math.max(0,percent-0.45)} 100`} strokeDashoffset={-offset} transform="rotate(-90 60 60)"/>;
            })}
          </svg>
          <div><strong>{currency(selected?.cents ?? spendingTotal,false)}</strong><small>{selected?.category ?? "This Month"}</small></div>
        </div>
        <div className="spending-legend" role="group" aria-label="Spending categories">{state.spending.map(({category,percent},index) =>
          <button key={category} type="button" aria-pressed={filter === category} onClick={() => setFilter(filter === category ? "All" : category as Category)}>
            <i style={{background:accents[index]}}/><span>{category}</span><strong>{Math.round(percent)}%</strong>
          </button>)}</div>
      </div>
    </Section>
    <Section title="Recent Transactions" className="glass padded-section" action={<Button icon="plus" className="compact" onClick={()=>setImporting(true)}>Import CSV</Button>}>
      <Filters options={filters} value={filter} onSelect={setFilter} label="Filter transactions"/>
      <div className="inner-list">{rows.length ? rows.map(row => <div className="list-row" key={row.id}>
        <Emblem icon={row.cents>0 ? "dollar" : row.category==="Needs" ? "cart" : "bag"}/>
        <div className="row-copy"><strong>{row.title}</strong><small>{dayLabel(row.day,{month:"short",day:"numeric",year:"numeric"})} · {row.category}</small></div>
        <strong className={row.cents>0 ? "positive" : ""}>{row.cents>0 ? "+" : "−"}{currency(Math.abs(row.cents))}</strong>
      </div>) : <Empty>No transactions in this category.</Empty>}</div>
    </Section>
    {importing && <FileImport kind="bank" onState={onState} onClose={()=>setImporting(false)}/>}
    {action && <Modal title={action} onClose={() => setAction(undefined)}>
      <form className="form" onSubmit={async event => {
        event.preventDefault();const fields = new FormData(event.currentTarget);
        const cents = Math.round(Number(fields.get("amount"))*100);
        const kind = action === "Deposit" ? "deposit" : action === "Transfer" ? "transfer" : String(fields.get("kind")) as "income"|"expense";
        const success = action === "Budget" ? await save({type:"budget",cents}) :
          await save({type:"transaction",transaction:{title:String(fields.get("title")),day:String(fields.get("day")),category:kind==="income" || kind==="deposit" ? "Income" : String(fields.get("category")) as typeof categories[number],kind,cents}});
        if (success) {setAction(undefined);setFilter("All");}
      }}>
        {action === "Budget" ? <>
          <p className="hint">{currency(spendingTotal)} of {currency(state.budget)} spent this month.</p><Progress label="Monthly budget used" value={budgetProgress}/>
        </> : <>
          <label>Description<input name="title" required maxLength={100} defaultValue={action === "Add Transaction" ? "" : action}/></label>
          <label>Date<input name="day" type="date" required defaultValue={state.today}/></label>
          {action === "Add Transaction" && <label>Type<select name="kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>}
          {action !== "Deposit" && <label>Outgoing category<select name="category" defaultValue={action==="Transfer" ? "Savings" : "Needs"}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>}
          {action !== "Add Transaction" && <p className="hint">Record a local ledger entry.</p>}
        </>}
        <label>{action === "Budget" ? "Monthly limit ($)" : "Amount ($)"}<input name="amount" type="number" min="0.01" max="10000000" step=".01" required defaultValue={action === "Budget" ? state.budget/100 : undefined}/></label>
        <Button type="submit" className="tint" icon="check">Save {action === "Add Transaction" ? "Transaction" : action}</Button>
      </form>
    </Modal>}
  </div>;
}
