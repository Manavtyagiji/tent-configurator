import { disabledValues } from '../core/configuration';
import { useConfigurator, useConfiguratorStore } from '../core/react';
import type { OptionGroup } from '../core/types';

/** Renders any product's option groups from its definition. */
export function OptionsPanel() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const quantity = useConfigurator((s) => s.config.quantity);
  const { setOption, setQuantity } = useConfiguratorStore().getState();

  return (
    <section className="card options-card">
      <h2 className="card-title">Product options</h2>
      {product.options.map((g) => (
        <OptionField key={g.id} group={g} value={selections[g.id]} disabled={disabledValues(product, selections, g.id)} onChange={(v) => setOption(g.id, v)} />
      ))}
      <div className="field">
        <label className="field-label" htmlFor="qty">Quantity</label>
        <div className="qty">
          <button type="button" onClick={() => setQuantity(quantity - 1)} aria-label="Decrease quantity">−</button>
          <input id="qty" type="number" min={1} max={999} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
          <button type="button" onClick={() => setQuantity(quantity + 1)} aria-label="Increase quantity">+</button>
        </div>
        <p className="hint">Save 5% on 2+, 10% on 5+, 15% on 10+</p>
      </div>
    </section>
  );
}

function OptionField({ group, value, disabled, onChange }: { group: OptionGroup; value: string; disabled: Map<string, string>; onChange: (v: string) => void }) {
  return (
    <div className="field" role="group" aria-label={group.label}>
      <div className="field-label">{group.label}</div>
      {group.display === 'cards' && (
        <div className="cards">
          {group.values.map((v) => (
            <button key={v.id} type="button" className={`opt-card ${v.id === value ? 'active' : ''}`} disabled={disabled.has(v.id)} title={disabled.get(v.id)} onClick={() => onChange(v.id)} aria-pressed={v.id === value}>
              <span className="opt-card-title">{v.label}</span>
              {v.description && <span className="opt-card-desc">{v.description}</span>}
            </button>
          ))}
        </div>
      )}
      {group.display === 'swatches' && (
        <div className="swatches">
          {group.values.map((v) => (
            <button key={v.id} type="button" className={`swatch-btn ${v.id === value ? 'active' : ''}`} disabled={disabled.has(v.id)} title={disabled.get(v.id) ?? v.label} onClick={() => onChange(v.id)} aria-pressed={v.id === value}>
              <span className="swatch" style={{ background: v.swatch }} />
              {v.label}
            </button>
          ))}
        </div>
      )}
      {group.display === 'select' && (
        <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
          {group.values.map((v) => (
            <option key={v.id} value={v.id} disabled={disabled.has(v.id)}>
              {v.label}{disabled.has(v.id) ? ` – ${disabled.get(v.id)}` : ''}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
