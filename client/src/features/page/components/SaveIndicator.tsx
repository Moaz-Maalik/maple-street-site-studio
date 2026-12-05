import { cn } from '../../../utils/cn';
import { useIsSaving } from '../api/page';

export function SaveIndicator() {
  const saving = useIsSaving();
  return (
    <div className={cn('save', saving && 'save--saving')} role="status">
      <span className="save__dot" aria-hidden />
      {saving ? 'Saving…' : 'All changes saved'}
    </div>
  );
}
