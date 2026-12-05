"use client";

import { terrainIllustrationLabels, terrainIllustrations, type TerrainIllustration } from "@/features/map-rendering/geographic-presentation";

export function TerrainIllustrationPicker({ value, label, onChange, disabled }: {
  value: TerrainIllustration | undefined;
  label: string;
  onChange: (value: TerrainIllustration | undefined) => void;
  disabled?: boolean;
}) {
  return <label>{label}<select aria-label={label} className="st-control" disabled={disabled} value={value ?? ""}
    onChange={event => onChange(event.target.value ? event.target.value as TerrainIllustration : undefined)}>
    <option value="">Use the selected artwork</option>
    {terrainIllustrations.map(kind => <option key={kind} value={kind}>{terrainIllustrationLabels[kind]}</option>)}
  </select></label>;
}
