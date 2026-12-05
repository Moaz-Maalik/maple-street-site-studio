import { Button } from '../../components/ui';
import { SaveIndicator } from '../../features/page';

export function TopBar({ businessName, onOpenHistory }: { businessName: string; onOpenHistory: () => void }) {
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="topbar__logo" aria-hidden>
          ◐
        </span>
        <div className="topbar__title">
          <div className="topbar__name">{businessName}</div>
          <div className="topbar__product">Site Studio</div>
        </div>
      </div>
      <SaveIndicator />
      {/* Phones only: on desktop the History tab is always visible. */}
      <Button size="sm" className="topbar__history" onClick={onOpenHistory}>
        History
      </Button>
    </header>
  );
}
