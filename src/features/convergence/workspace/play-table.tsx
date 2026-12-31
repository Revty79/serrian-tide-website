"use client";
import { Favorites, FavoriteOptions, type Choice } from "./favorites";
import {SceneMap,Nearby} from "@/features/tabletop-map/board";
import type {AtTable} from "@/features/tabletop-session/commands";
import type {MapChoice} from "@/features/tabletop-map/publication";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Map, PanelsTopLeft, Settings2, SquareArrowOutUpRight, Table2 } from "lucide-react";
import { playerTabletopRequestAnchor } from "@/features/tabletop-operations/player-tabletop-navigation";
import { TableFrame } from "./frame";
import { defaultLayout, initialPlacement, raise, safeLayout, type Layout } from "./layout";
import { Percentile, Recent, type Receipt } from "./percentile";
import { ToolWindow } from "./tool-window";
import { Calculator, Preferences, Reference } from "./utilities";

export type Tool = {id:string; label:string; body:ReactNode; count?:number};
type TableProps = {
  favorites?:Choice[];
  scope:AtTable;maps?:MapChoice[];party?:{id:number;name:string;npc:boolean}[];
  role:"god"|"player"; account:string; title:string; campaign:number; tools:Tool[]; rolls:readonly Receipt[];
  live:ReactNode; context:ReactNode; actions:ReactNode; status:ReactNode; notice?:ReactNode;
  story:ReactNode; materials:ReactNode; inspector?:ReactNode; children?:ReactNode;
  selected:string; select:(id:string)=>void;
  partyList?:(focus:(id:number)=>void,current:string)=>ReactNode;
};

const extras = ["ledger","chat","reference","calculator","settings"];
const views = [["Narrative",BookOpen],["Table",Table2],["Map",Map]] as const;

export function PlayTable({favorites,partyList,scope,maps,party,role,account,title,campaign,tools,rolls,live,context,actions,status,notice,story,materials,inspector,children,selected,select}:TableProps) {
  const key = `serrian.table.layout.1:${encodeURIComponent(account)}:${role}`;
  const [layout,set] = useState(()=>defaultLayout(role));
  const [lookAt,focusOn]=useState("");
  const look=party?.some(p=>!p.npc&&(lookAt==="p"+p.id||lookAt==="g"+p.id))?lookAt:"";
  const [ready,start] = useState(false);
  const [message,tell] = useState("");
  const [menu,show] = useState<"tools"|"quick"|null>(null);
  const [bounds,resize] = useState({width:1,height:1});
  const [narrow,adapt] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLButtonElement>(null);
  const lastSelected = useRef("");
  const owner=favorites&&scope.player?{account,character:scope.player}:undefined;
  const names = [...tools.map(tool=>tool.id),...extras,...owner?["shortcuts"]:[]];
  const ids = names.join(",");
  const current = names.includes(selected) ? selected : "";
  const focus = useCallback((id:string) => requestAnimationFrame(()=>{
    const target = document.querySelector<HTMLElement>(`[data-tool="${id}"]`);
    target?.focus({preventScroll:true});
    const request = !location.hash && new URL(location.href).searchParams.get("request");
    if (request && id === "rolls") {
      const anchor = document.getElementById(playerTabletopRequestAnchor(request) ?? "");
      if (anchor && target?.contains(anchor)) { anchor.focus({preventScroll:true}); anchor.scrollIntoView({block:"nearest"}); }
    }
  }),[]);
  useEffect(()=>{
    const surface = area.current!;
    const observer = new ResizeObserver(()=>{
      resize({width:surface.clientWidth,height:surface.clientHeight});
      adapt(surface.clientWidth < 740 || surface.clientHeight < 320);
    });
    observer.observe(surface);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const frame = requestAnimationFrame(()=>{
      const allowed = ids.split(",");
      if (!ready) {
        let next = defaultLayout(role);
        try { next = safeLayout(JSON.parse(localStorage.getItem(key) || "null"), role, allowed); }
        catch { tell("Layout storage is unavailable. Changes will last for this tab."); }
        if (current) next = raise(next,current);
        set(next);
        start(true);
      } else if (current !== lastSelected.current) {
        const previous = lastSelected.current;
        set(old => current ? raise(old,current) : {...old,open:old.open.filter(id=>id!==previous)});
      }
      if (current && current !== lastSelected.current) focus(current);
      lastSelected.current = current;
    });
    return ()=>cancelAnimationFrame(frame);
  },[current,focus,ids,key,ready,role]);
  useEffect(()=>{
    if (!ready) return;
    const timer = setTimeout(()=>{
      try { localStorage.setItem(key, JSON.stringify(safeLayout(layout,role,ids.split(",")))); }
      catch { tell("Could not save the layout. Tools are still available in this tab."); }
    },130);
    return ()=>clearTimeout(timer);
  },[layout,key,role,ids,ready]);

  const update = (patch:Partial<Layout>)=>set(old=>({...old,...patch}));
  function open(id:string) {
    show(null);
    if (!names.includes(id)) return;
    set(old=>raise(old,id));
    if (current!==id) select(id);
    focus(id);
  }
  function dismiss(id:string, minimize:boolean) {
    set(old=>({...old, open:minimize?old.open:old.open.filter(item=>item!==id),
      minimized:minimize?[...old.minimized,id]:old.minimized.filter(item=>item!==id)}));
    if (current===id) {
      lastSelected.current = "";
      select("");
    }
    toolbar.current?.focus({preventScroll:true});
  }
  function popOut(companion:"ledger"|"sheet") {
    const url = new URL(location.href);
    url.searchParams.set("companion",companion);
    const popup = window.open(url.href,"_blank","popup,width=520,height=690");
    if (popup) { popup.opener=null; popup.focus(); }
    else { tell("Your browser blocked the pop-out. Keep using this panel or allow pop-ups for this site."); open(companion==="sheet"?"status":"ledger"); }
  }

  const available: Tool[] = [
    ...tools,
    ...owner&&favorites?[{id:"shortcuts",label:"Character favorites",body:<FavoriteOptions owner={owner} options={favorites}/>}]:[],
    {id:"ledger", label:"Roll history", body:<Recent rolls={rolls} motion={layout.motion}/>},
    {id:"reference", label:"Rules reference", body:<Reference/>},
    {id:"chat", label:"Campaign Chat", body:<>
      <a className="st-button" href={`/convergence/communication?campaign=${campaign}`}>Open full Campaign Communication</a>
      <iframe title="Campaign chat" className="ct-chat" src={`/convergence/communication?campaign=${campaign}`}/>
    </>},
    {id:"calculator",label:"Calculator",body:<Calculator/>},
  ];
  const all: Tool[] = [...available,{id:"settings",label:"Settings",body:<Preferences layout={layout} tools={available} update={update}
    reset={()=>{lastSelected.current=""; set(defaultLayout(role)); select(""); toolbar.current?.focus();}}/>}];
  const visible = layout.open.filter(id=>names.includes(id) && !layout.minimized.includes(id));
  const top = visible.at(-1);
  function shortcut(tool: Tool) {
    return <button key={tool.id} className="st-button" aria-pressed={visible.includes(tool.id)} onClick={()=>open(tool.id)}>
      {tool.label}{!!tool.count && <b>{tool.count}</b>}
    </button>;
  }
  const quick = ["scenes","npcs","encounters","checks","notes","handouts","conversation","chronicle"];
  return <TableFrame {...{title,live,context,actions,notice}} className="ct-play">
    <div className="ct-flex">
      <div id="table-modes" className="ct-line ct-modes ct-glass">
        {views.map(([view,Icon])=><button key={view} className="st-button" aria-pressed={layout.view===view} onClick={()=>update({view})}>
          <Icon size={16}/>{view}</button>)}
        <div className="ct-stat">{status}</div>
        {role==="god" && <button className="st-button is-primary" aria-expanded={menu==="quick"} onClick={()=>show(menu==="quick"?null:"quick")}>+ Quick Add</button>}
      </div>
      {message && <div className="ct-glass" role="status">{message} <button className="st-button" onClick={()=>tell("")}>Dismiss</button></div>}
      <div ref={area} className="ct-area" onKeyDown={e=>{if (e.key==="Escape" && menu) {show(null);toolbar.current?.focus();}}}>
        <div className="ct-board" data-inspector={!!inspector}>
          <section className="ct-stage ct-glass" aria-label={`${layout.view} view`}>
            {layout.view!=="Map"&&<Nearby key={[scope.campaign,scope.session,scope.scene,scope.player].join(":")} scope={scope} party={party} showMap={()=>update({view:"Map"})}/>}
            {layout.view==="Narrative" ? <div className="ct-story">{story}</div>
              : layout.view==="Table" ? <div className="ct-materials">
                <span className="ct-kicker">At the table</span>{materials}
                <button className="st-button" onClick={()=>open("conversation")}>Session Chat</button>
                <button className="st-button" onClick={()=>open("chat")}>Campaign Chat</button>
              </div> : <SceneMap look={look} change={focusOn} key={[scope.campaign,scope.session,scope.scene,scope.player].join(":")} scope={scope} maps={maps} party={party} back={()=>update({view:"Narrative"})}/>}
          </section>
          {inspector && <aside className="ct-inspect ct-glass">
            {partyList?.(id=>{focusOn("g"+id);update({view:"Map"});},layout.view==="Map"?look:"")}{inspector}</aside>}
        </div>
        {all.map(tool=>{
          const {id,label,body} = tool;
          const index = visible.indexOf(id);
          const box = layout.boxes[id] ?? initialPlacement(0);
          // Keep editors mounted when tucked away. Chat connects on demand.
          if (id==="chat" && !layout.open.includes(id)) return null;
          return <ToolWindow key={id} id={id} label={label} area={bounds} box={box}
            level={index+2} hidden={index<0 || (narrow && top!==id)}
            activate={()=>{if(top!==id) set(old=>raise(old,id,false));}}
            patch={delta=>set(old=>({...old,boxes:{...old.boxes,[id]:{...old.boxes[id]??box,...delta}}}))}
            remove={minimize=>dismiss(id,minimize)}>
            {id==="status"&&role==="player"&&<button className="st-button" onClick={()=>popOut("sheet")}>
              <SquareArrowOutUpRight size={15}/>Pop out Character sheet</button>}
            {(id==="rolls" || id==="ledger") && <div className="ct-actions">
              <button className="st-button" onClick={()=>popOut("ledger")}><SquareArrowOutUpRight size={15}/>Pop out results</button>
              <button className="st-button" onClick={()=>open("settings")}>{layout.motion} · settings</button>
            </div>}
            {id==="rolls" && <Percentile roll={rolls[0]} motion={layout.motion}/>}
            {body}
          </ToolWindow>;
        })}
        {menu && <div className={`ct-menu ${menu==="quick"?"ct-quick":""}`} role="group" aria-label={menu==="quick"?"Quick Add":"All tools"}>
          <button className="st-button" onClick={()=>{show(null);toolbar.current?.focus();}}>Close menu</button>
          {all.filter(tool=>menu!=="quick"||quick.includes(tool.id)).map(shortcut)}
        </div>}
      </div>
      <nav className="ct-bar ct-glass" aria-label="Table tools">
        <button ref={toolbar} className="st-button is-secondary" aria-expanded={menu==="tools"} onClick={()=>show(menu==="tools"?null:"tools")}><PanelsTopLeft size={16}/>Tools</button>
        {owner&&<button className="st-button" aria-label="Manage Character favorites" title="Character favorites" onClick={()=>open("shortcuts")}>☆</button>}
        <div className="ct-strip">
          {owner&&favorites&&!layout.collapsed&&<Favorites owner={owner} options={favorites} open={open}/>}
          {layout.minimized.map(id=><button key={id} className="st-button" onClick={()=>open(id)}>Restore {all.find(t=>t.id===id)?.label}</button>)}
          {!layout.collapsed && layout.shortcuts.map(id=>all.find(t=>t.id===id)).map(tool=>tool && shortcut(tool))}
        </div>
        <button className="st-button" onClick={()=>update({collapsed:!layout.collapsed})}>{layout.collapsed?"Show":"Hide"} favorites</button>
        <button className="st-button" aria-label="Customize tools" onClick={()=>open("settings")}><Settings2 size={17}/></button>
      </nav>
    </div>
    {children}
  </TableFrame>;
}
