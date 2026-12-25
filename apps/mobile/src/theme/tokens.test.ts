import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, ground, motion, radius, text } from './tokens';

const css = readFileSync(
  fileURLToPath(new URL('../../../web/src/styles.css', import.meta.url)),
  'utf8',
);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const tokens = (prefix: string, unit: string) =>
  Object.fromEntries(
    [...css.matchAll(new RegExp(`--${prefix}-([a-z-]+):\\s*([#\\w]+?)${unit};`, 'g'))].map(
      ([, name, value]) => [camel(name!), unit ? Number(value) : value],
    ),
  );

/** The phone and the web are one design: the same tokens, never a near-miss copy. */
describe('mobile design tokens', () => {
  it('match the web colours exactly', () => {
    expect(colors).toEqual(tokens('color', ''));
  });
  it('draw the same ground gradient as the web', () => {
    const [, web] = /background-image:\s*linear-gradient\(([^;]+)\);/.exec(css) ?? [];
    const stops = web
      ?.replace(
        /var\(--color-([a-z-]+)\)/g,
        (_, c: string) => colors[camel(c) as keyof typeof colors],
      )
      .trim()
      .split(/\s*,\s*/);
    expect(ground.experimental_backgroundImage).toBe(`linear-gradient(${stops?.join(', ')})`);
  });
  it('match the web text sizes and radii', () => {
    expect(text).toEqual(tokens('text', 'px'));
    expect(radius).toEqual(tokens('radius', 'px'));
  });
  it('match the web motion tokens', () => {
    const duration = /--duration-slide:\s*(\d+)ms;/.exec(css)?.[1];
    const ease = /--ease-slide:\s*cubic-bezier\(([^)]+)\);/.exec(css)?.[1];
    expect(motion.slide.duration).toBe(Number(duration));
    expect(motion.slide.easing).toEqual(ease?.split(',').map(Number));
  });
});
