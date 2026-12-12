import { disabledValues } from '../core/configuration';
import { useConfigurator, useConfiguratorStore } from '../core/react';
import type { OptionGroup } from '../core/types';

export function OptionsPanel() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const quantity = useConfigurator((s) => s.config.quantity);
  const { setOption, setQuantity } = useConfiguratorStore().getState();

  return (
    <section className="card options-card">
      <h2 className="big-title">Canopy Tent Configurator</h2>
      {product.options.map((g) => (
        <OptionField key={g.id} group={g} value={selections[g.id]} disabled={disabledValues(product, selections, g.id)} onChange={(v) => setOption(g.id, v)} />
      ))}
      <fieldset className="opt-group">
        <legend>Quantity</legend>
        <div className="qty">
          <button type="button" onClick={() => setQuantity(quantity - 1)} aria-label="Decrease quantity">−</button>
          <input id="qty" type="number" min={1} max={999} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
          <button type="button" onClick={() => setQuantity(quantity + 1)} aria-label="Increase quantity">+</button>
        </div>
        <p className="hint">5% off 2+, 10% off 5+, 15% off 10+</p>
      </fieldset>
    </section>
  );
}

function OptionField({ group, value, disabled, onChange }: { group: OptionGroup; value: string; disabled: Map<string, string>; onChange: (v: string) => void }) {
  return (
    <fieldset className="opt-group">
      <legend>{group.label}</legend>
      {group.display === 'cards' && (
        <div className="radio-list">
          {group.values.map((v) => (
            <label key={v.id} className={`radio-row ${disabled.has(v.id) ? 'disabled' : ''}`} title={disabled.get(v.id)}>
              <input type="radio" name={group.id} value={v.id} checked={v.id === value} disabled={disabled.has(v.id)} onChange={() => onChange(v.id)} />
              <span className="radio-label">{v.label}</span>
              {v.description && <span className="radio-desc">{v.description}</span>}
            </label>
          ))}
        </div>
      )}
      {group.display === 'swatches' && (
        <div className="big-swatches">
          {group.values.map((v) => (
            <button key={v.id} type="button" className={`big-swatch ${v.id === value ? 'active' : ''}`} style={{ background: v.swatch }} disabled={disabled.has(v.id)} title={disabled.get(v.id) ?? v.label} aria-label={v.label} aria-pressed={v.id === value} onClick={() => onChange(v.id)} />
          ))}
        </div>
      )}
      {group.display === 'select' && (
        <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={group.label}>
          {group.values.map((v) => (
            <option key={v.id} value={v.id} disabled={disabled.has(v.id)}>
              {v.label}{disabled.has(v.id) ? ` - ${disabled.get(v.id)}` : ''}
            </option>
          ))}
        </select>
      )}
    </fieldset>
  );
}
