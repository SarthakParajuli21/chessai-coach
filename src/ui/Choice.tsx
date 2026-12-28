import { cx } from './cx'

interface ChoiceProps<T extends string> {
  legend: string
  name: string
  value: T
  options: { value: T; label: string; description?: string }[]
  onChange: (value: T) => void
  columns?: 1 | 3 | 2
}

const columnClass = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

export function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  columns = 3,
}: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={cx('grid gap-2', columnClass[columns])}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              'flex min-h-11 cursor-pointer flex-col justify-center rounded-lg border border-line px-3 py-2 text-sm font-medium has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
              columns > 1 && 'text-center',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => {
                onChange(option.value)
              }}
              className="sr-only"
            />
            {option.label}
            {option.description && (
              <span className="mt-0.5 font-normal text-muted">{option.description}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
