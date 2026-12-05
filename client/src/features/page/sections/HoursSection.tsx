import { DAYS, DAY_LABELS, type PropsOf } from '@site-studio/shared';
import { InlineText } from '../../../components/RichText';
import { formatTime } from '../../../utils/format';
import { Heading } from './parts';

export function HoursSection({ props }: { props: PropsOf<'hours'> }) {
  return (
    <section className="s-hours">
      <Heading text={props.heading} />
      <table>
        <tbody>
          {DAYS.map((day) => {
            const d = props.days[day];
            return (
              <tr key={day} className={d.closed ? 'is-closed' : undefined}>
                <th scope="row">{DAY_LABELS[day]}</th>
                <td>{d.closed ? 'Closed' : `${formatTime(d.open)} – ${formatTime(d.close)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {props.note && (
        <p className="s-hours__note">
          <InlineText text={props.note} />
        </p>
      )}
    </section>
  );
}
