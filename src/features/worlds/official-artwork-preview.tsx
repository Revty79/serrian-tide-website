"use client";

import Image from "next/image";
import {useEffect,useState} from "react";
import {SpritePreview} from "@/features/appearances/sprite-preview";
import type {ArtworkInspector} from "./official-artwork-model";
import styles from "./official-artwork.module.css";

export function ArtworkInspectionPreview({detail,expanded=false}:{detail:ArtworkInspector;expanded?:boolean}) {
  const {asset,item,bodies,kit}=detail;
  const [background,setBackground]=useState("checks");
  const [zoom,setZoom]=useState(100);
  const [view,setView]=useState(asset&&!asset.illustration?"piece":"sheet");
  const [grid,setGrid]=useState(false);
  const [body,setBody]=useState("");
  const [frame,setFrame]=useState(0);
  const [turn,setTurn]=useState(0);
  const [running,setRunning]=useState(false);
  const [animation,setAnimation]=useState(0);
  const [failure,setFailure]=useState(false);
  const sequence=asset?.animations[animation];
  useEffect(()=>{
    if (!running || !sequence) return;
    let pose=0;
    const timer=window.setInterval(()=>{pose=(pose+1)%sequence.frames.length;setFrame(sequence.frames[pose]);},sequence.milliseconds);
    return()=>window.clearInterval(timer);
  },[running,sequence]);
  const image=item.image??kit?.preview;
  if(!image)return <p>There is no image for this artwork.</p>;
  const count=asset?asset.slicing.columns*asset.slicing.rows:1;
  const chosenAsset=asset?.frames.find(piece=>piece.index===frame);
  const selectedBody=body===""?undefined:bodies[Number(body)];
  const position=(index:number)=>{
    const {columns,rows}=asset!.slicing;
    return (columns<2?0:(index%columns)/(columns-1)*100)+"% "+(rows<2?0:Math.floor(index/columns)/(rows-1)*100)+"%";
  };
  const tiles=asset?.autotiles[0];
  const showConnected=view==="connected"&&!!tiles&&!!asset;
  const showRepeat=view==="repeat"&&!!asset;
  const masks=[6,14,12,7,15,13,3,11,9];
  const sheetSize=asset?asset.slicing.columns*100+"% "+asset.slicing.rows*100+"%":undefined;
  const [sheetWidth,sheetHeight]=asset&&!asset.illustration
    ? [asset.slicing.columns,asset.slicing.rows]
    : [asset?.width??kit?.width??1,asset?.height??kit?.height??1];
  const fittedSheetWidth=`calc((${expanded?"60dvh - 1.4rem":"19.7rem"}) * ${sheetWidth/sheetHeight})`;
  return <section className={styles.previewGroup} aria-label={expanded?"Expanded artwork preview":"Artwork preview"}>
    <div className={styles.previewOptions}>
      <label>View <select aria-label="View" className="st-control" value={view} onChange={event=>{setView(event.target.value);setRunning(false);}}>
        {asset&&!asset.illustration&&<option value="piece">{asset.sprite?"Sprite poses":"Single piece"}</option>}
        <option value="sheet">{kit?"Arrangement":asset&&!asset.illustration?"Full sheet":"Image"}</option>
        {asset&&!asset.sprite&&asset.kind==="tile-sheet"&&<option value="repeat">Repeat selected tile</option>}
        {!!tiles&&<option value="connected">Assembled connection</option>}
      </select></label>
      <label>Background <select className="st-control" value={background} onChange={event=>setBackground(event.target.value)}>
        <option value="checks">Checkered</option><option value="light">Light</option><option value="dark">Dark</option>
      </select></label>
      <label>Zoom <select className="st-control" value={zoom} onChange={event=>setZoom(Number(event.target.value))}>
        {[50,100,150,200,300].map(level=><option key={level} value={level}>{level}%</option>)}
      </select></label>
    </div>
    {view==="piece"&&asset?.sprite?.kind==="layer"&&<label>Body foundation <select aria-label="Body foundation" className="st-control" value={body} onChange={event=>setBody(event.target.value)}>
      <option value="">Artwork by itself</option>{bodies.map((base,index)=><option value={index} key={base.image}>{base.name}</option>)}
    </select></label>}
    <div className={styles.previewStage} data-background={background} data-expanded={expanded||undefined} data-sprite={view==="piece"&&!!asset?.sprite||undefined}>
      <div className={styles.zoom} style={{width:zoom+"%"}}>
        {view==="piece"&&asset?.sprite
          ? <SpritePreview key={body} layers={[...(selectedBody?[{...selectedBody,imageUrl:selectedBody.image}]:[]),{...asset,sprite:asset.sprite,imageUrl:image}]} label={item.name} controls inspection characterSheet/>
          : showConnected||showRepeat
            ? <div className={styles.connected} aria-label={showConnected?"Connected pieces using the saved neighbor rules":"Repeated tile preview"}>
              {masks.map((mask,index)=><span key={index} style={{
                backgroundImage:'url("'+image+'")',backgroundSize:sheetSize,
                backgroundPosition:position(showConnected?tiles.frames[mask]:frame),
                transform:showConnected?"rotate("+((tiles.turns?.[mask]??0)*90)+"deg)":undefined,
              }}/>)}
            </div>
            : view==="piece"&&asset&&!asset.illustration
              ? <div className={styles.mapPiece} role="img" aria-label={chosenAsset?.name??item.name} style={{
                backgroundImage:'url("'+image+'")',backgroundSize:sheetSize,
                backgroundPosition:position(frame),transform:"rotate("+(turn*90)+"deg)",
              }}/>
              : <div className={styles.sheet} style={{aspectRatio:`${sheetWidth} / ${sheetHeight}`,maxWidth:zoom<=100?fittedSheetWidth:undefined}}>
                <Image unoptimized alt={item.name} width={asset?.width??kit?.width??1} height={asset?.height??kit?.height??1} src={image} onError={()=>setFailure(true)}/>
                {grid&&asset&&!asset.illustration&&<div className={styles.frameGrid} aria-hidden="true" style={{
                  backgroundSize:100/asset.slicing.columns+"% "+100/asset.slicing.rows+"%",
                }}/>}
              </div>}
      </div>
    </div>
    {failure&&<p role="alert">This preview could not be loaded. Reopen the artwork or check the collection workshop.</p>}
    {view==="sheet"&&count>1&&<label className={styles.check}><input type="checkbox" checked={grid} onChange={event=>setGrid(event.target.checked)}/> Show frame grid</label>}
    {(view==="piece"||view==="repeat")&&asset&&!asset.sprite&&!asset.illustration&&<>
      {count>1&&<div className={styles.previewOptions}>
        <label>Piece <select className="st-control" value={frame} onChange={event=>{setRunning(false);setFrame(Number(event.target.value));}}>
          {asset.frames.map(piece=><option key={piece.index} value={piece.index}>{piece.name}</option>)}
        </select></label>
        {view==="piece"&&<label>Orientation <select className="st-control" value={turn} onChange={event=>setTurn(Number(event.target.value))}>
          <option value={0}>As saved</option><option value={1}>Turn right</option><option value={2}>Turn halfway</option><option value={3}>Turn left</option>
        </select></label>}
      </div>}
      {chosenAsset&&<p>Map footprint · {chosenAsset.footprint[turn%2]} × {chosenAsset.footprint[(turn+1)%2]} squares</p>}
      {asset.animations.length>0&&<div className={styles.previewOptions}>
        <label>Animation <select className="st-control" value={animation} onChange={event=>{setRunning(false);setAnimation(Number(event.target.value));}}>
          {asset.animations.map((clip,index)=><option key={clip.id} value={index}>{clip.id}</option>)}
        </select></label>
        <button type="button" className="st-button is-secondary" onClick={()=>setRunning(value=>!value)}>{running?"Pause tile animation":"Play tile animation"}</button>
      </div>}
    </>}
    {showConnected&&<p>{tiles.id} · uses the saved connection pieces and turns.</p>}
    {kit&&<p>{kit.width} × {kit.height} map squares</p>}
  </section>;
}
