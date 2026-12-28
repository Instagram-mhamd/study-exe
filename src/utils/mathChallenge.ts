import type { MathChallenge } from '../types';

export function generateMathChallenge(): MathChallenge {
  const a = Math.floor(Math.random() * (89 - 12 + 1)) + 12; // 2-digit
  const b = Math.floor(Math.random() * (49 - 11 + 1)) + 11; // 2-digit
  const c = Math.floor(Math.random() * (899 - 105 + 1)) + 105; // 3-digit

  return {
    a,
    b,
    c,
    correctAnswer: a * b + c,
    expression: `(${a} × ${b}) + ${c}`,
  };
}
