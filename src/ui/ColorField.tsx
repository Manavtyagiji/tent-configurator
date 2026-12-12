export function ColorField({ value, onChange, presets, label }: { value: string; onChange: (c: string) => void; presets: string[]; label: string }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="color-row">
        {presets.map((c) => (
          <button key={c} type="button" className={`color-dot ${c.toLowerCase() === value.toLowerCase() ? 'active' : ''}`} style={{ background: c }} onClick={() => onChange(c)} aria-label={`${label} ${c}`} />
        ))}
        <label className="color-custom" title="Custom colour">
          <input type="color" value={normalizeHex(value)} onChange={(e) => onChange(e.target.value)} aria-label={`${label} custom`} />
          <span>{value.toUpperCase()}</span>
        </label>
      </div>
    </div>
  );
}

function normalizeHex(v: string) {
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map((c) => c + c).join('');
  return '#000000';
}
