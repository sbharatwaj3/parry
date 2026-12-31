type Child = Node | string | null | false | undefined;
type Props = {
  class?: string;
  id?: string;
  on?: Partial<Record<string, (e: Event) => void>>;
  attrs?: Record<string, string | number | boolean>;
  style?: string;
};

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.id) el.id = props.id;
  if (props.style) el.setAttribute('style', props.style);
  for (const [k, v] of Object.entries(props.attrs ?? {})) {
    if (v === true) el.setAttribute(k, '');
    else if (v !== false) el.setAttribute(k, String(v));
  }
  for (const [k, fn] of Object.entries(props.on ?? {})) if (fn) el.addEventListener(k, fn);
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(c);
  return el;
}

export interface ButtonOptions {
  kind?: 'main' | 'plain' | 'small' | 'icon' | 'card' | 'danger';
  id?: string;
  label?: string;
  disabled?: boolean;
  class?: string;
}

export function button(content: Child | Child[], run: () => void, o: ButtonOptions = {}): HTMLButtonElement {
  const kids = Array.isArray(content) ? content : [content];
  return h('button', {
    class: `btn btn-${o.kind ?? 'plain'}${o.class ? ` ${o.class}` : ''}`,
    attrs: { type: 'button', disabled: o.disabled ?? false, ...(o.id ? { 'data-id': o.id } : {}), ...(o.label ? { 'aria-label': o.label } : {}) },
    on: { click: run },
  }, h('span', { class: 'btn-in' }, ...kids));
}

export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

export function calmMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function coarse(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Nicer names for key codes. */
export function keyName(code: string): string {
  const special: Record<string, string> = {
    ArrowLeft: '←', ArrowRight: '→', ArrowDown: '↓', ArrowUp: '↑', Space: 'Space', Escape: 'Esc', Enter: 'Enter',
    ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
  };
  return special[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
