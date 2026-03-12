const state = {
  user: null,
  creditBalance: null,
  conversations: [],
};

const listeners = new Map();

export function subscribe(key, fn) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(fn);
  return () => listeners.get(key).delete(fn);
}

export function update(key, value) {
  state[key] = value;
  if (listeners.has(key)) {
    listeners.get(key).forEach(fn => fn(value));
  }
}

export function get(key) {
  return state[key];
}
