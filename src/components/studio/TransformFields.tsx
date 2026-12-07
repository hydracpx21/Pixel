import { useEffect, useState } from "react";
export type TransformPatch = {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
};

export interface Transformable {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

const AXES = [
  { key: "x", label: "X", className: "axis-x" },
  { key: "y", label: "Y", className: "axis-y" },
  { key: "z", label: "Z", className: "axis-z" },
] as const;

function NumberField({
  value,
  axis,
  disabled,
  step,
  onCommit,
}: {
  value: number;
  axis: string;
  disabled?: boolean;
  step: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(() => String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  return (
    <label className={`num-field ${axis}`}>
      <span>{axis.replace("axis-", "").toUpperCase()}</span>
      <input
        type="number"
        step={step}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          const parsed = Number.parseFloat(event.target.value);
          if (!Number.isNaN(parsed)) onCommit(parsed);
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}

export function TransformFields({
  selection,
  disabled,
  onChange,
}: {
  selection: Transformable;
  disabled?: boolean;
  onChange: (patch: TransformPatch) => void;
}) {
  const rows: Array<{ key: keyof TransformPatch; label: string; values: [number, number, number]; step: number }> = [
    { key: "position", label: "Posição", values: selection.position, step: 0.1 },
    { key: "rotation", label: "Rotação", values: selection.rotation, step: 1 },
    { key: "scale", label: "Escala", values: selection.scale, step: 0.05 },
  ];

  return (
    <div className="transform-fields">
      {rows.map((row) => (
        <div key={row.key} className="transform-row">
          <span className="transform-row__label">{row.label}</span>
          <div className="transform-row__inputs">
            {AXES.map((axis, index) => (
              <NumberField
                key={axis.key}
                axis={axis.className}
                value={row.values[index]}
                step={row.step}
                disabled={disabled}
                onCommit={(value) => {
                  const next = [...row.values] as [number, number, number];
                  next[index] = value;
                  onChange({ [row.key]: next });
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
