"use client";
import { useState } from "react";

type Props = { label: string; values: string[]; onChange: (values: string[]) => void };

export function ArtworkTagsInput(props: Props) {
  return <TagsDraft key={JSON.stringify(props.values)} {...props} />;
}

function TagsDraft({ label, values, onChange }: Props) {
  const [text, setText] = useState(values.join(", "));
  return <label>{label}<input aria-label={label} className="st-control" value={text}
    onChange={event => setText(event.target.value)}
    onBlur={() => onChange(text.split(",").map(value => value.trim()).filter(Boolean))} /></label>;
}
