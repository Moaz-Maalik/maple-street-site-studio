/**
 * Generic form renderer driven by the catalog's FieldSpecs. New section types
 * get an editor for free; nothing here knows about bakeries or opening hours.
 */
import { useId } from 'react';
import { isPlainObject, type FieldSpec, type PlainObject } from '@site-studio/shared';

interface FieldsProps {
  fields: FieldSpec[];
  value: PlainObject;
  onChange: (next: PlainObject) => void;
  errors: Record<string, string>;
  path?: string;
  /** Row groups use this to grey out times when "Closed" is ticked. */
  disabledKeys?: Set<string>;
}

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));

export function Fields({ fields, value, onChange, errors, path = '', disabledKeys }: FieldsProps) {
  return (
    <>
      {fields.map((field) => (
        <Field
          key={field.key}
          field={field}
          value={value[field.key]}
          path={join(path, field.key)}
          errors={errors}
          disabled={disabledKeys?.has(field.key) ?? false}
          onChange={(v) => onChange({ ...value, [field.key]: v })}
        />
      ))}
    </>
  );
}

interface FieldProps {
  field: FieldSpec;
  value: unknown;
  path: string;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (value: unknown) => void;
}

function ErrorText({ message }: { message?: string }) {
  return message ? (
    <span className="field__error" role="alert">
      {message}
    </span>
  ) : null;
}

function Field({ field, value, path, errors, disabled, onChange }: FieldProps) {
  const id = useId();
  const error = errors[path];

  switch (field.kind) {
    case 'text':
    case 'textarea':
    case 'time': {
      const common = {
        id,
        value: typeof value === 'string' ? value : '',
        disabled,
        'aria-invalid': error ? true : undefined,
        placeholder: 'placeholder' in field ? field.placeholder : undefined,
      };
      return (
        <div className={`field field--${field.kind} ${error ? 'has-error' : ''}`}>
          <label htmlFor={id}>{field.label}</label>
          {field.kind === 'textarea' ? (
            <textarea
              {...common}
              rows={Math.min(12, Math.max(3, Math.ceil(common.value.length / 45)))}
              onChange={(e) => onChange(e.target.value)}
            />
          ) : (
            <input
              {...common}
              type={field.kind === 'time' ? 'time' : 'text'}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
          {field.help && <span className="field__help">{field.help}</span>}
          <ErrorText message={error} />
        </div>
      );
    }

    case 'checkbox':
      return (
        <div className="field field--checkbox">
          <label>
            <input type="checkbox" checked={value === true} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            {field.label}
          </label>
          <ErrorText message={error} />
        </div>
      );

    case 'select':
      return (
        <div className="field field--select">
          <label htmlFor={id}>{field.label}</label>
          <select id={id} value={String(value ?? '')} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ErrorText message={error} />
        </div>
      );

    case 'group': {
      const obj = isPlainObject(value) ? value : {};
      const row = field.layout === 'row';
      const disabledKeys = row && obj.closed === true ? new Set(field.fields.filter((f) => f.key !== 'closed').map((f) => f.key)) : undefined;
      return (
        row ? (
          <div className="group group--row" role="group" aria-labelledby={id}>
            <span id={id} className="group__row-label">
              {field.label}
            </span>
            <div className="group__fields">
              <Fields fields={field.fields} value={obj} errors={errors} path={path} disabledKeys={disabledKeys} onChange={onChange} />
            </div>
            <ErrorText message={error} />
          </div>
        ) : (
          <fieldset className="group">
            <legend>{field.label}</legend>
            <div className="group__fields">
              <Fields fields={field.fields} value={obj} errors={errors} path={path} onChange={onChange} />
            </div>
            <ErrorText message={error} />
          </fieldset>
        )
      );
    }

    case 'list': {
      const items = Array.isArray(value) ? (value as PlainObject[]) : [];
      const update = (next: PlainObject[]) => onChange(next);
      const move = (from: number, to: number) => {
        const next = [...items];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item!);
        update(next);
      };
      const atMax = items.length >= field.maxItems;
      const atMin = items.length <= (field.minItems ?? 0);
      return (
        <fieldset className="list">
          <legend>
            {field.label} <span className="list__count">({items.length})</span>
          </legend>
          {items.map((item, i) => {
            const title = field.itemTitleKey ? String(item[field.itemTitleKey] ?? '').trim() : '';
            return (
              <div className="list__item" key={i}>
                <div className="list__head">
                  <span className="list__title">{title || `${capitalise(field.itemLabel)} ${i + 1}`}</span>
                  <span className="list__actions">
                    <button type="button" className="icon-btn" aria-label={`Move ${field.itemLabel} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                      ↑
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Move ${field.itemLabel} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      aria-label={`Remove ${field.itemLabel}`}
                      disabled={atMin}
                      onClick={() => update(items.filter((_, j) => j !== i))}
                    >
                      ✕
                    </button>
                  </span>
                </div>
                <Fields
                  fields={field.fields}
                  value={item}
                  errors={errors}
                  path={join(path, i)}
                  onChange={(next) => update(items.map((it, j) => (j === i ? next : it)))}
                />
              </div>
            );
          })}
          <button type="button" className="btn btn--ghost list__add" disabled={atMax} onClick={() => update([...items, structuredClone(field.newItem)])}>
            + Add {field.itemLabel}
          </button>
          {atMax && <span className="field__help">That’s the most this section can hold.</span>}
          <ErrorText message={error} />
        </fieldset>
      );
    }
  }
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
