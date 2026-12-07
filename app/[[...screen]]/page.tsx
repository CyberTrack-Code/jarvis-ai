import { notFound } from "next/navigation";
import { Shell } from "../../components/shell";
import { views,type View } from "../../components/navigation";
import { store } from "../../lib/store";
import { isDay } from "../../lib/dates";

export const dynamic = "force-dynamic";

export default async function Page({params,searchParams}: {params:Promise<{screen?:string[]}>;searchParams:Promise<{day?:string|string[]}>}) {
  const [{screen},{day}] = await Promise.all([params,searchParams]);
  const name = screen?.[0] ?? "home";
  if ((screen?.length ?? 0) > 1 || !Object.hasOwn(views,name)) notFound();
  return <Shell initial={store().state()} initialView={name as View} initialDay={name==="today" && isDay(day) ? day : undefined}/>;
}
