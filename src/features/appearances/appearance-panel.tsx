"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { CardPanel } from "@/components/cards";
import { GuidedField } from "@/components/field-guidance";
import { artworkApi } from "@/features/worlds/artwork-client";
import type { AppearanceTarget } from "./appearance-target";
import type { readAppearance } from "./appearance-service";
import { spriteBodyFamilies } from "./sprite-artwork-editor";
import { spriteAnimationLabel, spriteLayerOrder, spriteRegistration } from "./sprite-artwork";
import { resolveSpriteComposition, spriteAppearanceReferences, spriteReferenceKey, type AppearanceDraftCommand, type RaceSpriteFoundation, type ResolvedSpriteArtwork, type SpriteAppearance, type SpriteAppearanceSet, type SpriteReference } from "./sprite-appearance";
import { SpritePreview } from "./sprite-preview";

type Resource = Awaited<ReturnType<typeof readAppearance>>;
type LibraryAsset = ResolvedSpriteArtwork & { canUse: boolean };
const empty: SpriteAppearanceSet = { version: 1, primary: null, forms: [] };

const urlFor = ({ kind, id }: AppearanceTarget) => `/api/appearances?kind=${kind}&id=${id}`;
function libraryImage(ref: SpriteReference) {
  return `/api/artwork/image?collection=${ref.collectionId}&collectionVersion=${ref.collectionVersion}&asset=${ref.assetId}&version=${ref.assetVersion}`;
}
function savedImage(subject: AppearanceTarget, revision: number, ref: SpriteReference) {
  return `${urlFor(subject)}&revision=${revision}&collection=${ref.collectionId}&collectionVersion=${ref.collectionVersion}&asset=${ref.assetId}&assetVersion=${ref.assetVersion}`;
}

export function SavedAppearance({ actorId, subject, fallback = null, withArtwork, thumbnail, controls, equipmentVersion }: { actorId: string; subject: AppearanceTarget; fallback?: ReactNode; withArtwork?: ReactNode; thumbnail?: boolean; controls?: boolean; equipmentVersion?: string }) {
  const [saved, setSaved] = useState<{ scope: string; resource: Resource }>();
  const url = urlFor(subject);
  const scope = `${actorId}:${url}`;
  const resource = saved?.scope === scope ? saved.resource : undefined;
  useEffect(() => {
    let active = true;
    void artworkApi<Resource>(actorId, url).then(data => { if (active) setSaved({ scope, resource: data }); }, () => { if (active) setSaved(undefined); });
    return () => { active = false; };
  }, [actorId, scope, url, equipmentVersion]);
  const document = resource?.document;
  if (!resource || !document || !("primary" in document) || !document.primary) return fallback;
  let layers: ResolvedSpriteArtwork[];
  try {
    const assets = new Map(resource.assets.map(asset => [spriteReferenceKey(asset.ref), asset]));
    layers = resolveSpriteComposition(document.primary, assets, resource.foundation ?? undefined);
  } catch { return fallback; }
  const equipped = resource.equipped.flatMap(item => item.artwork.map(layer => ({ ...layer, imageUrl: libraryImage(layer.ref) })));
  const withoutArtwork = resource.equipped.filter(item => item.artwork.length === 0);
  return <>
    <SpritePreview layers={[...layers.map(layer => ({ ...layer, imageUrl: savedImage(subject, resource.revision, layer.ref) })), ...equipped]} label="Saved character sprite" thumbnail={thumbnail} controls={controls} />
    {controls && withoutArtwork.length > 0 && <details><summary>Equipped items without visible artwork ({withoutArtwork.length})</summary>
      <ul>{withoutArtwork.map(item => <li key={item.itemId}>{item.name}</li>)}</ul>
    </details>}
    {withArtwork}
  </>;
}

function LibraryChooser({ actorId, family, kind, alignment, component, gear, filter, choose }: { actorId: string; family?: string; kind: "body" | "layer" | "figure" | "complete"; alignment?: string; component?: string; gear?: boolean; filter: (asset: LibraryAsset) => boolean; choose: (asset: LibraryAsset) => void }) {
  const descriptionId = useId();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<{ assets: LibraryAsset[]; hasMore: boolean }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ kind, search: query, offset: String(offset) });
    if (family) params.set("family", family);
    if (alignment) params.set("alignment", alignment);
    if (component) params.set("component", component);
    if (gear !== undefined) params.set("gear", gear ? "yes" : "no");
    void artworkApi<{ assets: LibraryAsset[]; hasMore: boolean }>(actorId, `/api/appearances/library?${params}`).then(next => {
      if (active) setResult(next);
    }, failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [actorId, family, kind, alignment, component, gear, query, offset]);
  function show(nextOffset: number) { setResult(undefined); setError(""); setOffset(nextOffset); }
  const options = result?.assets.filter(filter) ?? [];
  return <div className="grid gap-3 rounded-lg border border-[var(--st-border)] p-3" role="group" aria-label="Sprite library">
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (search.trim() !== query || offset !== 0) { show(0); setQuery(search.trim()); } }}>
      <label>Search sprite artwork <input type="search" className="st-control" maxLength={120} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button type="submit" className="st-button is-secondary">Search</button>
    </form>
    {error ? <p role="alert">{error}</p> : !result ? <p role="status">Loading sprite artwork…</p> : options.length === 0 && <p>No matching pieces on this page. Try a different search or browse the next page.</p>}
    {!!options.length && <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(8rem,100%),1fr))] gap-2">
      {options.map(asset => <li key={spriteReferenceKey(asset.ref)}>
        <button type="button" className="st-button is-secondary flex h-full w-full flex-col items-center gap-2 text-center" aria-label={asset.name} aria-describedby={`${descriptionId}-${asset.ref.assetId}`} onClick={() => choose(asset)} disabled={!asset.canUse}>
          <SpritePreview layers={[{ ...asset, imageUrl: libraryImage(asset.ref) }]} label="" />
          <span>{asset.name}</span><small id={`${descriptionId}-${asset.ref.assetId}`}>{asset.canUse ? spriteAnimationLabel(asset.sprite) : "View only"}</small>
        </button>
      </li>)}
    </ul>}
    {(offset > 0 || result?.hasMore) && <div className="flex flex-wrap gap-2">
      <button type="button" className="st-button is-secondary" onClick={() => show(offset - 24)} disabled={offset === 0}>Previous artwork</button>
      <button type="button" className="st-button is-secondary" onClick={() => show(offset + 24)} disabled={!result?.hasMore}>More artwork</button>
    </div>}
  </div>;
}

function AppearanceChoice({ actorId, choice, change, family, assets, remember, image, disabled, buildCharacter, equipped }: {
  actorId: string; choice: SpriteAppearance | null; change: (choice: SpriteAppearance | null) => void; family?: RaceSpriteFoundation | null;
  assets: ReadonlyMap<string, ResolvedSpriteArtwork>; remember: (asset: LibraryAsset) => void;
  image: (ref: SpriteReference) => string; disabled: boolean; buildCharacter?: boolean;
  equipped: readonly ResolvedSpriteArtwork[];
}) {
  const [browsing, setBrowsing] = useState<"sprite" | "body" | "component" | null>(null);
  const [component, setComponent] = useState("");
  const [bodyNotice, setBodyNotice] = useState("");
  const draft = choice ?? (buildCharacter && family?.defaultBody ? { kind: "modular" as const, body: family.defaultBody, components: family.defaultComponents ?? [] } : null);
  const baseRef = draft?.kind === "modular" ? draft.body : draft?.artwork;
  const base = baseRef && assets.get(spriteReferenceKey(baseRef));
  let layers: ResolvedSpriteArtwork[] = [];
  let hold = "";
  if (draft) {
    try {
      layers = resolveSpriteComposition(draft, assets, family ?? undefined);
    }
    catch (error) { hold = error instanceof Error ? error.message : "The saved sprite is unavailable."; }
  }
  const registration = base && spriteRegistration(base.sprite, base);
  const compatibleGear = equipped.filter(layer => spriteRegistration(layer.sprite, layer) === registration);
  return <div className="grid gap-3">
    <SpritePreview key={baseRef && spriteReferenceKey(baseRef)} layers={[...layers.map(layer => ({ ...layer, imageUrl: image(layer.ref) })), ...compatibleGear.map(layer => ({ ...layer, imageUrl: libraryImage(layer.ref) }))]} label={base?.name ?? "Preview of this appearance"} controls />
    {!choice && draft && <small>Suggested body. Choose a body or part to add it to this character.</small>}
    {hold && <p role="status">{hold}</p>}
    {bodyNotice && <p role="status">{bodyNotice}</p>}
    {!disabled && <div className="flex flex-wrap gap-2">
      {buildCharacter
        ? <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "body" ? null : "body")} aria-expanded={browsing === "body"}>{choice ? "Change body type" : "Choose a body type"}</button>
        : <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "sprite" ? null : "sprite")} aria-expanded={browsing === "sprite"}>{choice ? "Change sprite" : "Choose a sprite"}</button>}
      {base && draft?.kind === "modular" && <button type="button" className="st-button is-secondary" onClick={() => { setBrowsing(browsing === "component" ? null : "component"); setComponent(""); }} aria-expanded={browsing === "component"}>Customize parts</button>}
      {buildCharacter && <button type="button" className="st-button is-secondary" onClick={() => setBrowsing(browsing === "sprite" ? null : "sprite")} aria-expanded={browsing === "sprite"}>Browse complete sprites</button>}
      {choice && <button type="button" className="st-button is-secondary" onClick={() => { change(null); setBrowsing(null); }}>Clear this sprite</button>}
    </div>}
    {choice?.kind === "modular" && choice.components.length > 0 && <ul className="flex flex-wrap gap-2">
      {choice.components.map(ref => {
        const part = assets.get(spriteReferenceKey(ref));
        return <li key={spriteReferenceKey(ref)}><span>{part?.name ?? "Retained component"} </span>{!disabled && <button type="button" className="st-button is-secondary" aria-label={`Remove ${part?.name ?? "component"}`} onClick={() => change({ ...choice, components: choice.components.filter(value => value !== ref) })}>Remove</button>}</li>;
      })}
    </ul>}
    {browsing === "component" && !disabled && <label>Appearance category <select className="st-control" value={component} onChange={event => setComponent(event.target.value)}>
      <option value="">All compatible categories</option>{(family?.optionalComponents ?? spriteLayerOrder).filter(value => value !== "equipment").map(value => <option key={value} value={value}>{value === "coloration" ? "Skin, fur or scales" : value.replaceAll("-", " ")}</option>)}
    </select></label>}
    {browsing && !disabled && <LibraryChooser key={`${browsing}:${family?.bodyFamily ?? base?.sprite.bodyFamily ?? "all"}:${component}`} actorId={actorId} kind={browsing === "component" ? "layer" : browsing === "body" ? "body" : buildCharacter ? "complete" : "figure"} family={family?.bodyFamily ?? (browsing === "component" ? base?.sprite.bodyFamily : undefined)} alignment={browsing === "component" ? base?.sprite.alignment : undefined} component={browsing === "component" ? component || undefined : undefined} gear={browsing === "component" ? false : undefined} filter={asset => {
      if (browsing !== "component") return asset.sprite.kind !== "layer";
      return !!base && asset.sprite.kind === "layer" && (!component || asset.sprite.component === component)
        && (!family || family.optionalComponents.includes(asset.sprite.component)) && spriteRegistration(base.sprite, base) === spriteRegistration(asset.sprite, asset);
    }} choose={asset => {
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
        change({ kind: "modular", body: asset.ref, components });
      }
      else if (asset.sprite.kind === "complete") change({ kind: "complete", artwork: asset.ref });
      setBrowsing(null);
    }} />}
  </div>;
}

export function EquipmentAppearancePanel({ actorId, itemId, disabled }: { actorId: string; itemId: number; disabled?: boolean }) {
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
  async function save(next: SpriteReference[]) {
    if (!data || !enabled) return;
    setSaving(true); setMessage("");
    try {
      await artworkApi(actorId, url, "POST", { revision: data.revision, document: { version: 1, variants: next } });
      setData(await artworkApi<Resource>(actorId, url));
      setChoosing(false); setMessage("Equipment artwork saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Equipment artwork could not be saved.");
    } finally { setSaving(false); }
  }
  return <CardPanel className="grid gap-3">
    <h3 className="text-lg font-semibold">Equipment artwork</h3>
    <p>Assign artwork for the bodies this item fits. A Character or NPC shows it when the item is in the matching equipment state and the viewer can use the artwork.</p>
    {message && <p role="status">{message}</p>}
    {data && !data.ready && <p>This database still needs the equipment appearance migration.</p>}
    {data?.ready && variants.length === 0 && <p>No artwork assigned.</p>}
    {variants.length > 0 && <ul className="grid gap-3">{variants.map(ref => {
      const key = spriteReferenceKey(ref);
      const asset = data?.assets.find(layer => spriteReferenceKey(layer.ref) === key);
      return <li key={key} className="grid gap-2">
        <strong>{asset?.name ?? "Saved artwork unavailable"}</strong>
        {asset && <SpritePreview layers={[{ ...asset, imageUrl: savedImage(subject, data!.revision, ref) }]} label={asset.name} controls />}
        {enabled && <button type="button" className="st-button is-secondary justify-self-start" onClick={() => void save(variants.filter(candidate => key !== spriteReferenceKey(candidate)))}>Remove this artwork</button>}
      </li>;
    })}</ul>}
    {enabled && <button type="button" className="st-button is-primary justify-self-start" aria-expanded={choosing} onClick={() => setChoosing(value => !value)}>Assign equipment artwork</button>}
    {enabled && choosing && <LibraryChooser actorId={actorId} kind="layer" gear filter={asset => !!asset.sprite.movementStandard} choose={asset => {
      const selected = asset.sprite.kind === "layer" ? asset.sprite.equipment : undefined;
      const next = variants.filter(ref => {
        const prior = data.assets.find(candidate => spriteReferenceKey(candidate.ref) === spriteReferenceKey(ref));
        return !prior || prior.sprite.kind !== "layer" || prior.sprite.equipment?.slot !== selected?.slot
          || spriteRegistration(prior.sprite, prior) !== spriteRegistration(asset.sprite, asset);
      });
      void save([...next, asset.ref]);
    }} />}
    {enabled && <a className="underline" href="/artwork" target="_blank" rel="noreferrer">Manage my artwork</a>}
  </CardPanel>;
}

export function AppearancePanel({ actorId, subject, disabled = false, draftFoundation, staged, onStage }: {
  actorId: string; subject: AppearanceTarget; disabled?: boolean; draftFoundation?: RaceSpriteFoundation | null;
  staged?: AppearanceDraftCommand; onStage?: (value: AppearanceDraftCommand) => void;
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
  const url = urlFor(subject);
  useEffect(() => {
    let active = true;
    void artworkApi<Resource>(actorId, url).then(value => {
      if (active) {
        setData(value);
        setDraft(subject.kind === "race" && !value.revision ? value.foundation : value.document);
      }
    }, failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [actorId, subject.kind, url]);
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
      setData(updated); setDraft(updated.document); setNotice("Appearance saved.");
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
  const baselineDraft = subject.kind === "race" && data?.revision === 0 ? data.foundation : data?.document;
  const displayed = selectedForm?.artwork ?? definition.primary;
  const defaultBody = subject.kind === "race" ? pref?.defaultBody : foundation?.defaultBody;
  const defaultComponents = subject.kind === "race" ? pref?.defaultComponents ?? [] : foundation?.defaultComponents ?? [];
  const defaultBase = defaultBody && assets.get(spriteReferenceKey(defaultBody));
  const previewReferences = [...(displayed ? spriteAppearanceReferences(displayed) : []), ...(defaultBody ? [defaultBody, ...defaultComponents] : [])];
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
  return <CardPanel className="grid gap-3">
    <header><h3 className="text-lg font-semibold">{subject.kind === "race" ? "Sprite foundation" : "Sprite appearance"}</h3>
      <p className="text-sm">{subject.kind === "race" ? "Choose the body structure that fits this race. Each character can choose their own look." : "Choose how this figure looks. Artwork leaves abilities, equipment and size rules as saved."}</p></header>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {data?.ready && !data.mutationReady && <p>This database needs migration 0190 for the updated appearance editor.</p>}
    {!data ? !error && <p role="status">Loading appearance…</p> : !data.ready ? <p>This database still needs the sprite appearance migrations. You can keep using the rest of the character sheet.</p> : subject.kind === "race" ? <>
      <GuidedField label="Body family" help="Body bases and clothing must fit the same body family. A race with an unfamiliar anatomy can stay unassigned or use a body family you made in Manage my artwork.">
        <input list={`race-body-${subject.id}`} className="st-control" disabled={!editable} value={pref?.bodyFamily ?? ""} onChange={event => {
          const family = event.target.value.trim();
          setDraft(family ? { version: 1, bodyFamily: family, defaultBody: null, optionalComponents: pref?.optionalComponents ?? [...spriteLayerOrder], forms: pref?.forms ?? [] } : null);
        }} />
      </GuidedField>
      <datalist id={`race-body-${subject.id}`}>{Object.entries(spriteBodyFamilies).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</datalist>
      {defaultBase && <SpritePreview layers={[defaultBase, ...defaultComponents.flatMap(ref => {
        const part = assets.get(spriteReferenceKey(ref));
        return part ? [part] : [];
      })].map(layer => ({ ...layer, imageUrl: image(layer.ref) }))} label="Default body preview" controls />}
      {pref?.bodyFamily && editable && <>
        <button type="button" className="st-button is-secondary" onClick={() => setChoosingBody(value => !value)} aria-expanded={choosingBody}>{pref.defaultBody ? "Change default body" : "Choose a default body"}</button>
        {choosingBody && <LibraryChooser key={pref.bodyFamily} actorId={actorId} kind="body" family={pref.bodyFamily} filter={() => true} choose={asset => { remember(asset); setDraft({ ...pref, defaultBody: asset.ref, defaultComponents: [] }); setChoosingBody(false); }} />}
        {defaultBase && <button type="button" className="st-button is-secondary" aria-expanded={choosingDefaultPart} onClick={() => setChoosingDefaultPart(value => !value)}>Choose default parts</button>}
        {defaultComponents.map(ref => <button key={spriteReferenceKey(ref)} type="button" className="st-button is-secondary" onClick={() => setDraft({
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
        <details><summary>Compatible components and existing forms</summary><div className="grid gap-2 py-2">
          {spriteLayerOrder.map(value => <label key={value}><input type="checkbox" checked={pref.optionalComponents.includes(value)} onChange={event => setDraft({ ...pref, optionalComponents: event.target.checked ? [...pref.optionalComponents, value] : pref.optionalComponents.filter(component => component !== value) })} /> {value.replaceAll("-", " ")}</label>)}
          {data.forms.map(form => <label key={form.key}>{form.name} body family <input list={`race-body-${subject.id}`} className="st-control" value={pref.forms.find(value => value.formKey === form.key)?.bodyFamily ?? ""} onChange={event => {
            const rest = pref.forms.filter(value => value.formKey !== form.key);
            const bodyFamily = event.target.value.trim();
            setDraft({ ...pref, forms: bodyFamily ? [...rest, { formKey: form.key, bodyFamily }] : rest });
          }} /></label>)}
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
      {subject.kind === "character" && !selectedForm && foundation?.defaultBody && !definition.primary && editable && <button type="button" className="st-button is-secondary" onClick={() => updateSet({ ...definition, primary: { kind: "modular", body: foundation.defaultBody!, components: foundation.defaultComponents ?? [] } })}>Use this race’s default body</button>}
      {!selectedForm && data.creatureDefault && editable && <button type="button" className="st-button is-secondary" onClick={() => updateSet({ ...definition, primary: data.creatureDefault!.primary })}>Use the creature’s default sprite</button>}
      <AppearanceChoice key={formId || "natural"} actorId={actorId} choice={selectedForm ? selectedForm.artwork : definition.primary} change={choice => {
        if (selectedForm) {
          if (!choice) { updateSet({ ...definition, forms: definition.forms.filter(form => form.id !== formId) }); setFormId(""); }
          else updateSet({ ...definition, forms: definition.forms.map(form => form.id === formId ? { ...form, artwork: choice } : form) });
        } else updateSet({ ...definition, primary: choice });
      }} family={selectedForm ? (formFamily && foundation ? { ...foundation, bodyFamily: formFamily.bodyFamily, defaultBody: null, defaultComponents: [] } : null) : foundation} assets={assets} remember={remember} image={image} disabled={!editable} buildCharacter={!selectedForm && data.isPlayerCharacter} equipped={selectedForm ? [] : data.equipped.flatMap(item => item.artwork)} />
      {editable && definition.primary && definition.forms.length < 12 && <button type="button" className="st-button is-secondary" onClick={() => {
        const id = crypto.randomUUID(); const name = `Alternate appearance ${definition.forms.length + 1}`;
        updateSet({ ...definition, forms: [...definition.forms, { id, name, artwork: definition.primary! }] }); setFormId(id);
      }}>Add a form appearance</button>}
    </>}
    {editable && !onStage && <div className="flex flex-wrap gap-2">
      <button type="button" className="st-button is-primary" disabled={JSON.stringify(draft) === JSON.stringify(baselineDraft)} onClick={() => void save()}>Save appearance</button>
      {JSON.stringify(draft) !== JSON.stringify(baselineDraft) && <button type="button" className="st-button is-secondary" onClick={() => {
        setDraft(baselineDraft ?? null); setFormId(""); setError(""); setNotice("Restored the saved appearance choices.");
      }}>Reset choices</button>}
    </div>}
    {editable && onStage && <p className="text-sm">Use Save Character to keep these choices.</p>}
    {editable && <a className="text-sm underline" href="/artwork" target="_blank" rel="noreferrer">Manage my artwork</a>}
  </CardPanel>;
}
