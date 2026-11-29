import { useEffect, useRef, useState } from 'react';

import { Button } from '../components/Button';
import { Check } from '../components/Check';
import { XIcon } from '../components/icons';
import type { TableSort } from './DataTable';

export type ColumnOption = { value: string; label: string };
export type ColumnFilter = { sort?: TableSort; values: string[] };

export function ColumnDialog({
  column,
  options,
  applied,
  onApply,
  onClose,
  reducedMotion,
}: {
  column: { key: string; label: string } | null;
  options: readonly ColumnOption[];
  applied: ColumnFilter;
  onApply: (key: string, value: ColumnFilter) => void;
  onClose: () => void;
  reducedMotion: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [order, setOrder] = useState<1 | -1 | 0>(0);
  const [values, setValues] = useState<string[]>([]);

  const appliedSort = applied.sort;
  const appliedOrder = appliedSort && appliedSort.key === column?.key ? appliedSort.order : 0;
  const appliedValues = applied.values.join('\u0000');

  useEffect(() => {
    if (column === null) {
      if (ref.current?.open) {
        if (typeof ref.current.close === 'function') ref.current.close();
        else ref.current.removeAttribute('open');
      }
      return;
    }
    setOrder(appliedOrder);
    setValues(applied.values);
    if (ref.current && !ref.current.open) {
      if (typeof ref.current.showModal === 'function') ref.current.showModal();
      else ref.current.setAttribute('open', '');
    }
  }, [column?.key, appliedOrder, appliedValues]);

  return (
    <dialog
      ref={ref}
      className="filter-dialog"
      aria-labelledby="column-dialog-title"
      data-reduced-motion={reducedMotion ? 'true' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
    >
      {column && (
        <>
          <header className="dialog-head">
            <h2 id="column-dialog-title">{column.label}</h2>
            <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
              <XIcon className="icon" />
            </button>
          </header>
          <form
            className="dialog-body"
            onSubmit={(event) => {
              event.preventDefault();
              onApply(column.key, {
                sort: order === 0 ? undefined : { key: column.key, order },
                values,
              });
            }}
          >
            <fieldset className="choices">
              <legend>排序</legend>
              <div className="spring-list sort-list" role="radiogroup" aria-label="排序">
                {(
                  [
                    [0, '保持当前'],
                    [1, '升序'],
                    [-1, '降序'],
                  ] as const
                ).map(([value, label]) => (
                  <Check
                    key={value}
                    role="radio"
                    label={label}
                    ariaLabel={label}
                    checked={order === value}
                    onChange={() => setOrder(value)}
                    boxSize={20}
                    fontSize={13}
                    strike="none"
                    reducedMotion={reducedMotion}
                  />
                ))}
              </div>
            </fieldset>
            {options.length > 0 && (
              <fieldset className="choices column-filters">
                <legend>筛选</legend>
                <div className="spring-list">
                  {options.map((option) => (
                    <Check
                      key={option.value}
                      className="filter-check"
                      label={option.label}
                      ariaLabel={option.label}
                      checked={values.includes(option.value)}
                      onChange={(checked) =>
                        setValues((current) =>
                          checked
                            ? [...current, option.value]
                            : current.filter((value) => value !== option.value),
                        )
                      }
                      boxSize={20}
                      fontSize={13}
                      strike="none"
                      reducedMotion={reducedMotion}
                    />
                  ))}
                </div>
              </fieldset>
            )}
            <footer className="dialog-actions">
              <Button type="button" onClick={onClose}>
                取消
              </Button>
              <Button type="submit" tone="primary">
                应用
              </Button>
            </footer>
          </form>
        </>
      )}
    </dialog>
  );
}
