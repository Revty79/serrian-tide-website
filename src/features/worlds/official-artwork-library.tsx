"use client";

import Image from "next/image";
import Link from "next/link";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {CardPanel} from "@/components/cards";
import {ArtworkAssignmentList} from "./artwork-assignment-list";
import {artworkApi} from "./artwork-client";
import {artworkCategories,artworkItemKey,artworkPreviewUrl,labels,type ArtworkGalleryRow,type ArtworkIdentity,type ArtworkInspector,type ArtworkReviewRequest,type ArtworkReviewResult,type ArtworkUsage} from "./official-artwork-model";
import {ArtworkInspectionPreview} from "./official-artwork-preview";
import styles from "./official-artwork.module.css";

const api="/api/artwork/official";
const secondary="st-button is-secondary";
const availability={all:"Current artwork",published:"Published",draft:"Drafts",archived:"Archived", "built-in":"Built-in",unassigned:"No recorded direct assignments",review:"Needs review"} as const;
const names={published:"Published",draft:"Draft",archived:"Archived","built-in":"Built-in"} as const;
type Collection={id:string;name:string;description:string;tags:string[];revision:number;archived:boolean};

const identity=(item:ArtworkGalleryRow):ArtworkIdentity=>({collectionId:item.collectionId,id:item.id,kind:item.kind});
const picture=(item:ArtworkGalleryRow)=>artworkPreviewUrl(item,true);
const query=(data:Record<string,string>)=>new URLSearchParams(data).toString();
const pretty=(value:string)=>value.replaceAll("-"," ");
function dateText(value:string|null){return value?new Date(value).toLocaleDateString(undefined,{dateStyle:"medium"}):"Included with the release";}

function Usage({rows,brief=false}:{rows:ArtworkUsage[];brief?:boolean}) {
  return <>
    {rows.length?<ul className={styles.usage}>{rows.map(row=><li key={row.label}>
      <strong>{row.label}</strong>
      <span>{row.active} current · {row.historical} retained{row.protected?" · "+row.protected+" protected or private":""}</span>
    </li>)}</ul>:<p>No references found in the records checked.</p>}
    {!brief&&<p className={styles.note}>These counts span artwork versions. Private names stay hidden. Inherited defaults, external copies and some older references may be missing.</p>}
  </>;
}

function Inspector({actorId,detail,onReview}:{actorId:string;detail:ArtworkInspector;
  onReview:(action:ArtworkReviewRequest["action"],items:ArtworkGalleryRow[])=>void}) {
  const {item,asset,owner,usage,versions,kit}=detail;
  const dialog=useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded]=useState(false);
  const workshop="/admin/artwork?"+query({workshop:"1",collection:item.collectionId,asset:item.id});
  return <>
    <div className={styles.inspectorHeader}>
      <div><h2 tabIndex={-1} id="official-artwork-selected">{item.name}</h2><p>{item.collection} · {names[item.status]}</p></div>
      <button type="button" className={secondary} onClick={()=>{setExpanded(true);dialog.current?.showModal();}}>Expand preview</button>
    </div>
    <ArtworkInspectionPreview detail={detail}/>
    <dialog ref={dialog} className={styles.dialog} aria-label={"Expanded preview of "+item.name} onClose={()=>setExpanded(false)}>
      <header className={styles.inspectorHeader}><h2>{item.name}</h2>
        <button type="button" className={secondary} onClick={()=>dialog.current?.close()}>Close preview</button></header>
      {expanded&&<ArtworkInspectionPreview detail={detail} expanded/>}
    </dialog>
    <section aria-label="Artwork information">
      <h3>About this artwork</h3>{item.description&&<p>{item.description}</p>}
      {item.rightsNeedReview&&<p className={styles.note}>This artwork version has a licensing decision that needs review before new use.</p>}
      <dl className={styles.facts}>
        <div><dt>Artwork owner</dt><dd>{owner}</dd></div>
        <div><dt>Creator</dt><dd>{asset?.license.creator??kit?.creator??owner}</dd></div>
        <div><dt>Artwork version</dt><dd>{item.version}</dd></div>
        <div><dt>Added</dt><dd>{dateText(item.added)}</dd></div><div><dt>Modified</dt><dd>{dateText(item.modified)}</dd></div>
        {asset&&<div><dt>Image size</dt><dd>{asset.width} × {asset.height} px</dd></div>}
        {item.compatibility.length>0&&<div><dt>Works with</dt><dd>{item.compatibility.map(pretty).join(", ")}</dd></div>}
        {item.animated&&<div><dt>Movement</dt><dd>Animated</dd></div>}
        {asset?.tags.length?<div><dt>Tags</dt><dd>{asset.tags.join(", ")}</dd></div>:null}
        {detail.bodies.length>0&&<div><dt>Matching body foundations</dt><dd>{detail.bodies.map(body=>body.name).join(", ")}</dd></div>}
      </dl>
      <details><summary>Source, license and technical details</summary>
        {asset&&<dl className={styles.facts}>
          <div><dt>License</dt><dd><a href={asset.license.url} rel="noreferrer" target="_blank">{asset.license.name}</a></dd></div>
          <div><dt>Source and attribution</dt><dd>{asset.license.source} {asset.license.credits}</dd></div>
          <div><dt>Terms</dt><dd>{asset.license.terms}</dd></div>
          <div><dt>Original file</dt><dd>{asset.file.path}</dd></div>
          <div><dt>SHA-256</dt><dd>{asset.file.sha256}</dd></div>
          {asset.sprite&&<div><dt>Registration</dt><dd>{asset.sprite.alignment}</dd></div>}
        </dl>}
        {kit&&<p>{kit.source} · {kit.terms}</p>}
        <p>Artwork ID {item.id}</p><p>Collection ID {item.collectionId}</p>
      </details>
    </section>
    <section aria-label="Recorded usage"><h3>Where it’s used</h3>
      <p>{item.status==="archived"?"Archived artwork is unavailable for new ordinary choices. Saved versions keep their artwork.":item.status==="draft"?"This edition is in review. Previously published editions may still be offered.":"Current availability depends on the artwork’s saved rights."}</p>
      <Usage rows={usage}/>
      {item.kind==="asset"&&item.status!=="built-in"&&<ArtworkAssignmentList actorId={actorId} artwork={{
        collectionId:item.collectionId,collectionVersion:item.collectionVersion,assetId:item.id,assetVersion:item.version,
      }}/>}
    </section>
    {versions.length>0&&<details><summary>Version history</summary>
      <ul className={styles.usage}>{versions.map(row=><li key={row.collectionVersion}>
        <Link href={workshop+"&version="+row.collectionVersion}>Artwork {row.version} · Collection {row.collectionVersion}</Link>
        <span>{dateText(row.date)}{row.published?" · Published":""}</span>
      </li>)}</ul>
    </details>}
    {item.status==="built-in"?<p className={styles.note}>This sealed artwork is maintained with website releases.</p>:<section aria-label="Artwork management" className={styles.actions}>
      <Link className={secondary} href={workshop}>{item.kind==="kit"?"Open collection workshop":"Edit or replace in workshop"}</Link>
      {item.kind==="asset"&&!item.collectionArchived&&<button type="button" className={secondary} onClick={()=>onReview(item.status==="archived"?"restore":"archive",[item])}>{item.status==="archived"?"Restore artwork":"Archive artwork"}</button>}
      <details><summary>Collection availability</summary>
        <p>Review the full collection before changing its availability.</p>
        <button type="button" className={secondary} onClick={()=>onReview(item.collectionArchived?"restore-collection":"archive-collection",[item])}>{item.collectionArchived?"Restore collection":"Archive collection"}</button>
      </details>
    </section>}
  </>;
}

export function OfficialArtworkLibrary({actorId}:{actorId:string}) {
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState("");
  const [collection,setCollection]=useState("");
  const [status,setStatus]=useState<keyof typeof availability>("all");
  const [sort,setSort]=useState("name");
  const [compatibility,setCompatibility]=useState("");
  const [size,setSize]=useState("standard");
  const [layout,setLayout]=useState("gallery");
  const [page,setPage]=useState(0);
  const [items,setItems]=useState<ArtworkGalleryRow[]>([]);
  const [hasMore,setHasMore]=useState(false);
  const [collections,setCollections]=useState<Collection[]>([]);
  const [collectionSearch,setCollectionSearch]=useState("");
  const [moreCollections,setMoreCollections]=useState(false);
  const [selected,setSelected]=useState<ArtworkIdentity>();
  const [detail,setDetail]=useState<ArtworkInspector>();
  const [bulk,setBulk]=useState<ArtworkGalleryRow[]>([]);
  const [refresh,setRefresh]=useState(0);
  const [loading,setLoading]=useState(true);
  const [changed,setChanged]=useState("");
  const [error,setError]=useState("");
  const [detailError,setDetailError]=useState("");
  const [reviewError,setReviewError]=useState("");
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState<{request:ArtworkReviewRequest;requestId:string;result:ArtworkReviewResult}>();
  const dialog=useRef<HTMLDialogElement>(null);
  const inspector=useRef<HTMLElement>(null);
  const moveFocus=useRef(false);
  const [confirmed,setConfirmed]=useState(false);
  useEffect(()=>{
    let active=true;
    const timer=window.setTimeout(()=>{
      void artworkApi<{items:Collection[];hasMore:boolean}>(actorId,api+"?"+query({collections:"1",search:collectionSearch,collection}))
        .then(rows=>{if(active){setCollections(rows.items);setMoreCollections(rows.hasMore);}},failure=>{if(active)setError(failure.message);});
    },170);
    return()=>{active=false;window.clearTimeout(timer);};
  },[actorId,collection,collectionSearch,refresh]);
  useEffect(()=>{
    let active=true;
    const timer=window.setTimeout(()=>{
      void artworkApi<{items:ArtworkGalleryRow[];hasMore:boolean}>(actorId,api+"?"+query({search,category,collection,status,sort,compatibility,page:String(page)}))
        .then(rows=>{if(active){setItems(rows.items);setHasMore(rows.hasMore);setLoading(false);}},failure=>{if(active){setError(failure.message);setLoading(false);}});
    },170);
    return()=>{active=false;window.clearTimeout(timer);};
  },[actorId,search,category,collection,status,sort,compatibility,page,refresh]);
  useEffect(()=>{
    if (!selected) return;
    let active=true;
    void artworkApi<ArtworkInspector>(actorId,api+"?"+query(selected))
      .then(row=>{if(active)setDetail(row);},failure=>{if(active)setDetailError(failure.message);});
    return()=>{active=false;};
  },[actorId,selected,refresh]);
  useEffect(()=>{
    if (!detail || !moveFocus.current) return;
    moveFocus.current=false;
    if (window.matchMedia("(max-width: 1050px)").matches) {
      inspector.current?.scrollIntoView({block:"start"});
      document.getElementById("official-artwork-selected")?.focus({preventScroll:true});
    }
  },[detail]);
  function filter(action:()=>void) {
    setLoading(true);setPage(0);setBulk([]);setError("");action();
  }
  function open(item:ArtworkGalleryRow) {
    setDetail(undefined);setDetailError("");moveFocus.current=true;setSelected(identity(item));
  }
  const collectionChoice=collections.find(row=>row.id===collection);
  async function organize(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!collectionChoice||busy) return;
    const fields=new FormData(event.currentTarget);
    setBusy(true);setError("");setChanged("");
    try {
      await artworkApi(actorId,api,"POST",{command:"organize",collectionId:collectionChoice.id,revision:collectionChoice.revision,
        name:String(fields.get("name")??""),description:String(fields.get("description")??""),tags:String(fields.get("tags")??"").split(",").map(tag=>tag.trim()).filter(Boolean),requestId:crypto.randomUUID()});
      setChanged("Collection details saved in a new edition. Artwork and existing assignments keep their exact versions.");setRefresh(value=>value+1);
    } catch (failure) {setError(failure instanceof Error?failure.message:"The collection could not be updated.");}
    finally {setBusy(false);}
  }
  async function reviewScope(action:ArtworkReviewRequest["action"],rows:ArtworkGalleryRow[]) {
    if (busy) return;
    setBusy(true);setConfirmed(false);setChanged("");setReviewError("");setReview(undefined);
    dialog.current?.showModal();
    const request={action,items:rows.map(identity)};
    try {
      const result=await artworkApi<ArtworkReviewResult>(actorId,api,"POST",{command:"review",review:request});
      setReview({request,result,requestId:crypto.randomUUID()});
    } catch(failure) {setReviewError(failure instanceof Error?failure.message:"The artwork review could not be loaded.");}
    finally {setBusy(false);}
  }
  async function applyReview() {
    if (!review||busy||!confirmed) return;
    setBusy(true);setReviewError("");
    try {
      const result=await artworkApi<{updated:{id:string;name:string}[];archived:boolean}>(actorId,api,"POST",{
        command:"confirm",review:review.request,requestId:review.requestId,witness:review.result.witness,confirmed:true,
      });
      setChanged((result.archived?"Archived ":"Restored ")+result.updated.length+(result.updated.length===1?" artwork entry.":" artwork entries."));
      dialog.current?.close();setBulk([]);setDetail(undefined);setRefresh(value=>value+1);
    } catch (failure) {setReviewError(failure instanceof Error?failure.message:"The artwork could not be updated.");}
    finally {setBusy(false);}
  }
  const archiving=review?.request.action.startsWith("archive");
  const canSelect=(item:ArtworkGalleryRow)=>item.kind==="asset"&&item.status!=="built-in"&&!item.collectionArchived;
  return <section className={styles.library} aria-label="Official Artwork Library">
    <header className={styles.pageHeader}>
      <div><h1>Official artwork &amp; tilesets</h1><p>Find artwork, inspect how it fits, and manage what the library offers.</p></div>
      <Link className="st-button" href="/admin/artwork?workshop=1">Open collection workshop</Link>
    </header>
    {changed&&<p className={styles.feedback} role="status">{changed}</p>}
    {error&&<p className={styles.feedback} role="alert">{error}</p>}
    <div className={styles.workspace}>
      <CardPanel className={styles.navigation}>
        <nav aria-label="Artwork categories">
          <h2>Browse library</h2>
          <button type="button" aria-pressed={!category} onClick={()=>{if(category)filter(()=>setCategory(""));}}>All artwork</button>
          {Object.entries(artworkCategories).map(([key,group])=><details key={key} open={category===key||Object.hasOwn(group.choices,category)||undefined}>
            <summary>{group.label}</summary>
            <button type="button" aria-pressed={category===key} onClick={()=>{if(category!==key)filter(()=>setCategory(key));}}>All {group.label.toLowerCase()}</button>
            {Object.entries(group.choices).map(([value,label])=><button type="button" key={value} aria-pressed={category===value} onClick={()=>{if(category!==value)filter(()=>setCategory(value));}}>{label}</button>)}
          </details>)}
          <button type="button" aria-pressed={status==="archived"} onClick={()=>filter(()=>setStatus(status==="archived"?"all":"archived"))}>Archived artwork</button>
        </nav>
        {(moreCollections||collectionSearch)&&<label>Search collection names <input className="st-control" maxLength={120} value={collectionSearch} onChange={event=>setCollectionSearch(event.target.value)}/></label>}
        <label>Collection <select aria-label="Collection" className="st-control" value={collection} onChange={event=>filter(()=>setCollection(event.target.value))}>
          <option value="">All collections</option>{collections.map(row=><option key={row.id} value={row.id}>{row.name}{row.archived?" · archived":""}</option>)}
        </select></label>
        <label>Status <select aria-label="Status" className="st-control" value={status} onChange={event=>filter(()=>setStatus(event.target.value as typeof status))}>
            {Object.entries(availability).map(([value,label])=><option value={value} key={value}>{label}</option>)}
          </select></label>
          <label>Compatibility <input className="st-control" placeholder="Body family, map or slot" value={compatibility} maxLength={100} onChange={event=>filter(()=>setCompatibility(event.target.value))}/></label>
        {collectionChoice&&<details key={collectionChoice.id+":"+collectionChoice.revision}><summary>Edit collection details</summary>
          <form className={styles.collectionForm} onSubmit={organize}>
            <label>Collection name <input className="st-control" name="name" required maxLength={160} defaultValue={collectionChoice.name}/></label>
            <label>Description <textarea className="st-control" name="description" maxLength={2000} defaultValue={collectionChoice.description}/></label>
            <label>Tags, separated by commas <input className="st-control" name="tags" maxLength={1200} defaultValue={collectionChoice.tags.join(", ")}/></label>
            <button type="submit" className={secondary} disabled={busy}>Save collection details</button>
          </form>
        </details>}
      </CardPanel>
      <CardPanel className={styles.browser}>
        <h2>{labels[category]??"Artwork gallery"}</h2>
        <div className={styles.filters}>
          <label className={styles.search}>Search artwork <input className="st-control" type="search" placeholder="Name or tag" maxLength={120} value={search} onChange={event=>filter(()=>setSearch(event.target.value))}/></label>
          <label>Sort <select className="st-control" value={sort} onChange={event=>filter(()=>setSort(event.target.value))}>
            <option value="name">Name</option><option value="added">Recently added</option><option value="modified">Recently modified</option>
          </select></label>
          <label>View <select className="st-control" value={layout} onChange={event=>setLayout(event.target.value)}><option value="gallery">Gallery</option><option value="list">Compact list</option></select></label>
          <label>Thumbnails <select className="st-control" value={size} onChange={event=>setSize(event.target.value)}><option value="small">Small</option><option value="standard">Standard</option><option value="large">Large</option></select></label>
        </div>
        {bulk.length>0&&<div className={styles.selection} aria-label="Selected artwork">
          <strong>{bulk.length} selected</strong>
          <button className={secondary} type="button" onClick={()=>setBulk([])}>Clear selection</button>
          {bulk.some(row=>row.status!=="archived")&&<button className={secondary} type="button" onClick={()=>void reviewScope("archive",bulk.filter(row=>row.status!=="archived"))}>Review archive</button>}
          {bulk.some(row=>row.status==="archived")&&<button className={secondary} type="button" onClick={()=>void reviewScope("restore",bulk.filter(row=>row.status==="archived"))}>Review restore</button>}
          <details><summary>See selection</summary><ul>{bulk.map(row=><li key={artworkItemKey(row)}>{row.name} · {names[row.status]}</li>)}</ul></details>
        </div>}
        {loading?<p role="status">Loading artwork…</p>:items.length===0?<p>No artwork matches these filters. Change the search or open the workshop to import a collection.</p>:
          <ul className={styles.cards} data-layout={layout} data-size={size} aria-label="Artwork results">
            {items.map(item=>{
              const key=artworkItemKey(item),checked=bulk.some(row=>artworkItemKey(row)===key);
              return <li key={key} data-current={selected&&key===artworkItemKey(selected)||undefined}>
                <button type="button" className={styles.card} aria-pressed={!!selected&&key===artworkItemKey(selected)} onClick={()=>open(item)}>
                  <Image unoptimized src={picture(item)} loading="lazy" width={144} height={144} alt="" />
                  <span><strong>{item.name}</strong><small>{item.collection}</small>
                    <small>{names[item.status]}{item.animated?" · Animated":""}{item.rightsNeedReview?" · Rights review":""}</small>
                    {(item.labels.find(label=>!Object.hasOwn(artworkCategories,label))||item.compatibility.length>0)&&<small>
                      {labels[item.labels.find(label=>!Object.hasOwn(artworkCategories,label))??""]}{item.compatibility.length?" · "+pretty(item.compatibility[0]):""}</small>}
                  </span>
                </button>
                {canSelect(item)&&<label className={styles.check}><input type="checkbox" aria-label={"Select "+item.name} checked={checked}
                  disabled={!checked&&bulk.length>=24} onChange={event=>setBulk(values=>event.target.checked?[...values,item]:values.filter(row=>artworkItemKey(row)!==key))}/> Select</label>}
              </li>;
            })}
          </ul>}
        <footer className={styles.paging}>
          <button type="button" className={secondary} disabled={loading||page===0} onClick={()=>{setLoading(true);setBulk([]);setPage(value=>value-1);}}>Previous page</button>
          <span>Page {page+1}</span>
          <button type="button" className={secondary} disabled={loading||!hasMore} onClick={()=>{setLoading(true);setBulk([]);setPage(value=>value+1);}}>Next page</button>
        </footer>
      </CardPanel>
      <CardPanel className={styles.inspector}>
        <section ref={inspector} aria-label="Selected artwork inspector">
          {detail?<Inspector key={artworkItemKey(detail.item)+":"+detail.item.collectionVersion} actorId={actorId} detail={detail} onReview={(action,rows)=>void reviewScope(action,rows)}/>
            :detailError?<p role="alert">{detailError}</p>:selected?<p role="status">Loading artwork details…</p>:<><h2>Inspect artwork</h2><p>Choose an image to preview it and check its usage.</p></>}
        </section>
      </CardPanel>
    </div>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="artwork-review-title" onCancel={event=>{if(busy)event.preventDefault();}}>
      <header className={styles.inspectorHeader}><h2 id="artwork-review-title">{review?archiving?"Review archive":"Review restore":"Review artwork changes"}</h2>
        <button type="button" className={secondary} disabled={busy} onClick={()=>dialog.current?.close()}>Close review</button></header>
      {busy&&!review&&<p role="status">Checking saved usage…</p>}
      {reviewError&&<p role="alert">{reviewError}</p>}
      {review&&<>
        <p>{archiving?"Artwork will leave ordinary choices. Existing saved assignments, original files and exact versions are kept.":"This restores artwork to the collection’s available choices under its existing publication and license."}</p>
        <p>{review.result.items.length} {review.result.items.length===1?"entry":"entries"} in this review. Some usage may be unknown.</p>
        <ul className={styles.reviewItems}>{review.result.items.map(({item,usage})=><li key={artworkItemKey(item)}>
          <Image unoptimized src={picture(item)} width={64} height={64} loading="lazy" alt=""/>
          <div><strong>{item.name}</strong><p>{item.collection}</p><Usage rows={usage} brief/></div>
        </li>)}</ul>
        <label className={styles.check}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> I confirm the change for the listed artwork.</label>
        <button type="button" className="st-button" disabled={busy||!confirmed} onClick={()=>void applyReview()}>{archiving?"Confirm archive":"Confirm restore"}</button>
      </>}
    </dialog>
  </section>;
}
