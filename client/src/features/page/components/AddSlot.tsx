import { cn } from '../../../utils/cn';

export function AddSlot({ onClick, last }: { onClick: () => void; last?: boolean }) {
  return (
    <div className={cn('add-slot', last && 'add-slot--last')}>
      <button type="button" onClick={onClick}>
        + Add section{last ? '' : ' here'}
      </button>
    </div>
  );
}
