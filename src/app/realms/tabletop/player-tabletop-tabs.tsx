"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, Bell, Store } from "lucide-react";
import { useConvergenceTabletop } from "@/features/convergence/tabletop-navigation";
import type { PlayerTabletopAlert } from "@/features/tabletop-operations/player-tabletop-navigation";
import styles from "./player-tabletop.module.css";

export function PlayerAlerts({alerts,sourceRequestCount,sourceRequests,hasShop,characterId,select}:{
  alerts:readonly PlayerTabletopAlert[]; sourceRequestCount:number; sourceRequests:ReactNode;
  hasShop:boolean; characterId:number; select:(id:string,request?:string)=>void;
}) {
  const searchParams = useSearchParams();
  const { playerPath } = useConvergenceTabletop();
  return (
      <section className={styles.section} aria-labelledby="tabletop-alerts-title">
        <header className={styles.sectionHeader}><h2 id="tabletop-alerts-title">Alerts</h2><span className={styles.alertCount}>{alerts.length + sourceRequestCount} active</span></header>
        {alerts.length ? <ul className={styles.alertList}>{alerts.map((alert) => {
          const Icon = Bell;
          return <li key={alert.key}>
            <Icon className={styles.alertIcon} size={21} aria-hidden="true" />
            <div><h3>{alert.title}</h3><p>{alert.detail}</p></div>
            <a href={alert.href + (searchParams.get("campaign") ? `&campaign=${searchParams.get("campaign")}` : "")} onClick={event=>{if(alert.requestKey && !event.ctrlKey && !event.metaKey && !event.shiftKey){event.preventDefault(); select("rolls",alert.requestKey);}}} className={styles.alertAction}>{alert.actionLabel}<ArrowRight size={16} aria-hidden="true" /></a>
          </li>;
        })}</ul> : sourceRequestCount ? null : <p className={styles.emptyCopy}>No active encounters or pending table requests.</p>}
        {sourceRequests}
        {hasShop ? <Link className={styles.shopTabLink} href={`${playerPath}?campaign=${searchParams.get("campaign") ?? ""}&character=${characterId}&tab=shop`}><Store size={17} aria-hidden="true" />Return to Shop<ArrowRight size={16} aria-hidden="true" /></Link> : null}
      </section>
  );
}
