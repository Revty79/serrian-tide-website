"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { CardPanel } from "@/components/cards";
import { GuidedField } from "@/components/field-guidance";
import { artworkApi } from "@/features/worlds/artwork-client";
import { ContextArtworkUpload, type ContextArtworkResult } from "@/features/worlds/context-artwork-upload";
import type { ArtworkPurpose } from "@/features/worlds/artwork-intake";
import { illustrationDimensions } from "@/features/map-rendering/artwork-package";
import type { AppearanceTarget } from "./appearance-target";
import type { readAppearance } from "./appearance-service";
import { spriteBodyFamilies } from "./sprite-artwork-editor";
import { spriteLayerOrder, spriteRegistration, type SpriteArtwork, type SpriteComponent } from "./sprite-artwork";
import { raceStartingSprite, resolveSpriteComposition, spriteAppearanceReferences, spriteReferenceKey, type AppearanceDraftCommand, type RaceSpriteFoundation, type ResolvedSpriteArtwork, type SpriteAppearance, type SpriteAppearanceSet, type SpriteReference } from "./sprite-appearance";
import { SpritePreview } from "./sprite-preview";
import { LibraryChooser, libraryImage, type LibraryAsset } from "./sprite-library-chooser";
import { BodyMatchedUpload } from "./context-sprite-upload";

type Resource = Awaited<ReturnType<typeof readAppearance>>;
const empty: SpriteAppearanceSet = { version: 1, primary: null, forms: [] };

function draftFor(resource: Resource, kind: AppearanceTarget["kind"]) {
  if (kind === "race" && resource.foundation &&
      (!resource.revision || resource.document && !("bodyFamily" in resource.document))) {
    return { ...resource.foundation, illustration: resource.document?.illustration };
  }
  return resource.document;
}

const urlFor = ({ kind, id }: AppearanceTarget) => `/api/appearances?kind=${kind}&id=${id}`;
function savedImage(subject: AppearanceTarget, revision: number, ref: SpriteReference) {
  return `${urlFor(subject)}&revision=${revision}&collection=${ref.collectionId}&collectionVersion=${ref.collectionVersion}&asset=${ref.assetId}&assetVersion=${ref.assetVersion}`;
}

export function SavedAppearance({ actorId, subject, fallback = null, withArtwork, thumbnail, controls, characterSheet, equipmentVersion }: { actorId: string; subject: AppearanceTarget; fallback?: ReactNode; withArtwork?: ReactNode; thumbnail?: boolean; controls?: boolean; characterSheet?: boolean; equipmentVersion?: string }) {
  const [saved, setSaved] = useState<{ scope: string; resource: Resource }>();
  const url = urlFor(subject);
  const scope = `${actorId}:${url}`;
  const resource = saved?.scope === scope ? saved.resource : undefined;
  useEffect(() => {
    let active = true;
    void artworkApi<Resource>(actorId, url).then(data => { if (active) setSaved({ scope, resource: data }); }, () => { if (active) setSaved(undefined); });
    return () => { active = false; };
  }, [actorId, scope, url, equipmentVersion]);
  const {kind,id}=subject;
  const layers=useMemo(()=>{
    const document=resource?.document;
    if (!resource || !document || !("primary" in document) || !document.primary) return null;
    try {
      const assets=new Map(resource.assets.map(asset=>[spriteReferenceKey(asset.ref),asset]));
      const appearance=resolveSpriteComposition(document.primary,assets);
      return [
        ...appearance.map(layer=>({...layer,imageUrl:savedImage({kind,id},resource.revision,layer.ref)})),
        ...resource.equipped.flatMap(item=>item.artwork.map(layer=>({...layer,imageUrl:libraryImage(layer.ref)}))),
      ];
    } catch { return null; }
  },[resource,kind,id]);
  if (!layers) return fallback;
  const withoutArtwork = resource?.equipped.filter(item => item.artwork.length === 0) ?? [];
  return <>
    <SpritePreview layers={layers} label="Saved character sprite" thumbnail={thumbnail} controls={controls} characterSheet={characterSheet} />
    {controls && withoutArtwork.length > 0 && <details><summary>Equipped items without visible artwork ({withoutArtwork.length})</summary>
      <ul>{withoutArtwork.map(item => <li key={item.itemId}>{item.name}</li>)}</ul>
    </details>}
    {withArtwork}
  </>;
}

function importedSprite({asset,ref}:ContextArtworkResult): LibraryAsset {
  if (!asset.sprite) throw Error("Choose sprite artwork for this appearance.");
  return {...asset,sprite:asset.sprite,ref,canUse:true};
}

function Illustration({ art, src }: {
  art: NonNullable<Resource["illustration"]>; src: string;
}) {
  return <Image unoptimized className="h-auto max-h-56 w-auto max-w-full rounded-md object-contain"
    src={src} alt={art.name} width={art.width} height={art.height} />;
}

export function SavedIllustration({ actorId, subject }: {actorId:string;subject:AppearanceTarget}) {
  const url=urlFor(subject);
  const [loaded,setLoaded]=useState<{url:string; data:Resource}>();
  useEffect(()=>{
    let active=true;
    void artworkApi<Resource>(actorId,url).then(data=>{if(active)setLoaded({url,data});},()=>{});
    return()=>{active=false;};
  },[actorId,url]);
  const saved=loaded?.url===url?loaded.data:undefined;
  return saved?.illustration ? <Illustration art={saved.illustration} src={savedImage(subject,saved.revision,saved.illustration.ref)}/> : null;
}

function AppearanceChoice({ actorId, choice, change, family, assets, remember, image, disabled, buildCharacter, equipped, directSprite, destination, allowOfficial }: {
  actorId: string; choice: SpriteAppearance | null; change: (choice: SpriteAppearance | null) => void; family?: RaceSpriteFoundation | null;
  assets: ReadonlyMap<string, ResolvedSpriteArtwork>; remember: (asset: LibraryAsset) => void;
  image: (ref: SpriteReference) => string; disabled: boolean; buildCharacter?: boolean;
  equipped: readonly ResolvedSpriteArtwork[];
  directSprite?: ArtworkPurpose; destination: string; allowOfficial?: boolean;
}) {
  const [browsing, setBrowsing] = useState<"sprite" | "body" | "component" | null>(null);
  const [component, setComponent] = useState("");
  const [bodyNotice, setBodyNotice] = useState("");
  const draft = choice;
  const baseRef = draft?.kind === "modular" ? draft.body : draft?.artwork;
  const base = baseRef && assets.get(spriteReferenceKey(baseRef));
  let layers: ResolvedSpriteArtwork[] = [];
  let hold = "";
  if (draft) {
    try {
      layers = resolveSpriteComposition(draft, assets);
    }
    catch (error) { hold = error instanceof Error ? error.message : "The saved sprite is unavailable."; }
  }
  const registration = base && spriteRegistration(base.sprite, base);
  const compatibleGear = equipped.filter(layer => spriteRegistration(layer.sprite, layer) === registration);
  function choose(asset: LibraryAsset) {
    remember(asset);
    setBodyNotice("");
    if (asset.sprite.kind === "layer" && draft?.kind === "modular") {
      const category = asset.sprite.component;
      const components = draft.components.filter(ref => {
        const part = assets.get(spriteReferenceKey(ref))?.sprite;
        return part?.kind !== "layer" || part.component !== category;
      });
      change({ ...draft, components: [...components, asset.ref] });
    } else if (asset.sprite.kind === "body") {
      const registration = spriteRegistration(asset.sprite, asset);
      const previousComponents = draft?.kind === "modular" ? draft.components : [];
      const components = previousComponents.filter(ref => {
        const previous = assets.get(spriteReferenceKey(ref));
        return previous && spriteRegistration(previous.sprite, previous) === registration;
      });
      if (components.length !== previousComponents.length) setBodyNotice("This body uses a different shape. Choose matching parts for any selections that cleared.");
      if (family?.defaultBody && spriteReferenceKey(asset.ref) === spriteReferenceKey(family.defaultBody) && components.length === 0) components.push(...(family.defaultComponents ?? []));
      change({ kind:"modular",body:asset.ref,components });
    } else if (asset.sprite.kind === "complete") change({ kind:"complete",artwork:asset.ref });
    setBrowsing(null);
  }
  return <div className="grid gap-3">
    <SpritePreview key={baseRef && spriteReferenceKey(baseRef)} layers={[...layers.map(layer => ({ ...layer, imageUrl: image(layer.ref) })), ...compatibleGear.map(layer => ({ ...layer, imageUrl: libraryImage(layer.ref) }))]} label={base?.name ?? "Preview of this appearance"} controls />
    {hold && <p role="status">{hold}</p>}
    {bodyNotice && <p role="status">{bodyNotice}</p>}
    {!disabled && directSprite && <ContextArtworkUpload actorId={actorId} action={directSprite.kind==="body"?"Upload body artwork":"Upload sprite"}
      destination={destination} purpose={directSprite} allowOfficial={allowOfficial} onUploaded={uploaded=>choose(importedSprite(uploaded))} />}
    {!disabled && <div className="flex flex-wrap gap-2">
      {buildCharacter
        ? <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "body" ? null : "body")} aria-expanded={browsing === "body"}>{choice ? "Change body type" : "Choose a body type"}</button>
        : <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "sprite" ? null : "sprite")} aria-expanded={browsing === "sprite"}>{choice ? "Change sprite" : "Choose a sprite"}</button>}
      {base && draft?.kind === "modular" && <button type="button" className="st-button is-secondary" onClick={() => { setBrowsing(browsing === "component" ? null : "component"); setComponent(""); }} aria-expanded={browsing === "component"}>Customize parts</button>}
      {buildCharacter && <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "sprite" ? null : "sprite")} aria-expanded={browsing === "sprite"}>Browse complete sprites</button>}
      {choice && <button type="button" className="st-button is-secondary" onClick={() => { change(null); setBrowsing(null); }}>Remove sprite from appearance</button>}
    </div>}
    {choice?.kind === "modular" && choice.components.length > 0 && <ul className="flex flex-wrap gap-2">
      {choice.components.map(ref => {
        const part = assets.get(spriteReferenceKey(ref));
        return <li key={spriteReferenceKey(ref)}><span>{part?.name ?? "Retained component"} </span>{!disabled && <button type="button" className="st-button is-secondary" aria-label={`Remove ${part?.name ?? "component"}`} onClick={() => change({ ...choice, components: choice.components.filter(value => value !== ref) })}>Remove</button>}</li>;
      })}
    </ul>}
    {browsing === "component" && !disabled && <label>Appearance category <select aria-label="Appearance category" className="st-control" value={component} onChange={event => setComponent(event.target.value)}>
      <option value="">All compatible categories</option>{(family?.optionalComponents ?? spriteLayerOrder).filter(value => value !== "equipment").map(value => <option key={value} value={value}>{value === "coloration" ? "Skin, fur or scales" : value.replaceAll("-", " ")}</option>)}
    </select></label>}
    {browsing === "component" && !disabled && component && base && <BodyMatchedUpload key={component} actorId={actorId} destination={destination}
      component={component as SpriteComponent} body={base} allowOfficial={allowOfficial} onUploaded={uploaded=>choose(importedSprite(uploaded))}/>}
    {browsing && !disabled && <LibraryChooser key={`${browsing}:${family?.bodyFamily ?? base?.sprite.bodyFamily ?? "all"}:${component}`} actorId={actorId} kind={browsing === "component" ? "layer" : browsing === "body" ? "body" : buildCharacter ? "complete" : "figure"} family={family?.bodyFamily ?? (browsing === "component" ? base?.sprite.bodyFamily : undefined)} alignment={browsing === "component" ? base?.sprite.alignment : undefined} component={browsing === "component" ? component || undefined : undefined} gear={browsing === "component" ? false : undefined} filter={asset => {
      if (browsing !== "component") return asset.sprite.kind !== "layer";
      return !!base && asset.sprite.kind === "layer" && (!component || asset.sprite.component === component)
        && (!family || family.optionalComponents.includes(asset.sprite.component)) && spriteRegistration(base.sprite, base) === spriteRegistration(asset.sprite, asset);
    }} choose={choose} />}
  </div>;
}

export function EquipmentAppearancePanel({ actorId, itemId, name, equipment, inventoryOnly, disabled }: {
  actorId: string; itemId: number; name?: string; equipment?: Extract<SpriteArtwork,{kind:"layer"}>["equipment"]; inventoryOnly?: boolean; disabled?: boolean;
}) {
  const subject = { kind: "item" as const, id: itemId };
  const url = urlFor(subject);
  const [data, setData] = useState<Resource>();
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    void artworkApi<Resource>(actorId, url).then(value => { if (active) setData(value); }, error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [actorId, url]);
  const document = data?.document;
  const variants = document && "variants" in document ? document.variants : [];
  const enabled = data?.ready && data.canEdit && !disabled && !saving;
  async function save(next: SpriteReference[], illustration?: SpriteReference | null, retry = false) {
    if (!data || !enabled) {
      if (retry) throw Error("This item is no longer ready to change. Reopen it and try again.");
      return;
    }
    setSaving(true); setMessage("");
    try {
      await artworkApi(actorId, url, "POST", { revision: data.revision, document: { version: 1, variants: next, illustration } });
      setData(await artworkApi<Resource>(actorId, url));
      setChoosing(false); setMessage(illustration === undefined ? "Equipment artwork saved." : "Inventory image saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Equipment artwork could not be saved.");
      if (retry) {
        const fresh = await artworkApi<Resource>(actorId,url).catch(()=>null);
        if (fresh) setData(fresh);
        throw error;
      }
    } finally { setSaving(false); }
  }
  function chooseEquipment(asset: LibraryAsset, retry = false) {
    const selected = asset.sprite.kind === "layer" ? asset.sprite.equipment : undefined;
    const next = variants.filter(ref => {
      const prior = data?.assets.find(candidate => spriteReferenceKey(candidate.ref) === spriteReferenceKey(ref));
      return !prior || prior.sprite.kind !== "layer" || prior.sprite.equipment?.slot !== selected?.slot
        || spriteRegistration(prior.sprite, prior) !== spriteRegistration(asset.sprite, asset);
    });
    return save([...next, asset.ref],undefined,retry);
  }
  return <CardPanel className="grid gap-3">
    <h3 className="text-lg font-semibold">Inventory image</h3>
    {data?.illustration && <Illustration art={data.illustration} src={savedImage(subject,data.revision,data.illustration.ref)}/>}
    {data?.canEdit && !disabled && <ContextArtworkUpload actorId={actorId} action={data.illustration?"Replace inventory image":"Upload inventory image"} destination={name ?? "This item"}
      purpose={{kind:"portrait",subject:"item"}} allowOfficial={data.canPublish} onUploaded={({ref})=>save(variants,ref,true)}/>}
    {enabled && data?.illustration && <button type="button" className="st-button is-secondary" onClick={()=>void save(variants,null)}>Remove inventory image</button>}
    {message && <p role="status">{message}</p>}
    {data && !data.ready && <p>Artwork needs the reviewed database update.</p>}
    {!inventoryOnly && <>
    <h3 className="text-lg font-semibold">Equipped appearance</h3>
    <p>This artwork appears when a Character or NPC wears or holds the item. Choose a body it fits.</p>
    {data?.canEdit && !disabled && <BodyMatchedUpload actorId={actorId} equipment={equipment ?? {slot:"main-hand",state:"wielded"}} destination={name ?? "This equipment"}
      allowOfficial={data.canPublish} onUploaded={uploaded=>chooseEquipment(importedSprite(uploaded),true)}/>}
    {data?.ready && variants.length === 0 && <p>No artwork assigned.</p>}
    {variants.length > 0 && <ul className="grid gap-3">{variants.map(ref => {
      const key = spriteReferenceKey(ref);
      const asset = data?.assets.find(layer => spriteReferenceKey(layer.ref) === key);
      return <li key={key} className="grid gap-2">
        <strong>{asset?.name ?? "Saved artwork unavailable"}</strong>
        {asset && <SpritePreview layers={[{ ...asset, imageUrl: savedImage(subject, data!.revision, ref) }]} label={asset.name} controls />}
        {enabled && <button type="button" className="st-button is-secondary justify-self-start" aria-label={`Remove equipped sprite ${asset?.name ?? "from this item"}`} onClick={() => void save(variants.filter(candidate => key !== spriteReferenceKey(candidate)))}>Remove equipped sprite</button>}
      </li>;
    })}</ul>}
    {enabled && <button type="button" className="st-button is-primary justify-self-start" aria-expanded={choosing} onClick={() => setChoosing(value => !value)}>Assign equipment artwork</button>}
    {enabled && choosing && <LibraryChooser actorId={actorId} kind="layer" gear filter={asset => !!asset.sprite.movementStandard} choose={asset => { void chooseEquipment(asset); }} />}
    </>}
    {enabled && <a className="underline" href="/artwork" target="_blank" rel="noreferrer">Manage my artwork</a>}
  </CardPanel>;
}

export function AppearancePanel({ actorId, subject, disabled = false, draftFoundation, staged, onStage, equipmentVersion, title, creatureProfile }: {
  actorId: string; subject: AppearanceTarget; disabled?: boolean; draftFoundation?: RaceSpriteFoundation | null;
  staged?: AppearanceDraftCommand; onStage?: (value: AppearanceDraftCommand) => void; equipmentVersion?: string;
  title?: string; creatureProfile?: { family: string; locomotion: SpriteArtwork["locomotion"] };
}) {
  const [data, setData] = useState<Resource>();
  const [draft, setDraft] = useState<Resource["document"]>(null);
  const [additional, setAdditional] = useState<LibraryAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formId, setFormId] = useState("");
  const [choosingBody, setChoosingBody] = useState(false);
  const [choosingDefaultPart, setChoosingDefaultPart] = useState(false);
  const [choosingDefaultForm, setChoosingDefaultForm] = useState("");
  const [draftIllustration, setDraftIllustration] = useState<NonNullable<Resource["illustration"]>>();
  const [uploadPart, setUploadPart] = useState<SpriteComponent>("hair");
  const [uploadForm, setUploadForm] = useState("");
  const url = urlFor(subject);
  const loadedScope = useRef<string | undefined>(undefined);
  useEffect(() => {
    let active = true;
    const scope = `${actorId}:${url}`;
    void artworkApi<Resource>(actorId, url).then(value => {
      if (!active) return;
      if (loadedScope.current === scope) {
        // The equipment request may finish after an appearance save. Keep the
        // active draft and only update layers composed for the same saved body.
        setData(current => current?.ready && current.revision === value.revision ? { ...current, equipped: value.equipped } : current);
      } else {
        loadedScope.current = scope;
        setData(value);
        setDraft(draftFor(value, subject.kind));
      }
    }, failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [actorId, equipmentVersion, subject.kind, url]);
  const assets = new Map([...(data?.assets ?? []), ...(data?.defaultArtwork ? [data.defaultArtwork] : []), ...(data?.creatureDefault?.assets ?? []), ...additional].map(asset => [spriteReferenceKey(asset.ref), asset]));
  const saved = new Set(data?.assets.map(asset => spriteReferenceKey(asset.ref)));
  const image = (ref: SpriteReference) => data && saved.has(spriteReferenceKey(ref)) ? savedImage(subject, data.revision, ref) : libraryImage(ref);
  const remember = (asset: LibraryAsset) => setAdditional(values => [...values.filter(value => spriteReferenceKey(value.ref) !== spriteReferenceKey(asset.ref)).slice(-63), asset]);
  const visibleDraft = staged ? staged.document : draft;
  const editable = data?.canEdit === true && !disabled && !busy;
  const foundation = draftFoundation === undefined ? data?.foundation : draftFoundation;
  async function save() {
    if (!data || !editable) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await artworkApi(actorId, url, "POST", { revision: data.revision, document: draft });
      const updated = await artworkApi<Resource>(actorId, url);
      setData(updated); setDraft(draftFor(updated, subject.kind)); setNotice("Appearance saved.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Appearance could not be saved."); }
    finally { setBusy(false); }
  }
  const updateSet = (next: SpriteAppearanceSet) => data && onStage ? onStage({ revision: data.revision, document: next }) : setDraft(next);
  const raceDraft = visibleDraft && "bodyFamily" in visibleDraft ? visibleDraft : null;
  const definition = visibleDraft && "primary" in visibleDraft ? visibleDraft : empty;
  const selectedForm = definition.forms.find(form => form.id === formId);
  const formSuggestion = selectedForm && data?.forms.find(form => form.key === selectedForm.formKey)?.suggested;
  const formFamily = selectedForm && foundation?.forms.find(form => form.formKey === selectedForm.formKey);
  const pref = raceDraft;
  const baselineDraft = data ? draftFor(data, subject.kind) : null;
  const defaultFoundation = subject.kind === "race" ? pref : foundation;
  const defaultBody = defaultFoundation?.defaultBody;
  const defaultComponents = defaultFoundation?.defaultComponents ?? [];
  const defaultBase = defaultBody && assets.get(spriteReferenceKey(defaultBody));
  const startingSprite = raceStartingSprite(defaultFoundation);
  const defaultAvailable = startingSprite && spriteAppearanceReferences(startingSprite).every(ref => assets.has(spriteReferenceKey(ref))) ? startingSprite : null;
  const automaticDefault = onStage && !staged && data?.revision === 0 && editable ? defaultAvailable : null;
  const effectiveDefinition = automaticDefault ? { ...definition, primary: automaticDefault } : definition;
  const displayed = selectedForm?.artwork ?? effectiveDefinition.primary;
  const previewReferences = [
    ...(displayed ? spriteAppearanceReferences(displayed) : []),
    ...(startingSprite ? spriteAppearanceReferences(startingSprite) : []),
    ...(pref?.library ?? []),
    ...(pref?.forms.flatMap(form => form.defaultArtwork ? [form.defaultArtwork] : []) ?? []),
  ];
  const missingReferences = [...new Set(previewReferences.map(spriteReferenceKey))].filter(key => !assets.has(key)).join(",");
  useEffect(() => {
    if (!missingReferences) return;
    let active = true;
    const requests = missingReferences.split(",").map(async key => {
      const [collection, collectionVersion, asset, assetVersion] = key.split(":");
      const query = new URLSearchParams({ collection, collectionVersion, asset, assetVersion });
      return artworkApi<LibraryAsset>(actorId, `/api/appearances/library?${query}`);
    });
    void Promise.allSettled(requests).then(results => {
      if (!active) return;
      const recovered = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
      if (recovered.length) setAdditional(values => [...values, ...recovered].slice(-64));
    });
    return () => { active = false; };
  }, [actorId, missingReferences]);
  const destination = title || (subject.kind === "race" ? "This race" : subject.kind === "creature" ? "This creature" : "This character or NPC");
  const illustrationRef = visibleDraft?.illustration;
  const illustration = illustrationRef && (draftIllustration && spriteReferenceKey(draftIllustration.ref) === spriteReferenceKey(illustrationRef) ? draftIllustration : data?.illustration);
  const illustrationLabel = subject.kind === "character" ? "Portrait" : "Illustration";
  function setIllustration(ref: SpriteReference | null) {
    if (subject.kind === "race") setDraft(pref ? { ...pref,illustration:ref } : {version:1,illustration:ref});
    else updateSet({ ...effectiveDefinition,illustration:ref });
  }
  function addRaceArt(uploaded:ContextArtworkResult) {
    if (!pref) throw Error("Choose the race's body shape first.");
    remember(importedSprite(uploaded));
    setDraft({ ...pref,library:[...(pref.library ?? []).filter(ref=>spriteReferenceKey(ref)!==spriteReferenceKey(uploaded.ref)),uploaded.ref] });
  }
  function changeBodyFamily(value:string) {
    const next=value.trim();
    if (next===pref?.bodyFamily) return;
    setDraft(next ? {version:1,bodyFamily:next,defaultBody:null,optionalComponents:pref?.optionalComponents??[...spriteLayerOrder],
      forms:pref?.forms??[],illustration:visibleDraft?.illustration} : visibleDraft?.illustration ? {version:1,illustration:visibleDraft.illustration} : null);
  }
  function setDefaultBody(body: ResolvedSpriteArtwork) {
    if (!pref) return;
    const matched = defaultComponents.filter(ref => {
      const part = assets.get(spriteReferenceKey(ref));
      return part && spriteRegistration(part.sprite, part) === spriteRegistration(body.sprite, body);
    });
    setDraft({ ...pref, defaultBody: body.ref, defaultComponents: matched });
    setChoosingBody(false);
  }
  const racialOptions = pref?.optionalComponents.filter(value => {
    const anatomy = pref.bodyFamily;
    if (value === "tail" || value === "horns" || value === "crest") return ["draconic","bestial","beast-form"].includes(anatomy);
    if (value === "wings") return anatomy === "winged-elf" || anatomy === "draconic";
    if (value === "ears") return !["humanoid","draconic"].includes(anatomy);
    return ["hair","facial-hair","coloration","markings","clothing","accessory"].includes(value) && !(anatomy === "draconic" && (value === "hair" || value === "facial-hair"));
  }) ?? [];
  const selectedRacePart = racialOptions.includes(uploadPart) ? uploadPart : racialOptions[0];
  const formUpload = pref?.forms.find(form => form.formKey === uploadForm);
  const directSprite: ArtworkPurpose | undefined = !data ? undefined : data.isPlayerCharacter && !selectedForm
    ? foundation ? {kind:"body",family:foundation.bodyFamily,locomotion:"walk"} : undefined
    : {kind:selectedForm?"form":subject.kind==="creature"?"creature":"preset", family:formFamily?.bodyFamily ?? foundation?.bodyFamily ?? creatureProfile?.family ?? "unusual",
      locomotion:formFamily?.bodyFamily==="quadruped" ? "quadruped" : creatureProfile?.locomotion ?? (subject.kind==="creature"?"quadruped":"walk")};
  const changed = JSON.stringify(draft) !== JSON.stringify(baselineDraft);
  const saveControls = editable && !onStage && <div className="flex flex-wrap gap-2">
    <button type="button" className="st-button is-primary" disabled={!changed} onClick={() => void save()}>Save appearance</button>
    {changed && <button type="button" className="st-button is-secondary" onClick={() => {
      setDraft(baselineDraft ?? null); setFormId(""); setError(""); setNotice("Restored the saved appearance choices.");
    }}>Reset choices</button>}
  </div>;
  return <CardPanel className="grid gap-3">
    <header><h3 className="text-lg font-semibold">{subject.kind === "race" ? "Race appearance" : subject.kind === "creature" ? "Creature default appearance" : "Sprite appearance"}</h3>
      <p className="text-sm">{subject.kind === "race" ? "Choose the starting look for this race. Players can customize the look for their own character." : subject.kind === "creature" ? "Save the usual sprite for this creature. NPC authors can use it or choose a different sprite." : "Choose how this figure looks."}</p></header>
    {subject.kind === "race" && saveControls}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {data?.ready && !data.mutationReady && <p>This database needs migration 0190 for the updated appearance editor.</p>}
    {data?.ready && <section className="grid gap-2" aria-label={illustrationLabel}>
      <h4 className="font-semibold">{illustrationLabel}</h4>
      {illustration && <Illustration art={illustration} src={data.illustration && spriteReferenceKey(data.illustration.ref) === spriteReferenceKey(illustration.ref) ? savedImage(subject,data.revision,illustration.ref) : libraryImage(illustration.ref)}/>}
      {data.canEdit && !disabled && <ContextArtworkUpload actorId={actorId} destination={destination}
        action={`${illustration ? "Replace" : "Upload"} ${illustrationLabel.toLowerCase()}`} purpose={{kind:"portrait",subject:subject.kind}}
        allowOfficial={data.canPublish} onUploaded={({ref,asset})=>{
          setDraftIllustration({ref,name:asset.name,...illustrationDimensions(asset.width,asset.height)});
          setIllustration(ref);
          setNotice(onStage?"Image added to your draft. Use Save Character to keep it.":"Image added to your draft. Use Save appearance to keep it.");
        }}/>}
      {illustration && editable && <button type="button" className="st-button is-secondary justify-self-start" onClick={()=>setIllustration(null)}>Remove {illustrationLabel.toLowerCase()}</button>}
    </section>}
    {!data ? !error && <p role="status">Loading appearance…</p> : !data.ready ? <p>This database still needs the sprite appearance migrations. You can keep using the rest of the character sheet.</p> : subject.kind === "race" ? <>
      <details open={!pref?.bodyFamily}>
        <summary>{pref ? `Body shape · ${spriteBodyFamilies[pref.bodyFamily as keyof typeof spriteBodyFamilies] ?? pref.bodyFamily}` : "Choose a body shape"}</summary>
        <GuidedField label="Body shape" help="Choose the closest shape. It controls which bodies and clothes can fit this race.">
          <select aria-label="Body shape" className="st-control" disabled={!editable} value={pref?.bodyFamily ?? ""} onChange={event=>changeBodyFamily(event.target.value)}>
            <option value="">Choose a body shape</option>
            {Object.entries(spriteBodyFamilies).map(([key,name])=><option key={key} value={key}>{name}</option>)}
            {pref&&!Object.hasOwn(spriteBodyFamilies,pref.bodyFamily)&&<option value={pref.bodyFamily}>{pref.bodyFamily}</option>}
          </select>
        </GuidedField>
        <details><summary>Advanced body naming</summary>
          <label>Custom body name <input className="st-control" disabled={!editable} value={pref?.bodyFamily??""} onChange={event=>changeBodyFamily(event.target.value)}/></label>
        </details>
      </details>
      <datalist id={`race-body-${subject.id}`}>{Object.entries(spriteBodyFamilies).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</datalist>
      {pref?.bodyFamily && <section className="grid gap-2 rounded-lg border border-[var(--st-border)] p-3" aria-label="Default starting look">
        <h4 className="font-semibold">Default starting look</h4>
        <p className="text-sm">New characters start with this body and these parts. Choose official published artwork so every player can use it.</p>
        <p><strong>{defaultBase?.name ?? (pref.defaultBody ? "Default artwork unavailable" : "No default body selected")}</strong></p>
        {editable && <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="st-button is-secondary" onClick={() => setChoosingBody(value => !value)} aria-expanded={choosingBody}>{pref.defaultBody ? "Change default body" : "Choose a default body"}</button>
            {defaultBase && <button type="button" className="st-button is-secondary" aria-expanded={choosingDefaultPart} onClick={() => setChoosingDefaultPart(value => !value)}>Choose default parts</button>}
            {pref.defaultBody && <button type="button" className="st-button is-secondary" onClick={() => {
              setDraft({ ...pref, defaultBody: null, defaultComponents: [] }); setChoosingBody(false); setChoosingDefaultPart(false);
            }}>Clear default look</button>}
          </div>
          {choosingBody && <LibraryChooser key={pref.bodyFamily} actorId={actorId} kind="body" family={pref.bodyFamily} choose={asset => { remember(asset); setDefaultBody(asset); }} />}
          {defaultComponents.map(ref => <button key={spriteReferenceKey(ref)} type="button" className="st-button is-secondary justify-self-start" onClick={() => setDraft({
            ...pref, defaultComponents: defaultComponents.filter(part => spriteReferenceKey(part) !== spriteReferenceKey(ref)),
          })}>Remove {assets.get(spriteReferenceKey(ref))?.name ?? "default part"}</button>)}
          {choosingDefaultPart && defaultBase && <LibraryChooser key={defaultBase.sprite.alignment} actorId={actorId} kind="layer" family={pref.bodyFamily} alignment={defaultBase.sprite.alignment} gear={false} filter={asset => asset.sprite.kind === "layer" &&
            pref.optionalComponents.includes(asset.sprite.component) && spriteRegistration(asset.sprite, asset) === spriteRegistration(defaultBase.sprite, defaultBase)} choose={asset => {
            if (asset.sprite.kind !== "layer") return;
            const category = asset.sprite.component;
            const other = defaultComponents.filter(ref => {
              const prior = assets.get(spriteReferenceKey(ref))?.sprite;
              return prior?.kind !== "layer" || prior.component !== category;
            });
            remember(asset); setDraft({ ...pref, defaultComponents: [...other, asset.ref] }); setChoosingDefaultPart(false);
          }} />}
        </>}
        {defaultBase && <SpritePreview layers={[defaultBase, ...defaultComponents.flatMap(ref => {
          const part = assets.get(spriteReferenceKey(ref));
          return part ? [part] : [];
        })].map(layer => ({ ...layer, imageUrl: image(layer.ref) }))} label="Default body preview" controls />}
      </section>}
      {pref?.bodyFamily && editable && <>
        <section className="grid gap-2" aria-label="Race artwork library">
          <h4 className="font-semibold">Race artwork library</h4>
          {(["Masculine","Feminine",undefined] as const).map(presentation=><ContextArtworkUpload key={presentation ?? "variation"}
            actorId={actorId} destination={destination} action={presentation==="Masculine"?"Add male body artwork":presentation==="Feminine"?"Add female body artwork":"Add another body type"}
            purpose={{kind:"body",family:pref.bodyFamily,presentation,locomotion:"walk"}} allowOfficial={data.canPublish} onUploaded={addRaceArt}/>)}
          {selectedRacePart && <>
            <label>Artwork category <select className="st-control" aria-label="Race artwork category" value={selectedRacePart} onChange={event=>setUploadPart(event.target.value as SpriteComponent)}>
              {racialOptions.map(value=><option key={value} value={value}>{value==="coloration" ? pref.bodyFamily==="draconic"?"Scale coloration":pref.bodyFamily==="bestial"?"Fur coloration":"Skin coloration" : value.replaceAll("-"," ")}</option>)}
            </select></label>
            <BodyMatchedUpload key={selectedRacePart} actorId={actorId} family={pref.bodyFamily} component={selectedRacePart}
              destination={destination} allowOfficial={data.canPublish} onUploaded={addRaceArt}/>
          </>}
          {pref.forms.length > 0 && <label>Add artwork for a form <select className="st-control" value={uploadForm} onChange={event=>setUploadForm(event.target.value)}>
            <option value="">Choose a form</option>{pref.forms.map(form=><option key={form.formKey} value={form.formKey}>{data.forms.find(option=>option.key===form.formKey)?.name ?? "Other form"}</option>)}
          </select></label>}
          {formUpload && <ContextArtworkUpload key={formUpload.formKey} actorId={actorId} destination={destination} action="Add form artwork"
            purpose={{kind:"form",family:formUpload.bodyFamily,locomotion:formUpload.bodyFamily==="quadruped"?"quadruped":"walk"}} allowOfficial={data.canPublish} onUploaded={addRaceArt}/>}
          {!!pref.library?.length && <ul className="flex flex-wrap gap-2">{pref.library.map(ref=>{
            const art=assets.get(spriteReferenceKey(ref));
            return <li key={spriteReferenceKey(ref)}>{art?.name ?? "Saved artwork"}
              {art?.sprite.kind === "body" && spriteReferenceKey(ref) !== (defaultBody && spriteReferenceKey(defaultBody)) &&
                <button type="button" className="st-button is-secondary" onClick={() => setDefaultBody(art)}>Make default body</button>}
              <button type="button" className="st-button is-secondary" onClick={()=>setDraft({...pref,library:pref.library!.filter(item=>item!==ref)})}>Remove from race library</button></li>;
          })}</ul>}
        </section>
        {data.forms.length > 0 && <details><summary>Default form sprites</summary><div className="grid gap-3 py-2">
          {data.forms.map(form => {
            const selected = pref.forms.find(value => value.formKey === form.key);
            const defaultRef = selected?.defaultArtwork === undefined ? form.suggested?.ref : selected.defaultArtwork;
            const current = defaultRef && assets.get(spriteReferenceKey(defaultRef));
            const otherForms = pref.forms.filter(value => value.formKey !== form.key);
            return <section key={form.key} className="grid gap-2 rounded-lg border border-[var(--st-border)] p-3" aria-label={form.name}>
              <h5 className="font-semibold">{form.name}</h5>
              <label>Body shape <input aria-label={`${form.name} body shape`} list={`race-body-${subject.id}`} className="st-control" value={selected?.bodyFamily ?? ""} onChange={event => {
                const bodyFamily = event.target.value.trim();
                setDraft({ ...pref, forms: bodyFamily ? [...otherForms, { formKey: form.key, bodyFamily, defaultArtwork: null }] : otherForms });
              }} /></label>
              {selected && <><p>{current?.name ?? (selected.defaultArtwork === undefined ? form.suggested?.name : null) ?? (defaultRef ? "Default artwork unavailable" : "No default sprite")}</p>
                {current && <SpritePreview layers={[{ ...current, imageUrl: image(current.ref) }]} label={`${form.name} default sprite`} controls />}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="st-button is-secondary" aria-expanded={choosingDefaultForm === form.key} onClick={() => setChoosingDefaultForm(value => value === form.key ? "" : form.key)}>Choose form default</button>
                  {defaultRef && <button type="button" className="st-button is-secondary" onClick={() => {
                    setDraft({ ...pref, forms: [...otherForms, { ...selected, defaultArtwork: null }] }); setChoosingDefaultForm("");
                  }}>Clear form default</button>}
                </div>
                {choosingDefaultForm === form.key && <LibraryChooser key={selected.bodyFamily} actorId={actorId} kind="complete" family={selected.bodyFamily} choose={asset => {
                  remember(asset); setDraft({ ...pref, forms: [...otherForms, { ...selected, defaultArtwork: asset.ref }] }); setChoosingDefaultForm("");
                }} />}
              </>}
            </section>;
          })}
        </div></details>}
        <details><summary>Compatible appearance parts</summary><div className="grid gap-2 py-2">
          {spriteLayerOrder.map(value => <label key={value}><input type="checkbox" checked={pref.optionalComponents.includes(value)} onChange={event => setDraft({ ...pref, optionalComponents: event.target.checked ? [...pref.optionalComponents, value] : pref.optionalComponents.filter(component => component !== value) })} /> {value.replaceAll("-", " ")}</label>)}
        </div></details>
      </>}
    </> : <>
      <GuidedField label="Preview appearance" help="Select a saved form to see its artwork. A preview leaves the current rules form unchanged.">
        <select className="st-control" value={formId} onChange={event => setFormId(event.target.value)}><option value="">Natural appearance</option>{definition.forms.map(form => <option key={form.id} value={form.id}>{form.name}</option>)}</select>
      </GuidedField>
      {selectedForm && editable && <div className="flex flex-wrap items-end gap-2">
        <label>Form appearance name <input className="st-control" value={selectedForm.name} maxLength={100} onChange={event => updateSet({ ...definition, forms: definition.forms.map(form => form.id === formId ? { ...form, name: event.target.value } : form) })} /></label>
        {data.forms.length > 0 && <label>Link to an existing form <select className="st-control" value={selectedForm.formKey ?? ""} onChange={event => updateSet({ ...definition, forms: definition.forms.map(form => form.id === formId ? { ...form, formKey: event.target.value || undefined } : form) })}>
          <option value="">Cosmetic preview only</option>{data.forms.map(form => <option key={form.key} value={form.key}>{form.name}</option>)}
        </select></label>}
        {formSuggestion && <button type="button" className="st-button is-secondary" onClick={() => updateSet({
          ...definition, forms: definition.forms.map(form => form.id === formId ? { ...form, artwork: { kind: "complete", artwork: formSuggestion.ref } } : form),
        })}>Use animated {formSuggestion.name.toLowerCase()}</button>}
        <button type="button" className="st-button is-secondary" onClick={() => { updateSet({ ...definition, forms: definition.forms.filter(form => form.id !== formId) }); setFormId(""); }}>Remove appearance form</button>
      </div>}
      {!selectedForm && automaticDefault && <p className="text-sm">Starting with the race’s default look. Customize it here or use Save Character to keep it.</p>}
      {subject.kind === "character" && !selectedForm && defaultAvailable && !automaticDefault && editable &&
        JSON.stringify(definition.primary) !== JSON.stringify(defaultAvailable) &&
        <button type="button" className="st-button is-secondary" onClick={() => updateSet({ ...definition, primary: defaultAvailable })}>Use this race’s default body</button>}
      {!selectedForm && data.creatureDefault && editable && <button type="button" className="st-button is-secondary" onClick={() => updateSet({ ...definition, primary: data.creatureDefault!.primary })}>Use the creature’s default sprite</button>}
      <AppearanceChoice key={formId || "natural"} actorId={actorId} choice={selectedForm ? selectedForm.artwork : effectiveDefinition.primary} change={choice => {
        if (selectedForm) {
          if (!choice) { updateSet({ ...definition, forms: definition.forms.filter(form => form.id !== formId) }); setFormId(""); }
          else updateSet({ ...definition, forms: definition.forms.map(form => form.id === formId ? { ...form, artwork: choice } : form) });
        } else updateSet({ ...effectiveDefinition, primary: choice });
      }} family={selectedForm ? (formFamily && foundation ? { ...foundation, bodyFamily: formFamily.bodyFamily, defaultBody: null, defaultComponents: [] } : null) : foundation} assets={assets} remember={remember} image={image} disabled={!editable} buildCharacter={!selectedForm && data.isPlayerCharacter} equipped={selectedForm ? [] : data.equipped.flatMap(item => item.artwork)} directSprite={directSprite} destination={destination} allowOfficial={data.canPublish} />
      {editable && effectiveDefinition.primary && definition.forms.length < 12 && <button type="button" className="st-button is-secondary" onClick={() => {
        const id = crypto.randomUUID(); const name = `Alternate appearance ${definition.forms.length + 1}`;
        updateSet({ ...effectiveDefinition, forms: [...definition.forms, { id, name, artwork: effectiveDefinition.primary! }] }); setFormId(id);
      }}>Add a form appearance</button>}
    </>}
    {subject.kind !== "race" && saveControls}
    {editable && onStage && <p className="text-sm">Use Save Character to keep these choices.</p>}
    {editable && <a className="text-sm underline" href="/artwork" target="_blank" rel="noreferrer">Manage my artwork</a>}
  </CardPanel>;
}
