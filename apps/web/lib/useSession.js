'use client';

import { useEffect, useState } from 'react';
import { apiFetch, refreshSession } from './api';

export function useSession() {
  const [state, setState] = useState({ user: null, loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const refreshed = await refreshSession();
      if (!refreshed) {
        if (alive) setState({ user: null, loading: false });
        return;
      }
      try {
        const body = await apiFetch('/auth/me');
        if (alive) setState({ user: body.user, loading: false });
      } catch {
        if (alive) setState({ user: null, loading: false });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
