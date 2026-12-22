import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

/**
 * A dialog opened over another one, kept in the address (`?name=value`) so Back closes only it and
 * not the one under it. `value` is null while it is closed. Closing it the other ways goes back
 * too, so no dead step is left behind; opened from a link there is nothing to go back to, and it
 * only leaves the address. `close` works once, and only on the step it was made for: a save that
 * ends after someone already went back must not take them back again.
 */
export function useLayer(name: string) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const pushed = (location.state as { layer?: string } | null)?.layer === name;
  // The step the page is on now, and whether it is already being left.
  const current = useRef<string | null>(null);
  const closing = useRef(false);
  useEffect(() => {
    current.current = location.key;
    closing.current = false;
    return () => {
      current.current = null;
    };
  }, [location.key]);
  const change = (edit: (p: URLSearchParams) => void, options: object) => {
    const next = new URLSearchParams(params);
    edit(next);
    setParams(next, options);
  };
  return {
    value: params.get(name),
    open: (value: string) => change((p) => p.set(name, value), { state: { layer: name } }),
    close: () => {
      if (current.current !== location.key || closing.current) return;
      closing.current = true;
      if (pushed) void navigate(-1);
      else change((p) => p.delete(name), { replace: true });
    },
  };
}
