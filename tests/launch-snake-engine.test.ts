import { describe, it, expect } from 'vitest';
import { SnakeField } from '../src/renderer/components/launch-snake-engine';
describe('launch snake field', () => {
  it('prioritizes clicked food and eats it while keeping resources bounded', () => {
    const field = new SnakeField(20, 15, () => .7);
    field.feed(2, 2);
    field.step();
    expect(field.body[0]).toEqual({ x: 9, y: 7 });
    for (let i = 0; i < 60; i++) field.step();
    expect(field.eaten).toBeGreaterThan(0);
    for (let i = 0; i < 500; i++) field.feed(i % 20, i % 15);
    expect(field.food.length).toBeLessThanOrEqual(80);
    expect(field.body.length).toBeLessThanOrEqual(30);
  });
  it('clamps food and body after a resize', () => {
    const field = new SnakeField(80, 60);
    field.feed(79, 59); field.resize(10, 8);
    expect([...field.food, ...field.body].every(p => p.x >= 0 && p.x < 10 && p.y >= 0 && p.y < 8)).toBe(true);
  });
});
