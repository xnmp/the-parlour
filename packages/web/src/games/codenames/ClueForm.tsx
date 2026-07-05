import { useState } from 'react';
import { Button } from '../../components/Button';
import './ClueForm.css';

interface ClueFormProps {
  onSubmit: (word: string, count: number) => void;
}

const MAX_COUNT = 9;
const MAX_WORD_LENGTH = 20;

export function ClueForm({ onSubmit }: ClueFormProps) {
  const [word, setWord] = useState('');
  const [count, setCount] = useState(1);

  const trimmed = word.trim();
  const valid = trimmed.length > 0 && trimmed.length <= MAX_WORD_LENGTH;

  const clampCount = (n: number): number => Math.min(MAX_COUNT, Math.max(0, Math.round(n)));

  const submit = (): void => {
    if (!valid) return;
    onSubmit(trimmed, count);
    setWord('');
  };

  return (
    <form
      className="cn-clue-form"
      data-testid="codenames-clue-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="cn-clue-form__field">
        <span className="cn-clue-form__label">Clue word</span>
        <input
          type="text"
          className="cn-clue-form__word"
          value={word}
          onChange={(e) => setWord(e.target.value.replace(/\s+/g, ''))}
          placeholder="e.g. OCEAN"
          maxLength={MAX_WORD_LENGTH}
          autoComplete="off"
          data-testid="codenames-clue-word"
          aria-label="Clue word"
        />
      </label>

      <div className="cn-clue-form__field">
        <span className="cn-clue-form__label">Number</span>
        <div className="cn-clue-stepper">
          <button
            type="button"
            className="cn-clue-stepper__btn"
            aria-label="Decrease number"
            onClick={() => setCount((c) => clampCount(c - 1))}
            disabled={count <= 0}
          >
            −
          </button>
          <input
            type="number"
            className="cn-clue-stepper__value oldstyle"
            value={count}
            min={0}
            max={MAX_COUNT}
            step={1}
            onChange={(e) => setCount(clampCount(Number(e.target.value)))}
            data-testid="codenames-clue-count"
            aria-label="Number of words the clue relates to"
          />
          <button
            type="button"
            className="cn-clue-stepper__btn"
            aria-label="Increase number"
            onClick={() => setCount((c) => clampCount(c + 1))}
            disabled={count >= MAX_COUNT}
          >
            +
          </button>
        </div>
      </div>

      <Button type="submit" variant="brass" disabled={!valid} data-testid="codenames-clue-submit">
        Give the clue
      </Button>
    </form>
  );
}
