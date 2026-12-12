import { visiblePanels } from '../core/configuration';
import { useConfigurator, useConfiguratorStore } from '../core/react';

/** Lists every customisable section; selecting one syncs the 2D editor and flies the 3D camera to it. */
export function PanelNavigator() {
  const product = useConfigurator((s) => s.product);
  const selections = useConfigurator((s) => s.config.selections);
  const panels = useConfigurator((s) => s.config.panels);
  const selected = useConfigurator((s) => s.selectedPanelId);
  const { selectPanel } = useConfiguratorStore().getState();
  const visible = visiblePanels(product, selections);
  const groups = [...new Set(visible.map((p) => p.group))];

  return (
    <section className="card nav-card">
      <h2 className="card-title">Panels <span className="muted">· customise each section</span></h2>
      {groups.map((g) => (
        <div key={g} className="panel-group">
          <div className="panel-group-label">{g}</div>
          <div className="panel-chips">
            {visible.filter((p) => p.group === g).map((p) => {
              const d = panels[p.id];
              return (
                <button key={p.id} type="button" className={`panel-chip ${p.id === selected ? 'active' : ''}`} onClick={() => selectPanel(p.id)} aria-pressed={p.id === selected}>
                  <span className="swatch sm" style={{ background: d.fill }} />
                  {p.label.split('·').pop()?.trim()}
                  {d.layers.length > 0 && <span className="badge">{d.layers.length}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
