import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { isDay } from "../dates.ts";
import { categories } from "../domain.ts";
import { InputError } from "../store.ts";

const fields = {day:["date","posted date","posting date","transaction date"],title:["description","transaction description","merchant","name","payee"],
  amount:["amount","transaction amount","net amount"],debit:["debit","withdrawals","withdrawal"],credit:["credit","deposits","deposit"],category:["category","classification"],currency:["currency","currency code"]};

function cents(raw:string,optional=false) {
  if (!raw.trim() && optional) return 0;
  const value=raw.trim().replace(/\s/g,"").replace(/^\((.+)\)$/,"-$1").replace(/^([+-]?)\$/,"$1");
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) throw new InputError("An amount must use USD decimal notation.");
  const decimal=value.replace(/,/g,"");
  const parts=decimal.replace(/^[+-]/,"").split(".");
  const number=Number(parts[0])*100+Number((parts[1] ?? "").padEnd(2,"0"));
  if (!Number.isSafeInteger(number) || number>1000000000) throw new InputError("A statement amount exceeds the supported limit.");
  return decimal.startsWith("-") ? -number : number;
}

function date(raw:string) {
  const value=raw.trim();
  if (isDay(value)) return value;
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const candidate=m ? `${m[3]}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}` : "";
  if (!isDay(candidate)) throw new InputError("Use ISO dates or US month/day/year dates.");
  return candidate;
}

export function bankStatement(value:string) {
  let rows:string[][];
  try {
    rows=parse(value,{bom:true,skip_empty_lines:true,trim:true,max_record_size:4000}) as string[][];
  } catch { throw new InputError("The statement contains an invalid CSV row."); }
  if (rows.length<2 || rows.length>2001) throw new InputError("Import between 1 and 2,000 transactions.");
  const header=rows[0].map(field=>field.trim().toLowerCase().replace(/[_-]+/g," "));
  const locate=(kind:keyof typeof fields)=>header.findIndex(field=>fields[kind].includes(field));
  const index=Object.fromEntries((Object.keys(fields) as (keyof typeof fields)[]).map(kind=>[kind,locate(kind)])) as Record<keyof typeof fields,number>;
  if (index.day<0 || index.title<0 || (index.amount<0 && index.debit<0 && index.credit<0)) {
    throw new InputError("The CSV needs Date, Description, and Amount or debit/credit columns.");
  }
  const normalized=rows.slice(1).map((row,line)=>{
    try {
      if (index.currency>=0 && row[index.currency]?.trim().toUpperCase()!=="USD") throw new InputError("The ledger imports USD transactions only.");
      const day=date(row[index.day]);
      const title=row[index.title]?.trim();
      if (!title || title.length>100) throw new InputError("A transaction description must be 1–100 characters.");
      const amount=index.amount>=0 ? cents(row[index.amount]) : Math.abs(cents(row[index.credit] ?? "",true))-Math.abs(cents(row[index.debit] ?? "",true));
      if (!amount) throw new InputError("A transaction amount must be nonzero.");
      const category=amount>0 ? "Income" : (categories.find(item=>item.toLowerCase()===row[index.category]?.toLowerCase()) ?? "Needs");
      return {day,title,category,cents:Math.abs(amount),kind:amount>0 ? "income" as const : "expense" as const};
    } catch (error) {
      throw new InputError(`CSV row ${line+2}: ${error instanceof InputError ? error.message : "Invalid statement data."}`);
    }
  });
  return {type:"bankImport" as const,fingerprint:"bank:"+createHash("sha256").update(JSON.stringify(normalized)).digest("hex"),rows:normalized};
}
